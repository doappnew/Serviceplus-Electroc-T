import { payRequestFee } from "../pi";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { ErrorBox, RequireLogin, useLoad } from "../ui";
import { useT } from "../i18n";

export default function RequestForm() {
  return (
    <RequireLogin why="Connectez-vous avec Pi pour envoyer une demande d'intervention.">
      <Form />
    </RequireLogin>
  );
}

function Form() {
  const t = useT();
  const [params] = useSearchParams();
  const services = useLoad<any[]>("/services");
  const profile = useLoad<any>("/me");
  const [f, setF] = useState({ fullName: "", phone: "", serviceId: params.get("service") ?? "", description: "", city: "", district: "", address: "", desiredDate: "", desiredTime: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; reference: string; feeRequired?: boolean; feePi?: string | null } | null>(null);
  const [paid, setPaid] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    const p = profile.data;
    if (p) setF((s) => ({ ...s, fullName: s.fullName || p.full_name || "", phone: s.phone || p.phone || "", city: s.city || p.city || "", district: s.district || p.district || "", address: s.address || p.address || "" }));
  }, [profile.data]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(f).forEach(([k, v]) => v && fd.append(k, v));
      files.slice(0, 5).forEach((file) => fd.append("photos", file));
      setDone(await api("/requests", { body: fd }));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function payFee() {
    if (!done) return;
    setErr(""); setBusy(true);
    try { await payRequestFee(done.id); setPaid(true); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  if (done && done.feeRequired && !paid) return (
    <div className="card text-center">
      <div className="text-4xl">🧾</div>
      <h2 className="mt-2 text-lg font-bold">{t("Frais de demande de devis")}</h2>
      <p className="mt-1 text-sm">{t("Votre référence :")}</p>
      <p className="my-2 rounded-lg bg-slate-100 py-2 font-mono text-lg font-bold">{done.reference}</p>
      <p className="text-sm text-slate-600">{t("Pour envoyer votre demande au prestataire, payez les frais de demande de devis en Pi :")} <b>{done.feePi} π</b></p>
      {err && <ErrorBox message={err} />}
      <button disabled={busy} className="btn-primary mt-4 w-full" onClick={payFee}>{busy ? t("Veuillez patienter…") : t("Payer les frais en Pi")}</button>
      <Link to={`/commandes/${done.id}`} className="mt-3 block text-sm text-slate-500 underline">{t("Payer plus tard depuis ma demande")}</Link>
    </div>
  );

  if (done) return (
    <div className="card text-center">
      <div className="text-4xl">✅</div>
      <h2 className="mt-2 text-lg font-bold text-ok">{t("Demande envoyée")}</h2>
      <p className="mt-1 text-sm">{t("Votre référence :")}</p>
      <p className="my-2 rounded-lg bg-slate-100 py-2 font-mono text-lg font-bold">{done.reference}</p>
      <p className="text-sm text-slate-600">{t("Le prestataire va établir votre devis en Pi. Vous le recevrez dans le suivi de votre demande et pourrez alors payer ou décliner.")}</p>
      <Link to={`/commandes/${done.id}`} className="btn-navy mt-4">{t("Suivre ma demande")}</Link>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      <h1 className="text-lg font-bold">{t("Demander une intervention")}</h1>
      {err && <ErrorBox message={err} />}
      <div><label className="label">{t("Service demandé")}</label>
        <select required className="input" value={f.serviceId} onChange={set("serviceId")}>
          <option value="">{t("— Choisir —")}</option>
          {services.data?.map((s) => <option key={s.id} value={s.id}>{t(s.category_name)} · {t(s.name)}</option>)}
        </select></div>
      <div><label className="label">{t("Nom")}</label><input required className="input" value={f.fullName} onChange={set("fullName")} /></div>
      <div><label className="label">{t("Téléphone")}</label><input required type="tel" className="input" value={f.phone} onChange={set("phone")} /></div>
      <div><label className="label">{t("Description du problème")}</label><textarea required rows={4} minLength={5} className="input" value={f.description} onChange={set("description")} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">{t("Ville")}</label><input required className="input" value={f.city} onChange={set("city")} /></div>
        <div><label className="label">{t("Quartier")}</label><input required className="input" value={f.district} onChange={set("district")} /></div>
      </div>
      <div><label className="label">{t("Adresse")}</label><input required className="input" value={f.address} onChange={set("address")} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">{t("Date souhaitée")}</label><input type="date" className="input" value={f.desiredDate} onChange={set("desiredDate")} /></div>
        <div><label className="label">{t("Heure souhaitée")}</label><input type="time" className="input" value={f.desiredTime} onChange={set("desiredTime")} /></div>
      </div>
      <div><label className="label">{t("Photos (facultatif, 5 max, JPEG/PNG/WebP)")}</label>
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="text-sm" /></div>
      <button disabled={busy} className="btn-primary w-full">{busy ? t("Envoi…") : t("Envoyer la demande")}</button>
    </form>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { requestTestnetPayout } from "../pi";
import { useLang } from "../i18n";
import { ErrorBox, RequireLogin, useAuth, useLoad, useTestnetStatus } from "../ui";

export default function Account() {
  return <RequireLogin why="Connectez-vous avec Pi pour accéder à votre compte."><Content /></RequireLogin>;
}

function TestnetBlocks() {
  const { t } = useLang();
  const st = useTestnetStatus();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false); // « Envoi de test reçu ✔ » affiché une seule fois, puis plus rien
  const [err, setErr] = useState("");
  const s = st.data;
  if (!s || s.closed) return null;
  async function receive() {
    setErr(""); setBusy(true);
    try { await requestTestnetPayout(); setDone(true); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <>
      {s.paymentTestVisible && (
        <div className="card space-y-2">
          <h2 className="font-bold">{t("Test de paiement Testnet (facultatif)")}</h2>
          <p className="text-sm text-slate-600">{t("Payez un petit montant d'essai en Pi pour vérifier le parcours de paiement. Ouvert à tous les clients : demandez une prestation d'essai, puis réglez le devis reçu.")}</p>
          <Link to="/demande" className="btn-navy w-full text-center">{t("Demander une prestation d'essai")}</Link>
          <p className="text-xs text-slate-500">{t("Réseau Pi Testnet : aucun Pi réel n'est dépensé.")}</p>
        </div>
      )}
      {done && <div className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-700">{t("Envoi de test reçu ✔")}</div>}
      {!done && s.payoutAvailable && (
        <div className="card space-y-2">
          <h2 className="font-bold">{t("Test de réception Testnet")}</h2>
          <p className="text-sm text-slate-600">Cinq pionniers peuvent recevoir un petit envoi de test de l'application ({s.amount} Pi).</p>
          {err && <ErrorBox message={err} />}
          <button className="btn-primary w-full" disabled={busy} onClick={receive}>{busy ? t("Envoi en cours…") : t("Recevoir mon envoi de test (Testnet)")}</button>
          <p className="text-xs text-slate-500">Réseau Pi Testnet : aucun Pi réel n'est dépensé.</p>
        </div>
      )}
    </>
  );
}

function Content() {
  const { t, locale } = useLang();
  const { user, logout } = useAuth();
  const me = useLoad<any>("/me");
  const notes = useLoad<any[]>("/notifications");
  const [f, setF] = useState({ fullName: "", phone: "", city: "", district: "", address: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    const p = me.data;
    if (p) setF({ fullName: p.full_name ?? "", phone: p.phone ?? "", city: p.city ?? "", district: p.district ?? "", address: p.address ?? "" });
  }, [me.data]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(""); setErr("");
    try { await api("/me", { method: "PUT", body: f }); setMsg(t("Informations enregistrées")); } catch (e: any) { setErr(e.message); }
  }
  async function markRead() { await api("/notifications/read", { method: "POST" }); notes.reload(); }

  return (
    <div className="space-y-5">
      <div className="card flex items-center justify-between">
        <div><div className="text-xs text-slate-500">{t("Identifiant Pi")}</div><div className="font-bold">π {user?.piUsername}</div></div>
        <button className="btn-ghost" onClick={logout}>{t("Déconnexion")}</button>
      </div>
      {me.data?.role === "admin" && (
        <Link to="/admin" className="card flex items-center justify-between border-2 border-volt">
          <span className="font-bold">🛠 {t("Administration")}</span><span className="text-sm text-slate-500">{t("Demandes, prestations, finance")} ›</span>
        </Link>
      )}
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <Link to="/commandes" className="card font-semibold">{t("Commandes")}</Link>
        <Link to="/paiements" className="card font-semibold">{t("Paiements")}</Link>
        <Link to="/paiements" className="card font-semibold">{t("Factures")}</Link>
      </div>

      <TestnetBlocks />

      <form onSubmit={save} className="card space-y-2">
        <h2 className="font-bold">{t("Informations personnelles")}</h2>
        {msg && <div className="rounded-xl bg-green-50 p-2 text-sm text-green-700">{msg}</div>}
        {err && <ErrorBox message={err} />}
        <input className="input" placeholder={t("Nom complet")} value={f.fullName} onChange={set("fullName")} />
        <input className="input" placeholder={t("Téléphone")} value={f.phone} onChange={set("phone")} />
        <div className="grid grid-cols-2 gap-2"><input className="input" placeholder={t("Ville")} value={f.city} onChange={set("city")} /><input className="input" placeholder={t("Quartier")} value={f.district} onChange={set("district")} /></div>
        <input className="input" placeholder={t("Adresse")} value={f.address} onChange={set("address")} />
        <button className="btn-navy w-full">{t("Enregistrer")}</button>
      </form>

      <div className="card">
        <div className="mb-1 flex items-center justify-between"><h2 className="font-bold">{t("Notifications")}</h2>{notes.data?.some((n) => !n.read) && <button className="text-xs text-navy underline" onClick={markRead}>{t("Tout marquer lu")}</button>}</div>
        {notes.data?.length === 0 && <p className="text-sm text-slate-500">{t("Aucune notification.")}</p>}
        {notes.data?.map((n) => (
          <div key={n.id} className={`border-b py-2 text-sm last:border-0 ${n.read ? "text-slate-500" : "font-medium"}`}><div className="font-semibold">{n.title}</div>{n.body}<div className="text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString(locale)}</div></div>
        ))}
      </div>
    </div>
  );
}

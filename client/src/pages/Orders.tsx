import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, blobUrl } from "../api";
import { KIND_LABELS, PAY_LABELS, STATUS_LABELS, pi } from "../money";
import { payRequestFee, payWithPi } from "../pi";
import { ErrorBox, RequireLogin, Spinner, StatusBadge, useLoad } from "../ui";
import { useLang } from "../i18n";

export default function Orders() {
  return <RequireLogin why="Connectez-vous avec Pi pour suivre vos demandes."><List /></RequireLogin>;
}

function List() {
  const { t } = useLang();
  const { data, error } = useLoad<any[]>("/requests");
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Spinner />;
  return (
    <div>
      <h1 className="mb-3 text-lg font-bold">{t("Mes commandes")}</h1>
      {data.length === 0 && <p className="text-sm text-slate-500">{t("Aucune demande pour le moment.")}</p>}
      <div className="space-y-2">
        {data.map((r) => (
          <Link key={r.id} to={`/commandes/${r.id}`} className="card block">
            <div className="flex items-center justify-between"><span className="font-mono text-xs">{r.reference}</span><StatusBadge status={r.status} /></div>
            <div className="mt-1 font-semibold">{t(r.service_name)}</div>
            {r.total_pi && <div className="text-sm text-navy">{t("Devis : ")}{pi(r.total_pi)}</div>}
          </Link>
        ))}
      </div>
    </div>
  );
}

function Photo({ id }: { id: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { blobUrl(`/images/${id}`).then(setSrc).catch(() => undefined); }, [id]);
  return src ? <img src={src} className="h-20 w-20 rounded-lg object-cover" alt="" /> : null;
}

export function OrderDetail() {
  return <RequireLogin why="Connectez-vous avec Pi pour voir cette demande."><Detail /></RequireLogin>;
}

function Detail() {
  const { t, locale } = useLang();
  const { id } = useParams();
  const { data, error, reload } = useLoad<any>(`/requests/${id}`);
  const reviews = useLoad<any[]>("/my-reviews");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Spinner />;
  const { request: r, quote, items, payments, paid_pi, history, images } = data;

  async function act(fn: () => Promise<unknown>, okText: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: okText }); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false); reload();
  }

  const paid = Number(paid_pi);
  const remaining = quote ? Number(quote.total_pi) - paid : 0;
  const depositDue = quote && Number(quote.deposit_pi) > paid;
  const hasReview = reviews.data?.some((x) => x.request_id === r.id);
  const payments_ = payments.filter((p: any) => p.status !== "pending" || p.pi_payment_id);

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="flex items-center justify-between"><span className="font-mono text-sm font-bold">{r.reference}</span><StatusBadge status={r.status} /></div>
        <div className="mt-1 font-semibold">{t(r.service_name)}</div>
        <p className="mt-1 text-sm text-slate-600">{r.description}</p>
        <p className="mt-1 text-xs text-slate-500">{r.address}, {r.district}, {r.city}</p>
        {r.technician_name && <p className="mt-1 text-xs">{t("Technicien : ")}<b>{r.technician_name}</b> ({r.technician_phone})</p>}
        {images.length > 0 && <div className="mt-2 flex gap-2">{images.map((i: any) => <Photo key={i.id} id={i.id} />)}</div>}
        {r.status === "awaiting_payment" && (
          <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">
            <p>{t("Les frais de demande de devis restent à payer pour envoyer votre demande :")} <b>{data.feePi} π</b></p>
            <button disabled={busy} className="btn-primary mt-2 w-full" onClick={() => act(() => payRequestFee(r.id), t("Frais payés en Pi ✔ Demande envoyée"))}>{t("Payer les frais en Pi")}</button>
          </div>
        )}
        {["awaiting_payment", "new", "study", "quote_sent"].includes(r.status) && (
          <button disabled={busy} className="btn-danger mt-3" onClick={() => confirm(t("Annuler cette demande ?")) && act(() => api(`/requests/${r.id}/cancel`, { method: "POST" }), t("Demande annulée"))}>{t("Annuler la demande")}</button>
        )}
      </div>

      {msg && (msg.ok ? <div className="rounded-xl bg-green-50 p-3 text-sm text-green-700">{msg.text}</div> : <ErrorBox message={msg.text} />)}

      {quote && (
        <div className="card">
          <div className="flex items-center justify-between"><h2 className="font-bold">{t("Devis ")}{quote.number}</h2><span className="text-xs text-slate-500">{t("Valide jusqu'au ")}{new Date(quote.valid_until).toLocaleDateString(locale)}</span></div>
          <p className="my-1 text-sm text-slate-600">{quote.description}</p>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {items.map((it: any) => <tr key={it.id}><td>{it.label} × {it.quantity} {it.unit}</td><td className="text-right">{pi(it.total_pi)}</td></tr>)}
              <tr><td>{t("Main-d'œuvre")}</td><td className="text-right">{pi(quote.labor_pi)}</td></tr>
              {Number(quote.extra_fees_pi) > 0 && <tr><td>{t("Frais supplémentaires")}</td><td className="text-right">{pi(quote.extra_fees_pi)}</td></tr>}
              <tr className="border-t font-bold"><td className="pt-1">{t("TOTAL")}</td><td className="pt-1 text-right text-navy">{pi(quote.total_pi)}</td></tr>
              <tr><td>{t("Acompte demandé")}</td><td className="text-right">{pi(quote.deposit_pi)}</td></tr>
              <tr><td>{t("Solde restant")}</td><td className="text-right">{pi(quote.balance_pi)}</td></tr>
              {paid > 0 && <tr className="text-ok"><td>{t("Déjà payé")}</td><td className="text-right">{pi(paid_pi)}</td></tr>}
            </tbody>
          </table>

          {quote.status === "sent" && (
            <div className="mt-3 flex gap-2">
              <button disabled={busy} className="btn-ok flex-1" onClick={() => act(async () => { await api(`/quotes/${quote.id}/accept`, { method: "POST" }); await payWithPi(quote.id, Number(quote.deposit_pi) > 0 ? "deposit" : "full"); }, t("Paiement confirmé en Pi ✔"))}>{t("Payer maintenant")}</button>
              <button disabled={busy} className="btn-danger flex-1" onClick={() => act(() => api(`/quotes/${quote.id}/refuse`, { method: "POST" }), t("Devis refusé"))}>{t("Décliner")}</button>
            </div>
          )}

          {quote.status === "accepted" && remaining > 0 && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-slate-500">{t("Paiement exclusivement en Pi, autorisé dans Pi Browser. La confirmation est vérifiée par le serveur.")}</p>
              {depositDue && <button disabled={busy} className="btn-primary w-full" onClick={() => act(() => payWithPi(quote.id, "deposit"), t("Acompte confirmé en Pi ✔"))}>{t("Payer l'acompte en Pi")}</button>}
              {paid > 0 && <button disabled={busy} className="btn-primary w-full" onClick={() => act(() => payWithPi(quote.id, "balance"), t("Solde confirmé en Pi ✔"))}>{t("Payer le solde en Pi")}</button>}
              {paid === 0 && <button disabled={busy} className="btn-navy w-full" onClick={() => act(() => payWithPi(quote.id, "full"), t("Paiement confirmé en Pi ✔"))}>{t("Payer la totalité en Pi")}</button>}
            </div>
          )}
          {quote.status === "accepted" && remaining <= 0 && <p className="mt-3 rounded-lg bg-green-50 p-2 text-center text-sm font-semibold text-green-700">{t("Devis intégralement payé en Pi ✔")}</p>}
        </div>
      )}

      {payments_.length > 0 && (
        <div className="card">
          <h2 className="mb-1 font-bold">{t("Paiements Pi")}</h2>
          {payments_.map((p: any) => (
            <div key={p.id} className="flex justify-between border-b py-1 text-sm last:border-0"><span>{t(KIND_LABELS[p.kind])} · {t(PAY_LABELS[p.status])}</span><b>{pi(p.amount_pi)}</b></div>
          ))}
        </div>
      )}

      <div className="card">
        <h2 className="mb-1 font-bold">{t("Suivi")}</h2>
        {history.map((h: any, i: number) => (
          <div key={i} className="flex gap-2 py-1 text-sm"><span className="text-xs text-slate-400">{new Date(h.created_at).toLocaleDateString(locale)}</span><span><b>{t(STATUS_LABELS[h.status])}</b>{h.note ? ` — ${h.note}` : ""}</span></div>
        ))}
      </div>

      {r.status === "done" && !hasReview && (
        <div className="card space-y-2">
          <h2 className="font-bold">{t("Votre avis")}</h2>
          <select className="input" value={rating} onChange={(e) => setRating(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}</select>
          <textarea className="input" rows={3} placeholder={t("Votre commentaire")} value={comment} onChange={(e) => setComment(e.target.value)} />
          <button disabled={busy} className="btn-navy w-full" onClick={() => act(() => api(`/requests/${r.id}/review`, { body: { rating, comment } }), t("Merci pour votre avis !"))}>{t("Envoyer")}</button>
        </div>
      )}
    </div>
  );
}


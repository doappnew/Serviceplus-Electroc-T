import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, blobUrl } from "../../api";
import { KIND_LABELS, PAY_LABELS, STATUS_LABELS, pi, parseUnits, unitsToPi } from "../../money";
import { ErrorBox, Spinner, StatusBadge, useLoad } from "../../ui";

export function AdminRequests() {
  const [status, setStatus] = useState("");
  const { data, error } = useLoad<any[]>(`/admin/requests${status ? `?status=${status}` : ""}`, "admin");
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Demandes</h1>
        <select className="input max-w-[14rem]" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous les statuts</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {error && <ErrorBox message={error} />}
      {!data ? <Spinner /> : (
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-2">Réf.</th><th>Client</th><th>Service</th><th>Statut</th><th>Devis</th><th>Technicien</th></tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className="border-t hover:bg-slate-50">
                  <td className="p-2"><Link className="font-mono text-navy underline" to={`/admin/demandes/${r.id}`}>{r.reference}</Link></td>
                  <td>{r.full_name}<div className="text-xs text-slate-500">{r.phone}</div></td>
                  <td>{r.service_name}</td><td><StatusBadge status={r.status} /></td>
                  <td>{r.total_pi ? pi(r.total_pi) : "—"}</td><td>{r.technician_name ?? "—"}</td>
                </tr>
              ))}
              {data.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-slate-500">Aucune demande.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Photo({ id }: { id: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { blobUrl(`/images/${id}`, "admin").then(setSrc).catch(() => undefined); }, [id]);
  return src ? <a href={src} target="_blank" rel="noreferrer"><img src={src} className="h-24 w-24 rounded-lg object-cover" alt="" /></a> : null;
}

interface Row { label: string; quantity: string; unit: string; unitPrice: string }
const UNITS = ["unité", "pièce", "m", "lot", "kg", "ensemble", "point", "h", "forfait"];

function QuoteEditor({ requestId, quote, items, onChange }: { requestId: string; quote: any; items: any[]; onChange: (notice?: string) => void }) {
  const locked = quote?.status === "accepted";
  const [desc, setDesc] = useState(quote?.description ?? "");
  const [valid, setValid] = useState(quote?.valid_until?.slice(0, 10) ?? new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
  const [rows, setRows] = useState<Row[]>(items.length ? items.map((i) => ({ label: i.label, quantity: String(i.quantity), unit: i.unit || "unité", unitPrice: unitsToPi(parseUnits(i.unit_price_pi) ?? 0n) })) : [{ label: "", quantity: "1", unit: "unité", unitPrice: "" }]);
  const [labor, setLabor] = useState(quote ? unitsToPi(parseUnits(quote.labor_pi) ?? 0n) : "");
  const [fees, setFees] = useState(quote ? unitsToPi(parseUnits(quote.extra_fees_pi) ?? 0n) : "0");
  const [deposit, setDeposit] = useState(quote ? unitsToPi(parseUnits(quote.deposit_pi) ?? 0n) : "0");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // Aperçu exact (BigInt) — le serveur recalcule et fait foi.
  const calc = useMemo(() => {
    let mat = 0n;
    for (const r of rows) {
      const u = parseUnits(r.unitPrice); const q = Number(r.quantity);
      if (u === null || !Number.isInteger(q) || q <= 0) return null;
      mat += u * BigInt(q);
    }
    const l = parseUnits(labor), f = parseUnits(fees), d = parseUnits(deposit);
    if (l === null || f === null || d === null) return null;
    const total = mat + l + f;
    return { mat, total, deposit: d, balance: total - d };
  }, [rows, labor, fees, deposit]);

  const setRow = (i: number, k: keyof Row, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  async function save(send: boolean) {
    setErr(""); setBusy(true);
    try {
      const body = {
        requestId, description: desc, validUntil: valid, labor: labor || "0", extraFees: fees || "0", deposit: deposit || "0",
        items: rows.filter((r) => r.label.trim()).map((r) => ({ label: r.label, quantity: Number(r.quantity), unit: r.unit.trim() || "unité", unitPrice: r.unitPrice || "0" })),
      };
      const saved = await api<{ id: string }>("/admin/quotes", { body, role: "admin" });
      if (send) await api(`/admin/quotes/${saved.id}/send`, { method: "POST", role: "admin" });
      onChange(send ? "✔ Devis envoyé au client. Il le voit dans le suivi de sa demande et reçoit une notification." : "Brouillon enregistré. Il n'a pas encore été envoyé au client.");
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between"><h2 className="font-bold">Devis en Pi {quote && <span className="font-mono text-sm text-slate-500">{quote.number}</span>}</h2>{quote && <span className="text-xs font-semibold uppercase text-slate-500">{quote.status}</span>}</div>
      {locked && <p className="rounded-lg bg-green-50 p-2 text-sm text-green-700">Devis accepté par le client : non modifiable.</p>}
      {err && <ErrorBox message={err} />}
      <textarea disabled={locked} className="input" rows={2} placeholder="Description des travaux" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <div><label className="label">Date de validité</label><input disabled={locked} type="date" className="input max-w-xs" value={valid} onChange={(e) => setValid(e.target.value)} /></div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-600">Équipements (prix unitaires en Pi)</div>
        <datalist id="unites">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
        <div className="grid grid-cols-[1fr_3.5rem_4.5rem_5.5rem_2rem] gap-1 text-[11px] font-semibold text-slate-500"><span>Équipement</span><span>Qté</span><span>Unité</span><span>Prix unit. (π)</span><span /></div>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_3.5rem_4.5rem_5.5rem_2rem] gap-1">
            <input disabled={locked} className="input" placeholder="Désignation" value={r.label} onChange={(e) => setRow(i, "label", e.target.value)} />
            <input disabled={locked} className="input" inputMode="numeric" placeholder="Qté" value={r.quantity} onChange={(e) => setRow(i, "quantity", e.target.value)} />
            <input disabled={locked} className="input" list="unites" placeholder="Unité" maxLength={20} value={r.unit} onChange={(e) => setRow(i, "unit", e.target.value)} />
            <input disabled={locked} className="input" inputMode="decimal" placeholder="Pi" value={r.unitPrice} onChange={(e) => setRow(i, "unitPrice", e.target.value)} />
            <button disabled={locked} className="text-red-600" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label="Supprimer">✕</button>
          </div>
        ))}
        {!locked && <button className="btn-ghost" onClick={() => setRows((rs) => [...rs, { label: "", quantity: "1", unit: "unité", unitPrice: "" }])}>+ Ajouter un équipement</button>}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div><label className="label">Main-d'œuvre (Pi)</label><input disabled={locked} className="input" inputMode="decimal" value={labor} onChange={(e) => setLabor(e.target.value)} /></div>
        <div><label className="label">Frais suppl. (Pi)</label><input disabled={locked} className="input" inputMode="decimal" value={fees} onChange={(e) => setFees(e.target.value)} /></div>
        <div><label className="label">Acompte (Pi)</label><input disabled={locked} className="input" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} /></div>
      </div>

      <div className="rounded-xl bg-slate-50 p-3 text-sm">
        {calc ? (<>
          <div className="flex justify-between"><span>Matériel</span><b>{unitsToPi(calc.mat)} Pi</b></div>
          <div className="flex justify-between text-base"><span>TOTAL</span><b className="text-navy">{unitsToPi(calc.total)} Pi</b></div>
          <div className="flex justify-between"><span>Acompte</span><b>{unitsToPi(calc.deposit)} Pi</b></div>
          <div className="flex justify-between"><span>Solde restant</span><b>{calc.balance < 0n ? "⚠ acompte > total" : `${unitsToPi(calc.balance)} Pi`}</b></div>
        </>) : <span className="text-red-600">Montants invalides (nombres positifs en Pi, 7 décimales max).</span>}
      </div>

      {!locked && (
        <div className="flex gap-2">
          <button disabled={busy || !calc} className="btn-ghost flex-1" onClick={() => save(false)}>Enregistrer le brouillon</button>
          <button disabled={busy || !calc} className="btn-primary flex-1" onClick={() => save(true)}>{busy ? "Envoi en cours…" : "Enregistrer et envoyer"}</button>
        </div>
      )}
    </div>
  );
}

export function AdminRequestDetail() {
  const { id } = useParams();
  const { data, error, reload } = useLoad<any>(`/admin/requests/${id}`, "admin");
  const techs = useLoad<any[]>("/admin/technicians", "admin");
  const [techId, setTechId] = useState("");
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [quoteMsg, setQuoteMsg] = useState("");
  const quoteNoticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (quoteMsg) quoteNoticeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [quoteMsg]);
  const [err, setErr] = useState("");

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Spinner />;
  const { request: r, quote, items, payments, history, images } = data;

  async function run(fn: () => Promise<unknown>, ok: string) {
    setErr(""); setMsg(""); setQuoteMsg("");
    try { await fn(); setMsg(ok); reload(); } catch (e: any) { setErr(e.message); }
  }
  const setStatus = (status: string) => run(() => api(`/admin/requests/${r.id}/status`, { method: "PUT", body: { status, note: note || undefined }, role: "admin" }), "Statut mis à jour");

  return (
    <div className="space-y-4">
      <Link to="/admin/demandes" className="text-sm text-navy underline">← Demandes</Link>
      <div className="card">
        <div className="flex items-center justify-between"><h1 className="font-mono text-lg font-bold">{r.reference}</h1><StatusBadge status={r.status} /></div>
        <div className="mt-1 font-semibold">{r.service_name}</div>
        <p className="text-sm">{r.description}</p>
        <div className="mt-2 text-sm text-slate-600">
          {r.full_name} · <a className="text-navy underline" href={`tel:${r.phone}`}>{r.phone}</a> · π {r.pi_username}<br />
          {r.address}, {r.district}, {r.city}
          {r.desired_date && <><br />Souhaité : {new Date(r.desired_date).toLocaleDateString("fr-FR")} {r.desired_time?.slice(0, 5)}</>}
        </div>
        {images.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{images.map((i: any) => <Photo key={i.id} id={i.id} />)}</div>}
      </div>

      {msg && <div className="rounded-xl bg-green-50 p-3 text-sm text-green-700">{msg}</div>}
      {err && <ErrorBox message={err} />}

      <div className="card space-y-2">
        <h2 className="font-bold">Gestion de l'intervention</h2>
        <input className="input" placeholder="Note (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          {r.status === "new" && <button className="btn-ghost" onClick={() => setStatus("study")}>Passer en étude</button>}
          {r.status === "scheduled" && <button className="btn-navy" onClick={() => setStatus("in_progress")}>Démarrer les travaux</button>}
          {r.status === "in_progress" && <button className="btn-ok" onClick={() => setStatus("done")}>Marquer terminés</button>}
          {!["done", "cancelled"].includes(r.status) && <button className="btn-danger" onClick={() => confirm("Annuler cette demande ?") && setStatus("cancelled")}>Annuler</button>}
        </div>
        {["quote_accepted", "scheduled"].includes(r.status) && (
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <select className="input" value={techId} onChange={(e) => setTechId(e.target.value)}>
              <option value="">Technicien…</option>
              {techs.data?.map((t) => <option key={t.id} value={t.id}>{t.full_name}{t.available ? "" : " (indisponible)"}</option>)}
            </select>
            <input type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} />
            <button disabled={!techId || !when} className="btn-primary" onClick={() => run(() => api(`/admin/requests/${r.id}/assign`, { method: "PUT", body: { technicianId: techId, scheduledAt: new Date(when).toISOString() }, role: "admin" }), "Intervention programmée")}>Programmer</button>
          </div>
        )}
      </div>

      {quoteMsg && <div ref={quoteNoticeRef} role="status" className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-semibold text-green-800">{quoteMsg}</div>}
      {r.status !== "cancelled" && <QuoteEditor key={quote?.id + String(quote?.status)} requestId={r.id} quote={quote} items={items} onChange={(n) => { setErr(""); setMsg(""); if (n) setQuoteMsg(n); reload(); }} />}

      {payments.length > 0 && (
        <div className="card"><h2 className="mb-1 font-bold">Paiements Pi</h2>
          {payments.map((p: any) => <div key={p.id} className="flex justify-between border-b py-1 text-sm last:border-0"><span>{KIND_LABELS[p.kind]} · {PAY_LABELS[p.status]}{p.txid && <span className="ml-1 text-[11px] text-slate-400">{p.txid.slice(0, 12)}…</span>}</span><b>{pi(p.amount_pi)}</b></div>)}
        </div>
      )}
      <div className="card"><h2 className="mb-1 font-bold">Historique</h2>
        {history.map((h: any, i: number) => <div key={i} className="py-0.5 text-sm"><span className="text-xs text-slate-400">{new Date(h.created_at).toLocaleString("fr-FR")}</span> · <b>{STATUS_LABELS[h.status]}</b>{h.note ? ` — ${h.note}` : ""}</div>)}
      </div>
    </div>
  );
}

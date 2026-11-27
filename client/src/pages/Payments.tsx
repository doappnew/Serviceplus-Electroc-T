import { openFile } from "../api";
import { KIND_LABELS, PAY_LABELS, pi } from "../money";
import { ErrorBox, RequireLogin, Spinner, useLoad } from "../ui";

export default function Payments() {
  return <RequireLogin why="Connectez-vous avec Pi pour consulter vos paiements."><Content /></RequireLogin>;
}

function Content() {
  const pays = useLoad<any[]>("/payments");
  const invs = useLoad<any[]>("/invoices");
  if (pays.error) return <ErrorBox message={pays.error} />;
  if (!pays.data || !invs.data) return <Spinner />;
  return (
    <div className="space-y-5">
      <section>
        <h1 className="mb-2 text-lg font-bold">Mes transactions Pi</h1>
        {pays.data.length === 0 && <p className="text-sm text-slate-500">Aucune transaction.</p>}
        <div className="space-y-2">
          {pays.data.map((p) => (
            <div key={p.id} className="card">
              <div className="flex justify-between"><span className="font-mono text-xs">{p.reference}</span><b className="text-navy">{pi(p.amount_pi)}</b></div>
              <div className="text-sm">{KIND_LABELS[p.kind]} · <span className={p.status === "completed" ? "font-semibold text-ok" : ""}>{PAY_LABELS[p.status]}</span></div>
              {p.txid && <div className="mt-1 break-all text-[11px] text-slate-500">Transaction Pi : {p.txid}</div>}
              {p.status === "completed" && p.invoice_id && (
                <button className="btn-ghost mt-2" onClick={() => openFile(`/invoices/${p.invoice_id}/receipt`, "customer", `recu-${p.reference}.pdf`)}>Télécharger le reçu</button>
              )}
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 font-bold">Mes factures (en Pi)</h2>
        {invs.data.length === 0 && <p className="text-sm text-slate-500">Aucune facture. Elle est générée après votre premier paiement confirmé.</p>}
        {invs.data.map((i) => (
          <div key={i.id} className="card mb-2">
            <div className="flex justify-between"><b>{i.number}</b><span className={`text-xs font-semibold ${i.status === "paid" ? "text-ok" : "text-amber-600"}`}>{i.status === "paid" ? "PAYÉE" : "PARTIELLE"}</span></div>
            <div className="text-sm">Total {pi(i.total_pi)} · Payé {pi(i.paid_pi)} · Solde {pi(i.balance_pi)}</div>
            <button className="btn-ghost mt-2" onClick={() => openFile(`/invoices/${i.id}/pdf`, "customer", `facture-${i.number}.pdf`)}>Télécharger la facture PDF</button>
          </div>
        ))}
      </section>
    </div>
  );
}

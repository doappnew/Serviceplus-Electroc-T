import { openFile } from "../../api";
import { KIND_LABELS, PAY_LABELS, pi } from "../../money";
import { ErrorBox, Spinner, useLoad } from "../../ui";
import { Stat } from "./Dashboard";

export default function Finance() {
  const { data: d, error } = useLoad<any>("/admin/finance", "admin");
  const invs = useLoad<any[]>("/admin/invoices", "admin");
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Finance — Pi Network</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat accent label="Paiements confirmés (Pi)" value={pi(d.confirmed_pi)} />
        <Stat accent label="Acomptes confirmés (Pi)" value={pi(d.deposits_pi)} />
        <Stat accent label="Soldes à recevoir (Pi)" value={pi(d.balances_due_pi)} />
        <Stat label="Transactions en attente" value={d.pending_count} />
        <Stat label="Transactions échouées / annulées" value={d.failed_count} />
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-2">Date</th><th>Réf.</th><th>Client Pi</th><th>Type</th><th>Montant</th><th>Statut</th><th>Transaction Pi</th></tr></thead>
          <tbody>
            {d.history.map((p: any) => (
              <tr key={p.id} className="border-t">
                <td className="p-2">{new Date(p.created_at).toLocaleString("fr-FR")}</td>
                <td className="font-mono text-xs">{p.reference}</td><td>{p.pi_username}</td><td>{KIND_LABELS[p.kind]}</td>
                <td className="font-semibold">{pi(p.amount_pi)}</td>
                <td className={p.status === "completed" ? "font-semibold text-ok" : p.status === "failed" || p.status === "cancelled" ? "text-red-600" : ""}>{PAY_LABELS[p.status]}</td>
                <td className="max-w-[10rem] truncate font-mono text-[11px]" title={p.txid ?? ""}>{p.txid ?? "—"}</td>
              </tr>
            ))}
            {d.history.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-slate-500">Aucune transaction.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 className="font-bold">Factures</h2>
      <div className="space-y-2">
        {invs.data?.map((i) => (
          <div key={i.id} className="card flex items-center justify-between gap-2">
            <div><b>{i.number}</b> <span className="font-mono text-xs text-slate-500">{i.reference}</span><div className="text-sm">{pi(i.paid_pi)} / {pi(i.total_pi)} · {i.status === "paid" ? "payée" : "partielle"}</div></div>
            <button className="btn-ghost" onClick={() => openFile(`/invoices/${i.id}/pdf`, "admin", `facture-${i.number}.pdf`)}>PDF</button>
          </div>
        ))}
      </div>
    </div>
  );
}

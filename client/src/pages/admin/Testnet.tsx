import { useState } from "react";
import { api } from "../../api";
import { ErrorBox, Spinner, useLoad } from "../../ui";
import { Stat } from "./Dashboard";

const LABELS: Record<string, string> = { pending: "En cours", completed: "Envoyé", failed: "Échoué" };

export default function TestnetAdmin() {
  const { data: d, error, reload } = useLoad<any>("/admin/testnet", "admin");
  const [err, setErr] = useState("");
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  async function close() {
    if (!confirm("Clôturer les tests ? Tous les boutons et messages Testnet disparaîtront pour tout le monde.")) return;
    try { await api("/admin/testnet/close", { method: "POST", role: "admin" }); reload(); } catch (e: any) { setErr(e.message); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Tests Testnet</h1>
      {err && <ErrorBox message={err} />}
      <div className="grid grid-cols-2 gap-3">
        <Stat accent label="Pionniers servis" value={`${d.served} / ${d.max}`} />
        <Stat label="Paiements de test réussis" value={d.successfulPayments} />
      </div>
      <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-2">Utilisateur Pi</th><th>Statut</th><th>Date</th></tr></thead>
          <tbody>
            {d.payouts.length === 0 && <tr><td className="p-3 text-slate-500" colSpan={3}>Aucun envoi pour le moment.</td></tr>}
            {d.payouts.map((p: any, i: number) => (
              <tr key={i} className="border-t"><td className="p-2">π {p.pi_username}</td><td>{LABELS[p.status] ?? p.status}</td><td>{new Date(p.created_at).toLocaleString("fr-FR")}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {d.closed ? <p className="rounded-xl bg-slate-100 p-3 text-sm">Les tests sont clôturés.</p> : <button className="btn-navy" onClick={close}>Clôturer les tests</button>}
    </div>
  );
}

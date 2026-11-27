import { pi } from "../../money";
import { ErrorBox, Spinner, useLoad } from "../../ui";

export function Stat({ label, value, accent }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div className={`card ${accent ? "border-l-4 border-volt" : ""}`}>
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-extrabold text-navy">{value}</div>
    </div>
  );
}

export default function Dashboard() {
  const { data: d, error } = useLoad<any>("/admin/dashboard", "admin");
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  return (
    <div>
      <h1 className="mb-3 text-xl font-bold">Tableau de bord</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Clients" value={d.clients} />
        <Stat label="Nouvelles demandes" value={d.new_requests} />
        <Stat label="Devis en attente" value={d.pending_quotes} />
        <Stat label="Interventions programmées" value={d.scheduled} />
        <Stat label="Travaux terminés" value={d.done} />
        <Stat accent label="Revenus (Pi)" value={pi(d.revenue_pi)} />
        <Stat accent label="Paiements reçus (Pi)" value={pi(d.payments_received_pi)} />
        <Stat accent label="Acomptes reçus (Pi)" value={pi(d.deposits_pi)} />
        <Stat accent label="Soldes en attente (Pi)" value={pi(d.pending_balances_pi)} />
      </div>
    </div>
  );
}

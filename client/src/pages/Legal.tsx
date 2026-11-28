import { DISCLAIMER } from "../ui";

export default function Legal() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-navy">Mentions légales</h1>
      <div className="card space-y-2 text-sm">
        <h2 className="font-bold">Éditeur de l'application</h2>
        <p><b>SERVICESPLUS ELECTRIC</b></p>
        <p>Responsable : ADIKO Vincent</p>
        <p>Pays : Côte d'Ivoire</p>
        <p>Contact : <a className="font-semibold text-navy underline" href="mailto:vindiko201065@gmail.com">vindiko201065@gmail.com</a></p>
        <p>Nom d'utilisateur Pi : π Enfantbeni17</p>
      </div>
      <div className="card space-y-2 text-sm">
        <h2 className="font-bold">Paiements</h2>
        <p>Tous les devis, factures et paiements sont exprimés et réglés exclusivement en Pi (π). L'application ne vous demande jamais votre phrase secrète.</p>
        <p>Pendant la phase de test, les paiements se font sur le réseau Pi Testnet : aucun Pi réel n'est dépensé.</p>
      </div>
      <p className="text-center text-xs text-slate-500">{DISCLAIMER}</p>
    </div>
  );
}

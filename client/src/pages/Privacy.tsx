import { Link } from "react-router-dom";
import { DISCLAIMER } from "../ui";

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section className="card space-y-2 text-sm"><h2 className="font-bold text-navy">{t}</h2>{children}</section>
);

export default function Privacy() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-navy">Conditions de confidentialité</h1>
      <p className="text-xs text-slate-500">Dernière mise à jour : 28 novembre 2026</p>

      <S t="Qui sommes-nous ?">
        <p>SERVICESPLUS ELECTRIC est une application de services électriques. Responsable du traitement : ADIKO Vincent, Côte d'Ivoire. Contact : <a className="font-semibold underline" href="mailto:vindiko201065@gmail.com">vindiko201065@gmail.com</a>. Voir aussi les <Link to="/mentions-legales" className="font-semibold underline">mentions légales</Link>.</p>
      </S>

      <S t="Données que nous collectons">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Compte Pi</b> : votre identifiant Pi et votre nom d'utilisateur Pi, obtenus via Pi Network lors de la connexion.</li>
          <li><b>Profil</b> (facultatif) : nom, téléphone, ville, quartier, adresse.</li>
          <li><b>Demandes d'intervention</b> : description, adresse, téléphone et photos que vous joignez.</li>
          <li><b>Devis, commandes et paiements</b> : montants en Pi, identifiants de paiement et de transaction Pi, factures et reçus.</li>
          <li><b>Notifications et avis</b> que vous recevez ou publiez.</li>
          <li><b>Test de réception Testnet</b> (si vous y participez) : statut et identifiant de l'envoi de test.</li>
        </ul>
      </S>

      <S t="Ce que nous ne collectons jamais">
        <p>Nous ne vous demandons jamais votre phrase secrète Pi ni votre clé privée. Nous ne stockons pas l'adresse de votre portefeuille. Nous n'utilisons ni publicité, ni outil de suivi, ni cookies publicitaires.</p>
      </S>

      <S t="Pourquoi nous utilisons ces données">
        <ul className="list-disc space-y-1 pl-5">
          <li>Vous identifier et sécuriser votre accès.</li>
          <li>Traiter vos demandes, établir les devis, intervenir chez vous.</li>
          <li>Recevoir et vérifier vos paiements en Pi, émettre factures et reçus.</li>
          <li>Vous informer de l'avancement de vos demandes.</li>
          <li>Prévenir la fraude et assurer le bon fonctionnement du service.</li>
        </ul>
      </S>

      <S t="Qui peut voir vos données">
        <p>Seuls l'équipe de SERVICESPLUS ELECTRIC et le technicien assigné à votre demande y accèdent, dans la mesure nécessaire à l'intervention. Vos photos ne sont pas publiques. Nous ne vendons pas vos données.</p>
        <p>Nos prestataires techniques : Pi Network (connexion et paiements), Render (hébergement) et Supabase (base de données), qui peuvent traiter des données hors de votre pays. Les paiements sont enregistrés sur la blockchain Pi, qui est publique par nature : nous ne pouvons pas les en effacer.</p>
      </S>

      <S t="Paiements">
        <p>Tous les paiements se font exclusivement en Pi (π). Pendant la phase de test, le réseau Pi Testnet est utilisé : aucun Pi réel n'est dépensé.</p>
      </S>

      <S t="Durée de conservation">
        <p>Vos données sont conservées tant que votre compte existe. Les factures et les enregistrements de paiement sont gardés le temps nécessaire à nos obligations comptables et légales.</p>
      </S>

      <S t="Sécurité">
        <p>Connexion vérifiée côté serveur auprès de Pi, accès protégés, échanges chiffrés (HTTPS), accès administrateur séparé et limité. Aucun système n'est parfaitement sûr : en cas d'incident touchant vos données, nous vous en informerons.</p>
      </S>

      <S t="Vos droits">
        <p>Vous pouvez demander l'accès à vos données, leur correction ou la suppression de votre compte en écrivant à <a className="font-semibold underline" href="mailto:vindiko201065@gmail.com">vindiko201065@gmail.com</a>. Vous pouvez modifier votre profil depuis l'onglet Compte.</p>
      </S>

      <S t="Enfants">
        <p>Ce service s'adresse aux personnes majeures. Nous ne collectons pas sciemment de données sur des enfants.</p>
      </S>

      <S t="Modifications">
        <p>Cette page peut évoluer. La date de dernière mise à jour figure en haut.</p>
      </S>

      <p className="text-center text-xs text-slate-500">{DISCLAIMER}</p>
    </div>
  );
}

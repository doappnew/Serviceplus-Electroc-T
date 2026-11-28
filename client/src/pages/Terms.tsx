import { Link } from "react-router-dom";
import { DISCLAIMER } from "../ui";

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section className="card space-y-2 text-sm"><h2 className="font-bold text-navy">{t}</h2>{children}</section>
);

export default function Terms() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-navy">Conditions d'utilisation</h1>
      <p className="text-xs text-slate-500">Dernière mise à jour : 28 novembre 2026</p>

      <S t="1. Objet">
        <p>SERVICESPLUS ELECTRIC permet de consulter des prestations électriques, d'en demander l'intervention, de recevoir et accepter des devis et de les payer en Pi (π). En utilisant l'application, vous acceptez ces conditions. Éditeur : voir les <Link to="/mentions-legales" className="font-semibold underline">mentions légales</Link>.</p>
      </S>

      <S t="2. Compte">
        <p>Vous vous connectez avec votre compte Pi, dans Pi Browser. Vous êtes responsable de l'usage de votre compte et des informations que vous fournissez (adresse, téléphone). Vous devez être majeur.</p>
      </S>

      <S t="3. Demandes, devis et interventions">
        <ul className="list-disc space-y-1 pl-5">
          <li>Une demande d'intervention n'est pas un engagement : le prix est fixé par un devis envoyé par SERVICESPLUS ELECTRIC.</li>
          <li>Le devis, exprimé en Pi, détaille matériel, main-d'œuvre, frais, acompte et solde. Il est valable jusqu'à la date indiquée.</li>
          <li>Le devis n'engage les deux parties qu'après votre acceptation dans l'application.</li>
          <li>Vous pouvez annuler une demande avant son acceptation. Après acceptation, le devis n'est plus modifiable.</li>
          <li>Vous vous engagez à donner un accès sûr au lieu d'intervention et des informations exactes.</li>
        </ul>
      </S>

      <S t="4. Paiements en Pi">
        <ul className="list-disc space-y-1 pl-5">
          <li>Tous les prix et paiements sont exclusivement en Pi (π), sans aucune autre monnaie.</li>
          <li>Le montant est déterminé par le serveur à partir du devis accepté. Un paiement n'est considéré comme reçu qu'après vérification sur le réseau Pi.</li>
          <li>Une facture et un reçu en Pi sont émis après paiement.</li>
          <li>Les transactions Pi sont définitives et ne peuvent pas être annulées par l'application. Les éventuels remboursements se font au cas par cas, en Pi, après accord entre les parties.</li>
          <li>Nous ne vous demandons jamais votre phrase secrète Pi.</li>
        </ul>
      </S>

      <S t="5. Phase de test (Testnet)">
        <p>Pendant la phase de test, l'application fonctionne sur le réseau Pi Testnet : les Pi utilisés n'ont aucune valeur. Les paiements et envois de test peuvent être interrompus, réinitialisés ou supprimés à tout moment. Aucune prestation n'est garantie sur la base d'un paiement Testnet.</p>
      </S>

      <S t="6. Usages interdits">
        <p>Il est interdit de fournir de fausses informations, de tenter de contourner les paiements ou la sécurité, de perturber le service, ou d'y publier des contenus illégaux ou injurieux.</p>
      </S>

      <S t="7. Responsabilité">
        <p>Nous apportons le plus grand soin à nos interventions. Les photos et descriptions du catalogue sont indicatives. Le service est fourni « en l'état » : sa disponibilité dépend notamment de Pi Network et de nos hébergeurs, et peut être interrompue. Dans les limites permises par la loi, notre responsabilité est limitée aux dommages directs liés à une prestation facturée.</p>
      </S>

      <S t="8. Données personnelles">
        <p>L'usage de vos données est décrit dans les <Link to="/confidentialite" className="font-semibold underline">conditions de confidentialité</Link>.</p>
      </S>

      <S t="9. Modification et suspension">
        <p>Nous pouvons modifier ces conditions ou suspendre un compte en cas d'abus. La date de mise à jour figure en haut de cette page.</p>
      </S>

      <S t="10. Droit applicable et contact">
        <p>Ces conditions sont régies par le droit applicable en Côte d'Ivoire. Pour toute question : <a className="font-semibold underline" href="mailto:vindiko201065@gmail.com">vindiko201065@gmail.com</a>.</p>
      </S>

      <p className="text-center text-xs text-slate-500">{DISCLAIMER}</p>
    </div>
  );
}

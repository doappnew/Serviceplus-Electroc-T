import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type Lang = "fr" | "en";
const KEY = "sp_lang";
const read = (): Lang => { try { return localStorage.getItem(KEY) === "en" ? "en" : "fr"; } catch { return "fr"; } };

/** Le français est la langue source : le texte français sert de clé, l'anglais est cherché ici. */
const EN: Record<string, string> = {
  "Chargement…": "Loading…",
  // Navigation et en-tête
  "Accueil": "Home", "Commandes": "Orders", "Paiements": "Payments", "Compte": "Account",
  "Votre partenaire en électricité générale": "Your general electrical partner",
  "π Connexion": "π Log in",
  "Administration": "Administration",
  "Demandes, prestations, finance": "Requests, services, finance",
  "Mentions légales": "Legal notice", "Confidentialité": "Privacy", "Conditions": "Terms",
  "Application indépendante, non affiliée à Pi Network ni approuvée par lui.": "Independent application, not affiliated with or endorsed by Pi Network.",
  // Connexion
  "Pi Browser est requis pour la connexion.": "Pi Browser is required to log in.",
  "Se connecter avec Pi Network": "Log in with Pi Network",
  "Votre phrase secrète ne vous est jamais demandée.": "You are never asked for your secret passphrase.",
  "Connectez-vous avec Pi pour suivre vos demandes.": "Log in with Pi to follow your requests.",
  "Connectez-vous avec Pi pour voir cette demande.": "Log in with Pi to view this request.",
  "Connectez-vous avec Pi pour consulter vos paiements.": "Log in with Pi to view your payments.",
  "Connectez-vous avec Pi pour envoyer une demande d'intervention.": "Log in with Pi to send a service request.",
  "π Se connecter avec le compte Pi": "π Log in with your Pi account",
  "Ouvrez l'application dans Pi Browser pour vous connecter.": "Open the app in Pi Browser to log in.",
  // Accueil et prix
  "Devis et paiements en Pi.": "Quotes and payments in Pi.",
  "⚡ Demander une intervention": "⚡ Request a service",
  "Demander une intervention": "Request a service",
  "Promotions": "Promotions", "Catégories de services": "Service categories", "Demander": "Request", "Témoignages": "Testimonials",
  "À partir de": "From", "Prix sur devis": "Price on quote",
  "Nos prestations": "Our services", "Toutes": "All", "Aucune prestation dans cette catégorie.": "No service in this category.",
  // Statuts
  "Nouvelle demande": "New request", "En étude": "Under review", "Devis envoyé": "Quote sent", "Devis accepté": "Quote accepted",
  "Intervention programmée": "Service scheduled", "Travaux en cours": "Work in progress", "Travaux terminés": "Work completed", "Annulée": "Cancelled",
  "En attente": "Pending", "En cours": "In progress", "Confirmé": "Confirmed", "Échoué": "Failed", "Annulé": "Cancelled",
  "Acompte": "Deposit", "Solde": "Balance", "Totalité": "Full amount",
  // Commandes
  "Mes commandes": "My orders", "Aucune demande pour le moment.": "No requests yet.", "Devis : ": "Quote: ",
  "Technicien : ": "Technician: ", "Annuler cette demande ?": "Cancel this request?", "Demande annulée": "Request cancelled", "Annuler la demande": "Cancel request",
  "Devis ": "Quote ", "Valide jusqu'au ": "Valid until ", "Main-d'œuvre": "Labor", "Frais supplémentaires": "Extra fees", "TOTAL": "TOTAL",
  "Acompte demandé": "Deposit requested", "Solde restant": "Remaining balance", "Déjà payé": "Already paid",
  "Frais de demande de devis": "Quote request fee",
  "Pour envoyer votre demande au prestataire, payez les frais de demande de devis en Pi :": "To send your request to the provider, pay the quote request fee in Pi:",
  "Payer les frais en Pi": "Pay the fee in Pi",
  "Payer plus tard depuis ma demande": "Pay later from my request",
  "Le prestataire va établir votre devis en Pi. Vous le recevrez dans le suivi de votre demande et pourrez alors payer ou décliner.": "The provider will prepare your quote in Pi. You will receive it in your request tracking and can then pay or decline.",
  "Les frais de demande de devis restent à payer pour envoyer votre demande :": "The quote request fee is still to be paid to send your request:",
  "Frais payés en Pi ✔ Demande envoyée": "Fee paid in Pi ✔ Request sent",
  "Payer maintenant": "Pay now",
  "Décliner": "Decline",
  "En attente de paiement": "Awaiting payment",
  "Veuillez patienter…": "Please wait…",
  "Devis accepté. Vous pouvez maintenant payer en Pi.": "Quote accepted. You can now pay in Pi.", "Accepter le devis": "Accept quote", "Devis refusé": "Quote declined", "Refuser": "Decline",
  "Paiement exclusivement en Pi, autorisé dans Pi Browser. La confirmation est vérifiée par le serveur.": "Payment exclusively in Pi, authorized in Pi Browser. Confirmation is verified by the server.",
  "Acompte confirmé en Pi ✔": "Deposit confirmed in Pi ✔", "Payer l'acompte en Pi": "Pay the deposit in Pi",
  "Solde confirmé en Pi ✔": "Balance confirmed in Pi ✔", "Payer le solde en Pi": "Pay the balance in Pi",
  "Paiement confirmé en Pi ✔": "Payment confirmed in Pi ✔", "Payer la totalité en Pi": "Pay the full amount in Pi",
  "Devis intégralement payé en Pi ✔": "Quote fully paid in Pi ✔", "Paiements Pi": "Pi payments", "Suivi": "Tracking",
  "Votre avis": "Your review", "Votre commentaire": "Your comment", "Envoyer": "Send", "Merci pour votre avis !": "Thank you for your review!",
  // Paiements
  "Mes transactions Pi": "My Pi transactions", "Aucune transaction.": "No transactions.", "Transaction Pi : ": "Pi transaction: ",
  "Télécharger le reçu": "Download receipt", "Mes factures (en Pi)": "My invoices (in Pi)",
  "Aucune facture. Elle est générée après votre premier paiement confirmé.": "No invoice. It is generated after your first confirmed payment.",
  "PAYÉE": "PAID", "PARTIELLE": "PARTIAL", "Total ": "Total ", " · Payé ": " · Paid ", " · Solde ": " · Balance ", "Télécharger la facture PDF": "Download invoice (PDF)",
  // Formulaire de demande
  "Demande envoyée": "Request sent", "Votre référence :": "Your reference:",
  "Vous recevrez un devis en Pi. Aucun paiement n'est demandé avant que vous ayez accepté le devis.": "You will receive a quote in Pi. No payment is requested before you accept the quote.",
  "Suivre ma demande": "Track my request", "Service demandé": "Requested service", "— Choisir —": "— Select —", "Nom": "Name", "Téléphone": "Phone",
  "Description du problème": "Problem description", "Ville": "City", "Quartier": "District", "Adresse": "Address",
  "Date souhaitée": "Preferred date", "Heure souhaitée": "Preferred time", "Photos (facultatif, 5 max, JPEG/PNG/WebP)": "Photos (optional, max 5, JPEG/PNG/WebP)",
  "Envoi…": "Sending…", "Envoyer la demande": "Send request",
  // Compte
  "Identifiant Pi": "Pi username", "Déconnexion": "Log out", "Factures": "Invoices",
  "Test de paiement Testnet (facultatif)": "Testnet payment test (optional)",
  "Payez un petit montant d'essai en Pi pour vérifier le parcours de paiement. Ouvert à tous les clients : demandez une prestation d'essai, puis réglez le devis reçu.": "Pay a small test amount in Pi to check the payment flow. Open to all customers: request a test service, then pay the quote you receive.",
  "Demander une prestation d'essai": "Request a test service",
  "Réseau Pi Testnet : aucun Pi réel n'est dépensé.": "Pi Testnet network: no real Pi is spent.",
  "Envoi de test reçu ✔": "Test transfer received ✔", "Test de réception Testnet": "Testnet receiving test",
  "Recevoir mon envoi de test (Testnet)": "Receive my test transfer (Testnet)", "Envoi en cours…": "Sending…",
  "Informations personnelles": "Personal information", "Informations enregistrées": "Information saved", "Nom complet": "Full name", "Enregistrer": "Save",
  "Notifications": "Notifications", "Tout marquer lu": "Mark all as read", "Aucune notification.": "No notifications.",
  // Page de bienvenue
  "Bienvenue": "Welcome",
  // Catégories
  "Électricité générale": "General electricity", "Instrumentation": "Instrumentation", "Réseau informatique et télécoms": "IT network and telecoms",
  "Sécurité": "Security", "Groupes électrogènes": "Generators", "Rebobinage": "Rewinding", "Froid et climatisation": "Refrigeration and air conditioning",
  "BTP": "Building and civil works", "Divers": "Miscellaneous",
  // Prestations
  "Études et projets électriques HT/BT/EP": "HV/LV/street-lighting electrical studies and projects",
  "Étude et réalisation de projets électriques haute tension, basse tension et éclairage public.": "Design and execution of high-voltage, low-voltage and street-lighting electrical projects.",
  "Postes de transformation et cellules HT": "Transformer stations and HV switchgear",
  "Fourniture, raccordement et mise en service de transformateurs et de cellules moyenne tension.": "Supply, connection and commissioning of transformers and medium-voltage switchgear.",
  "Câblage d'armoires et de coffrets électriques": "Electrical cabinet and enclosure wiring",
  "Câblage et assemblage d'armoires et coffrets de distribution et de commande.": "Wiring and assembly of distribution and control cabinets and enclosures.",
  "Machines électriques à courant alternatif et continu": "AC and DC electrical machines",
  "Installation, dépannage et remise en état de machines électriques tournantes.": "Installation, repair and refurbishment of rotating electrical machines.",
  "Automatismes industriels": "Industrial automation",
  "Conception et mise en œuvre d'automatismes et d'armoires de commande industrielles.": "Design and implementation of automation systems and industrial control cabinets.",
  "Électricité domestique et industrielle": "Residential and industrial electricity",
  "Installations, tableaux, dépannages et maintenance pour logements, commerces et industries.": "Installations, panels, repairs and maintenance for homes, shops and industry.",
  "Énergie solaire photovoltaïque": "Photovoltaic solar energy",
  "Dimensionnement et mise en œuvre de systèmes photovoltaïques : panneaux, onduleurs et stockage.": "Sizing and installation of photovoltaic systems: panels, inverters and storage.",
  "Conception de projet d'instrumentation": "Instrumentation project design",
  "Étude et conception de projets d'instrumentation et de mesure.": "Design of instrumentation and measurement projects.",
  "Systèmes d'asservissement": "Control and servo systems",
  "Mise en place de systèmes d'asservissement et de régulation.": "Setting up servo and regulation systems.",
  "Autocoms et PABX": "PABX telephone systems",
  "Conception et mise en œuvre d'autocommutateurs et de PABX.": "Design and installation of PABX telephone exchanges.",
  "Installation de pylônes": "Pylon installation", "Installation de pylônes pour équipements de télécommunication.": "Installation of pylons for telecommunication equipment.",
  "Audit des systèmes télécoms": "Telecom systems audit", "Audit des installations et systèmes de télécommunication.": "Audit of telecommunication installations and systems.",
  "Optimisation des systèmes télécoms": "Telecom systems optimization", "Optimisation des performances de vos systèmes télécoms.": "Performance optimization of your telecom systems.",
  "Fibre optique": "Optical fiber", "Déploiement et raccordement de fibre optique.": "Deployment and connection of optical fiber.",
  "Alarmes": "Alarms", "Installation de systèmes d'alarme.": "Installation of alarm systems.",
  "Vidéosurveillance": "Video surveillance", "Installation de caméras de vidéosurveillance.": "Installation of video surveillance cameras.",
  "Caméras infrarouges": "Infrared cameras", "Caméras à vision nocturne infrarouge.": "Infrared night-vision cameras.",
  "Caméras motorisées": "Motorized cameras", "Caméras motorisées pour une couverture étendue.": "Motorized cameras for wide coverage.",
  "Visualisation à distance": "Remote viewing", "Consultation de vos caméras à distance.": "View your cameras remotely.",
  "Fourniture de groupes électrogènes": "Generator supply", "Fourniture de groupes électrogènes adaptés à votre besoin de puissance.": "Supply of generators suited to your power needs.",
  "Installation de groupes électrogènes": "Generator installation", "Installation, raccordement et mise en service de groupes électrogènes.": "Installation, connection and commissioning of generators.",
  "Maintenance de groupes électrogènes": "Generator maintenance", "Entretien préventif et dépannage de groupes électrogènes.": "Preventive maintenance and repair of generators.",
  "Rebobinage de moteurs à courant alternatif": "AC motor rewinding", "Rebobinage de moteurs électriques asynchrones et synchrones.": "Rewinding of asynchronous and synchronous electric motors.",
  "Rebobinage de moteurs à courant continu": "DC motor rewinding", "Rebobinage d'induits et d'inducteurs de moteurs à courant continu.": "Rewinding of armatures and field coils of DC motors.",
  "Rebobinage de postes à souder": "Welding machine rewinding", "Remise en état des bobinages de postes à souder.": "Refurbishment of welding machine windings.",
  "Pompes immergées, submergées et suppresseurs": "Submersible pumps and pressure boosters", "Rebobinage des moteurs de pompes immergées, submergées, suppresseurs, etc.": "Rewinding of motors for submersible pumps, pressure boosters, etc.",
  "Chambres froides positives et négatives": "Positive and negative cold rooms", "Installation de chambres froides à température positive et négative.": "Installation of positive and negative temperature cold rooms.",
  "Conception et construction de bâtiments": "Building design and construction", "Conception et mise en œuvre de bâtiments.": "Design and construction of buildings.",
  "Autres prestations": "Other services", "Un besoin spécifique ? Décrivez-le, nous vous envoyons un devis en Pi.": "A specific need? Describe it and we will send you a quote in Pi.",
};

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (s: string) => string; locale: string }
const LangCtx = createContext<Ctx>({ lang: "fr", setLang: () => undefined, t: (s) => s, locale: "fr-FR" });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(read());
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(KEY, l); } catch { /* stockage indisponible */ }
    document.documentElement.lang = l;
  }, []);
  const t = useCallback((s: string) => (lang === "en" ? EN[s] ?? s : s), [lang]);
  return <LangCtx.Provider value={{ lang, setLang, t, locale: lang === "en" ? "en-GB" : "fr-FR" }}>{children}</LangCtx.Provider>;
}
export const useLang = () => useContext(LangCtx);
export const useT = () => useContext(LangCtx).t;

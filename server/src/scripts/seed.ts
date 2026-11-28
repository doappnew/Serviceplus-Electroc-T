import bcrypt from "bcryptjs";
import { pool, q, q1 } from "../db.js";

const email = (process.env.ADMIN_EMAIL ?? "").toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";
if (!email || password.length < 12) {
  console.error("ADMIN_EMAIL et ADMIN_PASSWORD (12 caractères min.) sont requis.");
  process.exit(1);
}
await q(
  `INSERT INTO admin_users (email,password_hash,full_name) VALUES ($1,$2,$3)
   ON CONFLICT (email) DO NOTHING`, // le mot de passe n'est défini qu'à la CRÉATION du compte
  [email, await bcrypt.hash(password, 12), process.env.ADMIN_NAME ?? "Administrateur"],
);

// Les 9 domaines d'activité de l'entreprise.
const categories: [string, string][] = [
  ["Électricité générale", "electricite-generale"],
  ["Instrumentation", "instrumentation"],
  ["Réseau informatique et télécoms", "reseau-telecoms"],
  ["Sécurité", "securite"],
  ["Groupes électrogènes", "groupes-electrogenes"],
  ["Rebobinage", "rebobinage"],
  ["Froid et climatisation", "froid"],
  ["BTP", "btp"],
  ["Divers", "divers"],
];
for (const [i, [name, slug]] of categories.entries())
  await q(
    `INSERT INTO service_categories (name,slug,sort_order) VALUES ($1,$2,$3)
     ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, sort_order=EXCLUDED.sort_order`,
    [name, slug, i],
  );

const img = (n: string) => `/img/${n}.jpg`;

// Prix de TEST en Pi (testnet) — l'administrateur les remplace par les tarifs réels dans Admin → Prestations.
// [catégorie, nom, description, image, populaire]
const services: [string, string, string, string | null, boolean][] = [
  // 1. Électricité générale
  ["electricite-generale", "Études et projets électriques HT/BT/EP", "Étude et réalisation de projets électriques haute tension, basse tension et éclairage public.", img("poste-exterieur"), true],
  ["electricite-generale", "Postes de transformation et cellules HT", "Fourniture, raccordement et mise en service de transformateurs et de cellules moyenne tension.", img("poste-transformation"), false],
  ["electricite-generale", "Câblage d'armoires et de coffrets électriques", "Câblage et assemblage d'armoires et coffrets de distribution et de commande.", img("armoire-cablage"), true],
  ["electricite-generale", "Machines électriques à courant alternatif et continu", "Installation, dépannage et remise en état de machines électriques tournantes.", img("machines-electriques"), false],
  ["electricite-generale", "Automatismes industriels", "Conception et mise en œuvre d'automatismes et d'armoires de commande industrielles.", img("automatisme"), false],
  ["electricite-generale", "Électricité domestique et industrielle", "Installations, tableaux, dépannages et maintenance pour logements, commerces et industries.", img("tableau-domestique"), true],
  ["electricite-generale", "Énergie solaire photovoltaïque", "Dimensionnement et mise en œuvre de systèmes photovoltaïques : panneaux, onduleurs et stockage.", img("solaire-toiture"), true],
  // 2. Instrumentation
  ["instrumentation", "Conception de projet d'instrumentation", "Étude et conception de projets d'instrumentation et de mesure.", img("instrumentation-modules"), false],
  ["instrumentation", "Systèmes d'asservissement", "Mise en place de systèmes d'asservissement et de régulation.", img("instrumentation-variateurs"), false],
  // 3. Réseau informatique et télécoms
  ["reseau-telecoms", "Autocoms et PABX", "Conception et mise en œuvre d'autocommutateurs et de PABX.", img("telecom-pabx"), false],
  ["reseau-telecoms", "Installation de pylônes", "Installation de pylônes pour équipements de télécommunication.", img("telecom-pylone"), false],
  ["reseau-telecoms", "Audit des systèmes télécoms", "Audit des installations et systèmes de télécommunication.", img("telecom-audit"), false],
  ["reseau-telecoms", "Optimisation des systèmes télécoms", "Optimisation des performances de vos systèmes télécoms.", img("telecom-optimisation"), false],
  ["reseau-telecoms", "Fibre optique", "Déploiement et raccordement de fibre optique.", img("telecom-fibre"), false],
  // 4. Sécurité
  ["securite", "Alarmes", "Installation de systèmes d'alarme.", img("alarme-clavier"), false],
  ["securite", "Vidéosurveillance", "Installation de caméras de vidéosurveillance.", img("camera-installation"), true],
  ["securite", "Caméras infrarouges", "Caméras à vision nocturne infrarouge.", img("camera-infrarouge"), false],
  ["securite", "Caméras motorisées", "Caméras motorisées pour une couverture étendue.", img("camera-ptz"), false],
  ["securite", "Visualisation à distance", "Consultation de vos caméras à distance.", img("camera-poteau"), false],
  // 5. Groupes électrogènes
  ["groupes-electrogenes", "Fourniture de groupes électrogènes", "Fourniture de groupes électrogènes adaptés à votre besoin de puissance.", img("groupe-capot"), true],
  ["groupes-electrogenes", "Installation de groupes électrogènes", "Installation, raccordement et mise en service de groupes électrogènes.", img("groupe-general-power"), false],
  ["groupes-electrogenes", "Maintenance de groupes électrogènes", "Entretien préventif et dépannage de groupes électrogènes.", img("groupe-ouvert"), false],
  // 6. Rebobinage
  ["rebobinage", "Rebobinage de moteurs à courant alternatif", "Rebobinage de moteurs électriques asynchrones et synchrones.", img("rebobinage-moteur-ac"), true],
  ["rebobinage", "Rebobinage de moteurs à courant continu", "Rebobinage d'induits et d'inducteurs de moteurs à courant continu.", img("rebobinage-moteur-dc"), false],
  ["rebobinage", "Rebobinage de postes à souder", "Remise en état des bobinages de postes à souder.", img("rebobinage-poste-soudure"), false],
  ["rebobinage", "Pompes immergées, submergées et suppresseurs", "Rebobinage des moteurs de pompes immergées, submergées, suppresseurs, etc.", img("rebobinage-pompes"), false],
  // 7. Froid
  ["froid", "Chambres froides positives et négatives", "Installation de chambres froides à température positive et négative.", null, false],
  // 8. BTP
  ["btp", "Conception et construction de bâtiments", "Conception et mise en œuvre de bâtiments.", img("btp-electricien"), false],
  // 9. Divers
  ["divers", "Autres prestations", "Un besoin spécifique ? Décrivez-le, nous vous envoyons un devis en Pi.", null, false],
];

const TEST_PRICES = ["0.1", "0.2", "0.5", "1", "2"];
// Prestations retirées du catalogue : supprimées, ou masquées si des demandes y sont déjà liées.
const removed = ["Téléphonie filaire et sans fil", "Sécurisation des équipements de téléphonie", "Stockage des images", "Climatiseurs et splits"];
for (const name of removed) {
  try { await q("DELETE FROM services WHERE name=$1", [name]); }
  catch { await q("UPDATE services SET active=false, popular=false WHERE name=$1", [name]); }
}

for (const [idx, [slug, name, description, image, popular]] of services.entries()) {
  const price = TEST_PRICES[idx % TEST_PRICES.length];
  const cat = await q1("SELECT id FROM service_categories WHERE slug=$1", [slug]);
  const existing = await q1("SELECT id FROM services WHERE name=$1", [name]);
  if (existing)
    await q("UPDATE services SET category_id=$2, description=$3, image_url=$4, popular=$5 WHERE id=$1", [existing.id, cat.id, description, image, popular]);
  else
    await q("INSERT INTO services (category_id,name,description,image_url,popular,indicative_price_pi) VALUES ($1,$2,$3,$4,$5,$6)", [cat.id, name, description, image, popular, price]);
}
// Une seule fois : applique les prix de test aux prestations encore « sur devis ».
if (!(await q1("SELECT 1 FROM company_settings WHERE key='test_prices_applied'"))) {
  for (const [idx, [, name]] of services.entries())
    await q("UPDATE services SET indicative_price_pi=$2 WHERE name=$1 AND indicative_price_pi IS NULL", [name, TEST_PRICES[idx % TEST_PRICES.length]]);
  await q("INSERT INTO company_settings (key,value) VALUES ('test_prices_applied','1') ON CONFLICT (key) DO NOTHING");
}
await q(
  `INSERT INTO company_settings (key,value) VALUES ('name','SERVICESPLUS ELECTRIC'),('slogan','Votre partenaire en électricité générale')
   ON CONFLICT (key) DO NOTHING`,
);
console.log(`Données initiales créées : ${categories.length} catégories, ${services.length} prestations.`);
await pool.end();

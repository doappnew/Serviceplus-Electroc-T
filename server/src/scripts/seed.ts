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
   ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash`,
  [email, await bcrypt.hash(password, 12), process.env.ADMIN_NAME ?? "Administrateur"],
);

const categories = [
  ["Installation électrique", "installation"],
  ["Dépannage électrique", "depannage"],
  ["Éclairage et luminaires", "eclairage"],
  ["Tableaux électriques", "tableaux"],
  ["Énergie solaire", "solaire"],
  ["Rénovation électrique", "renovation"],
  ["Maintenance électrique", "maintenance"],
  ["Sécurité et vidéosurveillance", "securite"],
];
for (const [i, [name, slug]] of categories.entries())
  await q("INSERT INTO service_categories (name,slug,sort_order) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING", [name, slug, i]);

// Exemples de prestations SANS prix : les tarifs réels en Pi sont à saisir par l'administrateur.
const samples: [string, string, string, boolean][] = [
  ["installation", "Installation électrique complète", "Installation neuve d'un logement ou d'un local.", true],
  ["depannage", "Dépannage urgent", "Recherche de panne et remise en service.", true],
  ["eclairage", "Pose de luminaires", "Fourniture et pose d'éclairage intérieur et extérieur.", false],
  ["tableaux", "Remplacement de tableau électrique", "Mise aux normes du tableau et des protections.", false],
  ["solaire", "Installation solaire", "Panneaux, onduleur et batteries.", true],
  ["renovation", "Rénovation électrique", "Remise à niveau d'une installation ancienne.", false],
  ["maintenance", "Contrat de maintenance", "Contrôle périodique des installations.", false],
  ["securite", "Vidéosurveillance", "Caméras et enregistreur.", false],
];
for (const [slug, name, description, popular] of samples) {
  const cat = await q1("SELECT id FROM service_categories WHERE slug=$1", [slug]);
  if (!(await q1("SELECT 1 FROM services WHERE name=$1", [name])))
    await q("INSERT INTO services (category_id,name,description,popular) VALUES ($1,$2,$3,$4)", [cat.id, name, description, popular]);
}
await q(
  `INSERT INTO company_settings (key,value) VALUES ('name','SERVICESPLUS ELECTRIC'),('slogan','Votre partenaire en électricité générale')
   ON CONFLICT (key) DO NOTHING`,
);
console.log("Données initiales créées.");
await pool.end();

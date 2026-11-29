import { pool, q1 } from "../db.js";

// Donne le rôle administrateur à un compte Pi déjà connecté une fois : node dist/scripts/make-admin.js NOM_PI
const name = process.argv[2];
if (!name) {
  console.error("Usage : node dist/scripts/make-admin.js NOM_UTILISATEUR_PI");
  process.exit(1);
}
const u = await q1("UPDATE users SET role='admin' WHERE lower(pi_username)=lower($1) RETURNING pi_username", [name]);
console.log(u ? `Rôle administrateur donné à ${u.pi_username}.` : "Aucun compte trouvé : connectez-vous d'abord une fois avec Pi.");
await pool.end();
process.exit(u ? 0 : 1);

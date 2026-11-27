# Guide de déploiement

## 1. Base de données PostgreSQL
Supabase, Render Postgres ou autre. Récupérer la chaîne `DATABASE_URL`. Le backend est le seul client de la base (clé/identifiants uniquement côté serveur).

## 2. Hébergement (Render, un seul service web)
- Type : Web Service, runtime Node, **`NODE_VERSION=22`**.
- Build : `npm install && npm run build`
- Start : `npm run start`
- Un seul service sert l'API et le front compilé (`client/dist`), donc `/validation-key.txt` est servi à la racine du domaine.
- Variables : `DATABASE_URL`, `JWT_SECRET` (≥ 32 caractères aléatoires), `PI_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`, `UPLOAD_DIR`.
- Photos : le disque Render gratuit est éphémère. Pour la production, attacher un disque persistant et pointer `UPLOAD_DIR` dessus (ou migrer vers un stockage objet).
- Activer Auto-Deploy. Les instances gratuites s'endorment (premier appel ≈ 50 s) : prévenir les testeurs.
- Ne **jamais** confirmer un « Rollback » Render sans vérifier les variables d'environnement : il peut restaurer une ancienne `PI_API_KEY`.

Première mise en service, une fois : `npm run migrate && npm run seed` (Shell Render ou depuis votre poste avec `DATABASE_URL`).

## 3. Pi Developer Portal (Testnet)
1. Créer l'application ; URL = le domaine Render (pas une adresse `*.pinet.com`, qui ne permet pas d'envoyer le fichier de validation).
2. Mettre la clé affichée dans `client/public/validation-key.txt`, redéployer, valider le domaine.
3. Générer la clé API **de cette application** → `PI_API_KEY`.
4. Créer le portefeuille de l'application (sans quoi Pi affiche « App Wallet Misconfigured »). Ne partagez jamais la clé secrète (S…) ni la phrase secrète.
5. Ouvrir l'application depuis l'URL enregistrée, dans Pi Browser.

## 4. Diagnostic rapide (logs du serveur)
| Ligne de log | Signification |
|---|---|
| `pi: API Pi … 401` | clé API absente ou fausse pour cette app |
| `pi: API Pi GET /payments/{id} 404 payment_not_found` | l'URL ouverte n'est pas celle de l'app dont vous utilisez la clé |
| `pi: API Pi GET /me 401` | jeton de connexion invalide |
| popup « App Wallet Misconfigured » sans ligne `pi:` | portefeuille de l'app non créé |

## 5. Passage au Mainnet
Seulement après un paiement Testnet complet vérifié en base et sur l'explorateur : application Mainnet enregistrée (KYC, portefeuille distinct, URL de production vérifiée), nouvelle `PI_API_KEY`, tarifs réels saisis en Pi, rotation de toutes les clés ayant transité par une conversation, relecture des mentions légales, sauvegardes de la base programmées.

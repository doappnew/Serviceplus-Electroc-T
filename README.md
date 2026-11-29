# SERVICESPLUS ELECTRIC

Application web (compatible Pi Browser) de prestations électriques. **Tous les prix, devis, acomptes, soldes, factures et paiements sont exclusivement en Pi (Pi Network).** Aucune autre devise ni aucun autre moyen de paiement n'existe dans le code.

## Statut honnête

| Élément | État |
|---|---|
| Frontend client + admin, backend, base PostgreSQL | Développés, compilent, testés en local |
| Calculs financiers (BigInt / NUMERIC, pas de float) | Testés (`npm test`) |
| Logique de paiement serveur (montant, propriétaire, idempotence, vérification) | Testée de bout en bout contre une **API Pi simulée** (`server/tests/e2e-mock-pi.mjs`, 18 vérifications) |
| **Intégration Pi réelle (login, paiement) sur Testnet** | **Non testée** : elle exige Pi Browser, une app enregistrée dans le Pi Developer Portal et une clé API. À valider par vous (voir ci-dessous) |
| Mainnet | Non préparé tant que le Testnet n'est pas validé |

## Structure

```
database/schema.sql        19 tables, montants NUMERIC(20,7), devise CHECK = 'PI'
server/                    Node 22 + Express 5 + TypeScript
  src/money.ts             arithmétique exacte en Pi (BigInt)
  src/pi.ts                appels à l'API Pi (/me, approve, complete)
  src/routes/              auth, public, customer, payments, admin
  src/pdf.ts               factures et reçus PDF en Pi
  tests/e2e-mock-pi.mjs    test de bout en bout avec Pi simulé
client/                    React 18 + TypeScript + Tailwind (Vite)
  public/validation-key.txt  clé de validation du domaine (Pi Developer Portal)
```

## Installation locale

Prérequis : Node 22+, PostgreSQL 14+.

```bash
cp .env.example .env        # puis renseigner DATABASE_URL, JWT_SECRET, ADMIN_*, PI_API_KEY
npm install
npm run migrate             # crée les tables
npm run seed                # catégories, prestations d'exemple (sans prix), compte admin
npm run dev:server          # http://localhost:3000
npm run dev:client          # http://localhost:5173 (proxy /api)
npm test                    # tests des calculs en Pi
```

Les prestations d'exemple n'ont **volontairement aucun prix** : saisissez vos tarifs réels en Pi dans *Admin → Prestations*.
Espace administrateur : intégré à l'onglet Compte (lien « Administration », visible seulement pour un compte au rôle `admin`). Donner le rôle : `update users set role='admin' where lower(pi_username)=lower('NOM_PI');`.

## Catalogue et photos

Le catalogue reprend les 9 domaines d'activité de l'entreprise (électricité générale, instrumentation, réseau et télécoms, sécurité, groupes électrogènes, rebobinage, froid, BTP, divers) : voir `server/src/scripts/seed.ts` (33 prestations, sans prix : tarifs en Pi à saisir dans *Admin → Prestations*).

Les photos sont dans `client/public/img/` (optimisées, 960 px max). **Avant la mise en production**, vérifier les droits d'utilisation : plusieurs photos ressemblent à des visuels de fabricants ou d'internet et montrent des marques tierces (Schneider Electric, Merlin Gerin, Kohler SDMO, General Power, SACEM). Les remplacer par vos propres photos de chantier évite tout risque de droits d'auteur ou de confusion avec une revendication de partenariat. Une image de prestation se change dans l'admin (URL https ou chemin `/img/...`).

## Flux de paiement (conforme au cahier des charges)

1. Le client accepte le devis (aucun paiement avant).
2. `POST /api/payments/prepare` : **le serveur** fixe le montant en Pi (acompte, solde ou totalité).
3. Le client autorise dans Pi Browser (`Pi.createPayment`).
4. `/payments/approve` : le serveur relit le paiement chez Pi et contrôle propriétaire, montant et référence avant d'approuver.
5. `/payments/complete` : le serveur exige « approuvé + transaction vérifiée par Pi + txid » avant de confirmer ; l'appel est idempotent.
6. Enregistrement, facture (PDF), statut de commande, notification.

Gérés : double soumission, paiement interrompu (`/payments/incomplete` à la connexion), annulation, transaction non vérifiée. Aucune transaction n'est jamais simulée.

## Valider sur le Testnet Pi (à faire par vous)

1. Pi Developer Portal : créer l'app, URL = votre domaine déployé, copier la clé de validation dans `client/public/validation-key.txt`, valider le domaine, générer la clé API (`PI_API_KEY`), créer le portefeuille de l'app.
2. Ouvrir l'URL **dans Pi Browser** (le SDK n'existe pas ailleurs), se connecter, faire une demande, créer/envoyer un devis depuis l'admin, l'accepter, payer l'acompte.
3. Vérifier la base (`payments.status = 'completed'`, `txid` renseigné) **et** l'explorateur Testnet, pas seulement l'écran de succès.

Voir `docs/DEPLOIEMENT.md` pour l'hébergement (Render + PostgreSQL/Supabase) et le passage au Mainnet.

## Dépannage connexion Pi

- **« Pi : Authentication failed »** avant tout appel au serveur : l'application demande à la connexion seulement le droit `username`. Le droit `payments` est demandé au moment de payer.
- **En-têtes de sécurité** : `helmet` (CSP, COOP, CORP) peut bloquer le SDK Pi dans le Pi Browser. Il est donc **désactivé par défaut**. Mettre `STRICT_HEADERS=1` (variable d'environnement) pour l'activer une fois la connexion validée.
- `Pi.init({ version: "2.0" })` est appelé une seule fois, sans option `sandbox`.
- **Plafond de test** : `PI_MAX_PAYMENT` (en Pi) refuse tout paiement supérieur, avec le message « Montant maximal autorisé pendant la phase de test : X Pi. ».

## Tests Testnet (variables Render)

| Variable | Rôle |
|---|---|
| `PI_API_KEY` | Clé API Pi de l'application |
| `PI_WALLET_SEED` | Clé secrète du portefeuille de l'application (A2U). **Render uniquement**, jamais dans le code ni les journaux |
| `TESTNET_PAYOUT` | `1` pour ouvrir le test de réception (5 pionniers) ; sinon la route répond 404 « Indisponible » |
| `TESTNET_PAYOUT_AMOUNT` | Montant envoyé à chaque pionnier (0,1 Pi par défaut, jamais plus de 1) |
| `PI_MAX_PAYMENT` | Plafond d'un paiement pendant la phase de test (en Pi) |
| `STRICT_HEADERS` | `1` pour activer helmet |

L'administrateur clôture les tests dans **Admin → Tests Testnet** : tous les boutons et messages disparaissent. L'envoi A2U utilise le paquet officiel `pi-backend` (à installer : `npm install -w server pi-backend`).

## Sécurité

Sessions JWT signées ; rôle admin relu en base à chaque appel ; identité Pi vérifiée côté serveur via `/v2/me` (jamais l'uid envoyé par le navigateur) ; validation Zod de toutes les entrées ; requêtes SQL paramétrées ; limitation de débit ; en-têtes Helmet/CSP ; photos accessibles uniquement à leur propriétaire et à l'admin, types et taille contrôlés ; secrets uniquement en variables d'environnement ; aucune clé ni jeton dans les logs ; journal des échanges Pi dans `pi_transactions`.

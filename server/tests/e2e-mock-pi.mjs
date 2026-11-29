// Test de bout en bout contre une API Pi SIMULÉE localement (mock).
// ⚠️ Ceci valide la logique serveur (montants, vérifications, idempotence) —
// cela NE prouve PAS que l'intégration fonctionne sur le Testnet Pi réel.
//
// Usage : démarrer le serveur avec PI_API_BASE=http://localhost:3222 PI_API_KEY=testkey
//         puis : node tests/e2e-mock-pi.mjs   (BASE=http://localhost:3111)
import http from "node:http";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.env.BASE ?? "http://localhost:3111";
const pi = new Map(); // identifier -> payment

const mock = http.createServer((req, res) => {
  const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  const url = new URL(req.url, "http://x");
  const m = url.pathname.match(/^\/payments\/([^/]+)(?:\/(approve|complete))?$/);
  if (url.pathname === "/me") {
    const tok = (req.headers.authorization ?? "").replace("Bearer ", "");
    return tok.startsWith("tok-") ? send(200, { uid: "uid-" + tok.split("-")[1], username: tok.split("-")[1] }) : send(401, { error: "unauthorized" });
  }
  if (!m || req.headers.authorization !== "Key testkey") return send(401, { error: "unauthorized" });
  const p = pi.get(m[1]);
  if (!p) return send(404, { error: "payment_not_found" });
  if (m[2] === "approve") p.status.developer_approved = true;
  if (m[2] === "complete") p.status.developer_completed = true;
  send(200, p);
});
await new Promise((r) => mock.listen(3222, r));

const call = async (method, path, { token, json, form } = {}) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...(json ? { "content-type": "application/json" } : {}) },
    body: json ? JSON.stringify(json) : form,
  });
  const ct = res.headers.get("content-type") ?? "";
  return { status: res.status, body: ct.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};

let n = 0;
const ok = (label) => console.log(`  ✓ ${++n}. ${label}`);

try {
  // L'administrateur est un compte Pi ordinaire auquel on donne le rôle par commande (comme en production).
  const carol = (await call("POST", "/api/auth/pi", { json: { accessToken: "tok-carol-session" } })).body;
  assert.equal((await call("GET", "/api/me", { token: carol.token })).body.role, "customer"); ok("rôle « customer » par défaut");
  assert.equal((await call("GET", "/api/admin/dashboard", { token: carol.token })).status, 403); ok("avant promotion : accès admin refusé (403)");
  execFileSync("node", [fileURLToPath(new URL("../dist/scripts/make-admin.js", import.meta.url)), "carol"], { stdio: "pipe" });
  const admin = carol.token; // même jeton qu'un client : le rôle est relu en base
  assert.equal((await call("GET", "/api/me", { token: admin })).body.role, "admin"); ok("après promotion : le même compte est administrateur");
  const alice = (await call("POST", "/api/auth/pi", { json: { accessToken: "tok-alice-session" } })).body;
  assert.ok(alice.token); ok("connexion Pi (vérifiée via /me)");
  assert.equal((await call("POST", "/api/auth/pi", { json: { accessToken: "mauvais-token" } })).status, 401); ok("jeton Pi invalide refusé");
  assert.equal((await call("GET", "/api/admin/dashboard", { token: alice.token })).status, 403); ok("client refusé sur l'espace admin (403)");
  assert.equal((await call("GET", "/api/admin/dashboard", {})).status, 401); ok("sans connexion : 401");
  await call("PUT", "/api/me", { token: alice.token, json: { fullName: "A", phone: "1", city: "c", district: "d", address: "a", role: "admin" } });
  assert.equal((await call("GET", "/api/me", { token: alice.token })).body.role, "customer"); ok("un client ne peut pas se donner le rôle admin");

  const services = (await call("GET", "/api/services")).body;
  const form = new FormData();
  Object.entries({ fullName: "Alice Test", phone: "+22990000000", serviceId: services[0].id, description: "Prise défectueuse au salon", city: "Cotonou", district: "Akpakpa", address: "Rue 12" })
    .forEach(([k, v]) => form.append(k, v));
  const created = await call("POST", "/api/requests", { token: alice.token, form });
  assert.equal(created.status, 201); assert.match(created.body.reference, /^SPE-\d{8}-/); ok("demande créée, référence " + created.body.reference);
  const rid = created.body.id;
  assert.equal(created.body.feeRequired, true); assert.equal(created.body.feePi, "0.5"); ok("frais de demande exigés : 0.5 Pi");
  assert.equal((await call("GET", `/api/requests/${rid}`, { token: alice.token })).body.request.status, "awaiting_payment");
  assert.equal((await call("GET", "/api/admin/requests", { token: admin })).body.some((r) => r.id === rid), false); ok("demande non payée invisible pour l'admin");
  assert.equal((await call("POST", "/api/admin/quotes", { token: admin, json: { requestId: rid, description: "Essai avant paiement", validUntil: "2099-12-31", items: [{ label: "a", quantity: 1, unitPrice: "1" }], labor: "1", extraFees: "0", deposit: "0" } })).status, 409); ok("devis impossible avant paiement des frais");
  const feeFlow = async (tamper) => {
    const prep = await call("POST", "/api/payments/prepare-request-fee", { token: alice.token, json: { requestId: rid } });
    assert.equal(prep.status, 200, JSON.stringify(prep.body)); assert.equal(prep.body.amount, 0.5);
    const piId = "PIFEE-" + Math.random().toString(36).slice(2);
    pi.set(piId, { identifier: piId, user_uid: "uid-alice", amount: tamper ?? 0.5, memo: prep.body.memo, metadata: { paymentId: prep.body.paymentId }, to_address: "G...",
      status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false }, transaction: null });
    return { piId, paymentId: prep.body.paymentId };
  };
  let fee = await feeFlow(0.1);
  assert.equal((await call("POST", "/api/payments/approve", { token: alice.token, json: { paymentId: fee.paymentId, piPaymentId: fee.piId } })).status, 400); ok("frais : montant Pi falsifié refusé");
  fee = await feeFlow();
  assert.equal((await call("POST", "/api/payments/approve", { token: alice.token, json: { paymentId: fee.paymentId, piPaymentId: fee.piId } })).status, 200);
  assert.equal((await call("POST", "/api/payments/complete", { token: alice.token, json: { paymentId: fee.paymentId, piPaymentId: fee.piId, txid: "tx-fake-9" } })).status, 409);
  assert.equal((await call("GET", `/api/requests/${rid}`, { token: alice.token })).body.request.status, "awaiting_payment"); ok("frais non confirmés sans transaction vérifiée : demande toujours bloquée");
  Object.assign(pi.get(fee.piId), { transaction: { txid: "TX-FEE-1", verified: true } });
  assert.equal((await call("POST", "/api/payments/complete", { token: alice.token, json: { paymentId: fee.paymentId, piPaymentId: fee.piId, txid: "TX-FEE-1" } })).status, 200);
  assert.equal((await call("POST", "/api/payments/complete", { token: alice.token, json: { paymentId: fee.paymentId, piPaymentId: fee.piId } })).body.already, true);
  assert.equal((await call("GET", `/api/requests/${rid}`, { token: alice.token })).body.request.status, "new");
  assert.equal((await call("GET", "/api/admin/requests", { token: admin })).body.some((r) => r.id === rid), true); ok("frais payés : demande envoyée et visible par l'admin");
  assert.equal((await call("POST", "/api/payments/prepare-request-fee", { token: alice.token, json: { requestId: rid } })).status, 409); ok("frais déjà payés : pas de second paiement");

  const quote = await call("POST", "/api/admin/quotes", { token: admin, json: {
    requestId: rid, description: "Remplacement prise", validUntil: "2099-12-31",
    items: [{ label: "Câble 2,5 mm²", quantity: 1, unit: "m", unitPrice: "15" }], labor: "8", extraFees: "2", deposit: "10" } });
  assert.equal(quote.body.total, "25.0000000"); assert.equal(quote.body.balance, "15.0000000"); ok("devis 15+8+2 = 25 Pi, acompte 10, solde 15");
  const qid = quote.body.id;

  assert.equal((await call("POST", "/api/payments/prepare", { token: alice.token, json: { quoteId: qid, kind: "deposit" } })).status, 409); ok("paiement refusé sur un devis brouillon");
  await call("POST", `/api/admin/quotes/${qid}/send`, { token: admin });
  const detail = (await call("GET", `/api/requests/${rid}`, { token: alice.token })).body;
  assert.equal(detail.quote.status, "sent"); ok("devis envoyé et visible");
  assert.equal((await call("POST", "/api/payments/prepare", { token: alice.token, json: { quoteId: qid, kind: "deposit" } })).status, 409); ok("paiement refusé avant acceptation du devis");
  await call("POST", `/api/quotes/${qid}/accept`, { token: alice.token });

  const payFlow = async (kind, expected, uid = "uid-alice", tamperAmount) => {
    const prep = await call("POST", "/api/payments/prepare", { token: alice.token, json: { quoteId: qid, kind } });
    assert.equal(prep.status, 200, JSON.stringify(prep.body)); assert.equal(prep.body.amount, expected);
    const piId = "PIPAY-" + Math.random().toString(36).slice(2);
    pi.set(piId, { identifier: piId, user_uid: uid, amount: tamperAmount ?? prep.body.amount, memo: prep.body.memo, metadata: { paymentId: prep.body.paymentId },
      to_address: "G...", status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false }, transaction: null });
    return { piId, paymentId: prep.body.paymentId };
  };

  // Fraude : montant modifié côté Pi
  let f = await payFlow("deposit", 10, "uid-alice", 1);
  assert.equal((await call("POST", "/api/payments/approve", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId } })).status, 400); ok("montant Pi falsifié refusé à l'approbation");
  // Fraude : paiement d'un autre utilisateur Pi
  f = await payFlow("deposit", 10, "uid-bob");
  assert.equal((await call("POST", "/api/payments/approve", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId } })).status, 403); ok("paiement Pi d'un autre compte refusé");

  // Acompte normal
  f = await payFlow("deposit", 10);
  assert.equal((await call("POST", "/api/payments/approve", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId } })).status, 200); ok("acompte 10 Pi approuvé");
  assert.equal((await call("POST", "/api/payments/prepare", { token: alice.token, json: { quoteId: qid, kind: "balance" } })).status, 409); ok("double soumission bloquée pendant un paiement en cours");
  assert.equal((await call("POST", "/api/payments/complete", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId, txid: "tx-fake-1" } })).status, 409); ok("complétion refusée sans transaction vérifiée par Pi");
  Object.assign(pi.get(f.piId), { transaction: { txid: "TX-DEPOSIT-1", verified: true } });
  pi.get(f.piId).status.transaction_verified = true;
  assert.equal((await call("POST", "/api/payments/complete", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId, txid: "TX-DEPOSIT-1" } })).status, 200);
  const again = await call("POST", "/api/payments/complete", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId } });
  assert.equal(again.body.already, true); ok("acompte confirmé ; second callback idempotent");

  // Solde
  f = await payFlow("balance", 15);
  await call("POST", "/api/payments/approve", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId } });
  Object.assign(pi.get(f.piId), { transaction: { txid: "TX-BAL-1", verified: true } });
  assert.equal((await call("POST", "/api/payments/complete", { token: alice.token, json: { paymentId: f.paymentId, piPaymentId: f.piId } })).status, 200); ok("solde 15 Pi confirmé");

  const dash = (await call("GET", "/api/admin/dashboard", { token: admin })).body;
  assert.equal(dash.revenue_pi, "25.5000000"); assert.equal(dash.deposits_pi, "10.0000000"); assert.equal(dash.pending_balances_pi, "0.0000000"); ok("tableau de bord : 25.5 Pi reçus (dont 0.5 de frais), 10 Pi d'acompte, 0 Pi en attente");

  const invs = (await call("GET", "/api/invoices", { token: alice.token })).body;
  assert.equal(invs.length, 1); assert.equal(invs[0].status, "paid"); assert.equal(invs[0].balance_pi, "0.0000000");
  const pdf = await call("GET", `/api/invoices/${invs[0].id}/pdf`, { token: alice.token });
  assert.equal(pdf.body.subarray(0, 4).toString(), "%PDF"); ok("facture " + invs[0].number + " payée, PDF généré");
  if (process.env.SAVE_PDF) writeFileSync(process.env.SAVE_PDF, pdf.body);
  const pdfAdmin = await call("GET", `/api/invoices/${invs[0].id}/pdf`, { token: admin });
  assert.equal(pdfAdmin.status, 200); assert.equal(pdfAdmin.body.subarray(0, 4).toString(), "%PDF"); ok("l'administrateur télécharge le PDF de la facture");
  // Lien temporaire : le navigateur (Pi Browser) télécharge directement, sans jeton dans l'en-tête.
  const link = await call("POST", `/api/invoices/${invs[0].id}/link`, { token: admin, json: { kind: "pdf" } });
  assert.equal(link.status, 200);
  const viaLink = await fetch(BASE + link.body.url);
  assert.equal(viaLink.status, 200); assert.match(viaLink.headers.get("content-disposition") ?? "", /attachment; filename="facture-/);
  assert.equal(Buffer.from(await viaLink.arrayBuffer()).subarray(0, 4).toString(), "%PDF"); ok("PDF téléchargé via un lien signé (sans en-tête d'autorisation)");
  assert.equal((await fetch(BASE + link.body.url.replace("/pdf?", "/receipt?"))).status, 401); ok("un lien PDF ne donne pas accès au reçu");
  assert.equal((await fetch(BASE + `/api/invoices/${invs[0].id}/pdf?t=falsifie`)).status, 401); ok("lien falsifié refusé");
  assert.equal((await call("POST", `/api/invoices/${invs[0].id}/link`, { token: (await call("POST", "/api/auth/pi", { json: { accessToken: "tok-bob-session" } })).body.token, json: { kind: "pdf" } })).status, 404); ok("un autre client ne peut pas créer de lien pour cette facture");
  const det = (await call("GET", `/api/requests/${rid}`, { token: alice.token })).body;
  assert.equal(det.items[0].unit, "m"); ok("l'unité de l'équipement est enregistrée et renvoyée au client");

  const bob = (await call("POST", "/api/auth/pi", { json: { accessToken: "tok-bob-session" } })).body;
  assert.equal((await call("GET", "/api/admin/requests", { token: bob.token })).status, 403); ok("un autre client n'a aucun accès admin");
  const cats = (await call("GET", "/api/categories", {})).body;
  const svc = await call("POST", "/api/admin/services", { token: admin, json: { categoryId: cats[0].id, name: "Service créé par test", description: "d", indicativePrice: "1.5", popular: false, active: true } });
  assert.equal(svc.status, 201); assert.equal((await call("POST", "/api/admin/services", { token: bob.token, json: { categoryId: cats[0].id, name: "Pirate" } })).status, 403); ok("création d'une prestation : admin oui, client non");
  assert.ok(JSON.stringify((await call("GET", "/api/services", {})).body).includes("Service créé par test")); ok("la prestation créée apparaît tout de suite dans le catalogue");
  assert.equal((await call("GET", `/api/invoices/${invs[0].id}/pdf`, { token: bob.token })).status, 404); ok("facture d'un autre client inaccessible");

  console.log(`\nTous les tests passent (${n}).`);
} catch (e) {
  console.error("\nÉCHEC :", e.message); process.exitCode = 1;
} finally {
  mock.close();
}

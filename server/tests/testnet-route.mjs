// Test d'intégration de la route A2U avec un FAUX client Pi (aucun réseau). Nécessite DATABASE_URL.
import express from "express";
process.env.JWT_SECRET ??= "x".repeat(40);
process.env.TESTNET_PAYOUT = "1"; process.env.PI_API_KEY = "k"; process.env.PI_WALLET_SEED = "S-fake";
const { testnetRouter } = await import("../dist/routes/testnet.js");
const { setA2UClient } = await import("../dist/a2u.js");
const { signToken } = await import("../dist/auth.js");
const { q, q1, pool } = await import("../dist/db.js");
let net = "Pi Testnet", calls = 0, failCreate = false;
setA2UClient({
  createPayment: async (p) => { calls++; if (failCreate) throw new Error("boom"); if (p.amount > 1) throw new Error("trop"); return "pay-" + calls; },
  getPayment: async () => ({ network: net }),
  submitPayment: async () => "tx-" + calls, completePayment: async () => ({}), cancelPayment: async () => ({}),
});
const app = express(); app.use(express.json()); app.use("/api", testnetRouter);
app.use((e, _r, res, _n) => res.status(e.status ?? 500).json({ error: e.message }));
const srv = app.listen(3333);
await q("DELETE FROM testnet_payouts"); await q("DELETE FROM company_settings WHERE key='testnet_closed'");
const mk = async (n) => { const u = await q1("INSERT INTO users (pi_uid,pi_username) VALUES ($1,$2) ON CONFLICT (pi_uid) DO UPDATE SET pi_username=$2 RETURNING id", ["uid-t" + n, "tester" + n]); return signToken({ id: u.id, role: "customer" }); };
const post = (t) => fetch("http://localhost:3333/api/testnet-payout", { method: "POST", headers: { Authorization: "Bearer " + t } }).then(async (r) => [r.status, await r.json()]);
const status = (t) => fetch("http://localhost:3333/api/testnet/status", { headers: { Authorization: "Bearer " + t } }).then((r) => r.json());
let ok = 0; const check = (n, c) => { if (!c) { console.error("ÉCHEC:", n); process.exitCode = 1; } else ok++; };
const toks = []; for (let i = 1; i <= 7; i++) toks.push(await mk(i));
let r = await post(toks[0]); check("1er envoi 200", r[0] === 200 && r[1].amount === "0.1");
r = await post(toks[0]); check("2e envoi même compte 409", r[0] === 409);
check("statut: reçu, bouton masqué", (await status(toks[0])).received && !(await status(toks[0])).payoutAvailable);
net = "Pi Network"; r = await post(toks[1]); check("réseau non Testnet → échec, pas de txid", r[0] === 502 && (await q1("SELECT status,txid FROM testnet_payouts WHERE customer_id=(SELECT id FROM users WHERE pi_uid='uid-t2')")).status === "failed");
net = "Pi Testnet"; r = await post(toks[1]); check("nouvel essai après failed OK", r[0] === 200);
for (const i of [2, 3, 4]) { r = await post(toks[i]); check("pionnier " + (i + 1), r[0] === 200); }
r = await post(toks[5]); check("6e pionnier 403", r[0] === 403 && r[1].error.includes("maximal"));
check("bouton masqué quand 5 servis", !(await status(toks[6])).payoutAvailable);
await q("DELETE FROM testnet_payouts WHERE customer_id=(SELECT id FROM users WHERE pi_uid='uid-t5')");
await q("INSERT INTO company_settings (key,value) VALUES ('testnet_closed','1') ON CONFLICT (key) DO UPDATE SET value='1'");
r = await post(toks[6]); check("clôturé → 404 Indisponible", r[0] === 404 && r[1].error === "Indisponible");
const s = await status(toks[6]); check("clôturé: tout masqué", s.closed && !s.payoutAvailable && !s.paymentTestVisible);
await q("DELETE FROM company_settings WHERE key='testnet_closed'"); await q("DELETE FROM testnet_payouts");
console.log(`${ok} vérifications OK`); srv.close(); await pool.end();

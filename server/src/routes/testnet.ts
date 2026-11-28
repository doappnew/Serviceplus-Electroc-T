import { Router } from "express";
import rateLimit from "express-rate-limit";
import { q, q1, withTx } from "../db.js";
import { config } from "../config.js";
import { HttpError, requireCustomer } from "../auth.js";
import { getA2UClient } from "../a2u.js";
import { decidePayout, uiState, MAX_PIONEERS } from "../testnet-rules.js";
import { payoutAmount, payoutContext, testsClosed } from "../testnet.js";
import { notify } from "../notify.js";

export const testnetRouter = Router();

/** État de l'interface : blocs, bouton, bannière. Tout disparaît selon les règles du cahier des charges. */
testnetRouter.get("/testnet/status", requireCustomer, async (req, res) => {
  const ctx = await payoutContext(req.auth!.id);
  res.json({ ...uiState(ctx), amount: payoutAmount(config.testnetPayoutAmount), maxPioneers: MAX_PIONEERS });
});

// 5 requêtes par heure et par compte (la clé est le compte, pas l'adresse IP).
const perAccount = rateLimit({
  windowMs: 60 * 60_000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `payout:${(req as any).auth?.id ?? "anonyme"}`,
  validate: { keyGeneratorIpFallback: false } as any,
  message: { error: "Trop de tentatives, réessayez plus tard." },
});

testnetRouter.post("/testnet-payout", requireCustomer, perAccount, async (req, res) => {
  const userId = req.auth!.id;
  const amount = payoutAmount(config.testnetPayoutAmount);

  // Étape 1 : décision + insertion 'pending' AVANT tout paiement (une seule ligne par compte, plafond protégé par verrou).
  await withTx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext('testnet-payout'))");
    const own = (await c.query("SELECT status FROM testnet_payouts WHERE customer_id=$1", [userId])).rows[0];
    const others = (await c.query("SELECT COUNT(*)::int AS n FROM testnet_payouts WHERE status<>'failed' AND customer_id<>$1", [userId])).rows[0].n;
    const d = decidePayout({
      enabled: config.testnetPayout,
      hasApiKey: !!config.piApiKey,
      hasWalletSeed: !!config.piWalletSeed,
      closed: await testsClosed(),
      ownStatus: own?.status ?? null,
      servedOthers: others,
    });
    if (!d.ok) throw new HttpError(d.status, d.message);
    await c.query(
      `INSERT INTO testnet_payouts (customer_id, amount, status) VALUES ($1,$2,'pending')
       ON CONFLICT (customer_id) DO UPDATE SET amount=$2, status='pending', payment_id=NULL, txid=NULL, created_at=now()`,
      [userId, amount],
    );
  });

  // Étape 2 : paiement A2U depuis le portefeuille de l'application (Testnet uniquement).
  let paymentId: string | null = null;
  let txid: string | null = null;
  try {
    const user = await q1("SELECT pi_uid FROM users WHERE id=$1", [userId]);
    const pi = await getA2UClient();
    paymentId = await pi.createPayment({
      amount: Number(amount),
      memo: "SERVICESPLUS ELECTRIC : envoi de test Testnet",
      metadata: { kind: "testnet_payout", customerId: userId },
      uid: user.pi_uid,
    });
    await q("UPDATE testnet_payouts SET payment_id=$2 WHERE customer_id=$1", [userId, paymentId]);

    const info = await pi.getPayment(paymentId);
    if (info.network !== "Pi Testnet") {
      await pi.cancelPayment(paymentId).catch(() => undefined);
      throw new Error("réseau non Testnet");
    }
    txid = await pi.submitPayment(paymentId);
    await q("UPDATE testnet_payouts SET txid=$2 WHERE customer_id=$1", [userId, txid]);
    await pi.completePayment(paymentId, txid);
    await q("UPDATE testnet_payouts SET status='completed' WHERE customer_id=$1", [userId]);
    await notify(userId, "Envoi de test reçu", `Vous avez reçu ${amount} Pi de test sur le réseau Pi Testnet.`);
    return res.json({ ok: true, amount, status: "completed" });
  } catch (e) {
    // Journal sans secret : ni clé, ni phrase secrète, ni message détaillé.
    console.error(`testnet-payout: échec (${(e as Error)?.name ?? "erreur"})`);
    if (txid) {
      // Transaction déjà soumise : on ne marque pas « failed » (un nouvel essai pourrait payer deux fois).
      return res.status(202).json({ ok: false, status: "pending", error: "Envoi en cours de vérification. Réessayez plus tard." });
    }
    await q("UPDATE testnet_payouts SET status='failed' WHERE customer_id=$1", [userId]);
    throw new HttpError(502, "L'envoi de test a échoué. Vous pourrez réessayer.");
  }
});

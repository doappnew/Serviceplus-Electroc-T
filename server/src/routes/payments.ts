import { Router } from "express";
import { z } from "zod";
import { q, q1, withTx } from "../db.js";
import { config } from "../config.js";
import { HttpError, requireCustomer } from "../auth.js";
import { toDb, toUnits } from "../money.js";
import { exceedsMaxPayment } from "../testnet-rules.js";
import {
  PiApiError,
  approvePiPayment,
  cancelPiPayment,
  completePiPayment,
  getPiPayment,
  type PiPayment,
} from "../pi.js";
import { notify } from "../notify.js";
import { requestFeeUnits } from "./customer.js";
import { fmtPi } from "../pdf.js";

export const paymentsRouter = Router();

const piAmountToUnits = (n: number) => toUnits(Number(n).toFixed(7));

async function paidUnits(quoteId: string): Promise<bigint> {
  const r = await q1("SELECT COALESCE(SUM(amount_pi),0)::text AS s FROM payments WHERE quote_id=$1 AND status='completed'", [quoteId]);
  return toUnits(r!.s);
}

async function log(paymentId: string, piId: string, event: string, raw: unknown, txid?: string | null) {
  await q("INSERT INTO pi_transactions (payment_id,pi_payment_id,txid,event,raw) VALUES ($1,$2,$3,$4,$5)", [
    paymentId,
    piId,
    txid ?? null,
    event,
    JSON.stringify(raw ?? null),
  ]);
}

/** Étape 2-3 : le SERVEUR décide du montant (en Pi) et prépare le paiement. */
paymentsRouter.post("/payments/prepare", requireCustomer, async (req, res) => {
  const b = z.object({ quoteId: z.string().uuid(), kind: z.enum(["deposit", "balance", "full"]) }).parse(req.body);
  const qt = await q1("SELECT * FROM quotes WHERE id=$1 AND user_id=$2", [b.quoteId, req.auth!.id]);
  if (!qt) throw new HttpError(404, "Devis introuvable");
  if (qt.status !== "accepted") throw new HttpError(409, "Le devis doit d'abord être accepté");

  const total = toUnits(qt.total_pi);
  const deposit = toUnits(qt.deposit_pi);
  const paid = await paidUnits(qt.id);
  let amount: bigint;
  if (b.kind === "deposit") {
    if (deposit === 0n) throw new HttpError(409, "Ce devis ne prévoit pas d'acompte");
    amount = deposit - paid;
  } else if (b.kind === "full") {
    if (paid !== 0n) throw new HttpError(409, "Un paiement a déjà été effectué : payez le solde");
    amount = total;
  } else {
    amount = total - paid;
  }
  if (amount <= 0n) throw new HttpError(409, "Rien à payer pour cette opération");
  if (exceedsMaxPayment(amount, config.piMaxPayment))
    throw new HttpError(409, `Montant maximal autorisé pendant la phase de test : ${config.piMaxPayment} Pi.`);

  // Verrou sur la ligne du devis : deux préparations simultanées identiques ne créent qu'une seule ligne.
  const id = await withTx(async (c) => {
    await c.query("SELECT id FROM quotes WHERE id=$1 FOR UPDATE", [qt.id]);
    const existing = (await c.query("SELECT id FROM payments WHERE quote_id=$1 AND status='approved'", [qt.id])).rows[0];
    if (existing) throw new HttpError(409, "Un paiement est déjà en cours pour ce devis");
    // Réutilise une préparation non démarrée identique (évite les doublons).
    const open = (await c.query(
      "SELECT id FROM payments WHERE quote_id=$1 AND kind=$2 AND status='pending' AND pi_payment_id IS NULL AND amount_pi=$3",
      [qt.id, b.kind, toDb(amount)],
    )).rows[0];
    if (open) return open.id as string;
    const p = (await c.query(
      "INSERT INTO payments (request_id,quote_id,user_id,kind,amount_pi) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [qt.request_id, qt.id, req.auth!.id, b.kind, toDb(amount)],
    )).rows[0];
    return p.id as string;
  });
  const amountStr = toDb(amount).replace(/0+$/, "").replace(/\.$/, "");
  res.json({ paymentId: id, amount: Number(amountStr), memo: `SERVICESPLUS ELECTRIC ${qt.number} (${b.kind})` });
});

/** Frais de demande de devis : le SERVEUR fixe le montant, payé avant l'envoi de la demande. */
paymentsRouter.post("/payments/prepare-request-fee", requireCustomer, async (req, res) => {
  const b = z.object({ requestId: z.string().uuid() }).parse(req.body);
  const amount = requestFeeUnits();
  if (amount <= 0n) throw new HttpError(409, "Aucun frais de demande n'est requis");
  if (exceedsMaxPayment(amount, config.piMaxPayment))
    throw new HttpError(409, `Montant maximal autorisé pendant la phase de test : ${config.piMaxPayment} Pi.`);
  const { id, reference } = await withTx(async (c) => {
    const r = (await c.query("SELECT id,reference,status FROM service_requests WHERE id=$1 AND user_id=$2 FOR UPDATE", [b.requestId, req.auth!.id])).rows[0];
    if (!r) throw new HttpError(404, "Demande introuvable");
    if (r.status !== "awaiting_payment") throw new HttpError(409, "Les frais de cette demande ne sont plus à payer");
    const busy = (await c.query("SELECT 1 FROM payments WHERE request_id=$1 AND kind='request_fee' AND status='approved'", [r.id])).rows[0];
    if (busy) throw new HttpError(409, "Un paiement est déjà en cours pour cette demande");
    const open = (await c.query(
      "SELECT id FROM payments WHERE request_id=$1 AND kind='request_fee' AND status='pending' AND pi_payment_id IS NULL AND amount_pi=$2",
      [r.id, toDb(amount)],
    )).rows[0];
    if (open) return { id: open.id as string, reference: r.reference as string };
    const p = (await c.query(
      "INSERT INTO payments (request_id,quote_id,user_id,kind,amount_pi) VALUES ($1,NULL,$2,'request_fee',$3) RETURNING id",
      [r.id, req.auth!.id, toDb(amount)],
    )).rows[0];
    return { id: p.id as string, reference: r.reference as string };
  });
  const amountStr = toDb(amount).replace(/0+$/, "").replace(/\.$/, "");
  res.json({ paymentId: id, amount: Number(amountStr), memo: `SERVICESPLUS ELECTRIC ${reference} (frais de devis)` });
});

/** Étape 4-5 : approbation serveur, après contrôle strict du paiement Pi. */
paymentsRouter.post("/payments/approve", requireCustomer, async (req, res) => {
  const b = z.object({ paymentId: z.string().uuid(), piPaymentId: z.string().min(5) }).parse(req.body);
  const row = await q1("SELECT * FROM payments WHERE id=$1 AND user_id=$2", [b.paymentId, req.auth!.id]);
  if (!row) throw new HttpError(404, "Paiement introuvable");
  if (row.status === "completed") return res.json({ ok: true, already: true });
  if (!["pending", "approved"].includes(row.status)) throw new HttpError(409, "Paiement non approuvable");

  const user = await q1("SELECT pi_uid FROM users WHERE id=$1", [req.auth!.id]);
  let pi: PiPayment;
  try {
    pi = await getPiPayment(b.piPaymentId);
  } catch (e) {
    if (e instanceof PiApiError) throw new HttpError(502, "Paiement Pi introuvable ou API indisponible");
    throw e;
  }
  const metaId = pi.metadata && (pi.metadata as any).paymentId;
  if (metaId !== row.id) throw new HttpError(400, "Paiement Pi non conforme à la commande");
  if (pi.user_uid !== user.pi_uid) throw new HttpError(403, "Ce paiement n'appartient pas à ce compte Pi");
  if (piAmountToUnits(pi.amount) !== toUnits(row.amount_pi)) throw new HttpError(400, "Montant Pi différent du montant attendu");
  if (pi.status.cancelled || pi.status.user_cancelled) throw new HttpError(409, "Paiement Pi annulé");
  if (row.pi_payment_id && row.pi_payment_id !== b.piPaymentId) throw new HttpError(409, "Un autre paiement Pi est déjà associé");

  if (!pi.status.developer_approved) await approvePiPayment(b.piPaymentId);
  await q("UPDATE payments SET status='approved', pi_payment_id=$2 WHERE id=$1 AND status IN ('pending','approved')", [row.id, b.piPaymentId]);
  await log(row.id, b.piPaymentId, "approved", { amount: pi.amount });
  res.json({ ok: true });
});

/** Étapes 6-9 : vérification serveur de la transaction, enregistrement, facture, statut, notification. */
export async function finalizePayment(paymentId: string, piPaymentId: string, txidFromClient?: string) {
  const row = await q1("SELECT * FROM payments WHERE id=$1", [paymentId]);
  if (!row) throw new HttpError(404, "Paiement introuvable");
  if (row.status === "completed") return { already: true }; // idempotent (doubles callbacks)
  if (row.pi_payment_id && row.pi_payment_id !== piPaymentId) throw new HttpError(409, "Identifiant Pi inattendu");

  const pi = await getPiPayment(piPaymentId);
  if ((pi.metadata as any)?.paymentId !== row.id) throw new HttpError(400, "Paiement Pi non conforme");
  if (piAmountToUnits(pi.amount) !== toUnits(row.amount_pi)) throw new HttpError(400, "Montant Pi différent");
  const txid = pi.transaction?.txid ?? txidFromClient;
  // Jamais confirmé sans vérification : approuvé + transaction vérifiée par Pi.
  if (!pi.status.developer_approved || !pi.transaction?.verified || !txid) {
    throw new HttpError(409, "Transaction Pi non encore vérifiée");
  }
  if (!pi.status.developer_completed) await completePiPayment(piPaymentId, txid);

  await withTx(async (c) => {
    const upd = await c.query(
      "UPDATE payments SET status='completed', txid=$2, pi_payment_id=$3, completed_at=now() WHERE id=$1 AND status<>'completed' RETURNING quote_id,request_id,user_id,kind",
      [row.id, txid, piPaymentId],
    );
    if (!upd.rowCount) return; // déjà finalisé par un appel concurrent
    await c.query("INSERT INTO pi_transactions (payment_id,pi_payment_id,txid,event,raw) VALUES ($1,$2,$3,'completed',$4)", [
      row.id,
      piPaymentId,
      txid,
      JSON.stringify({ amount: pi.amount, verified: true }),
    ]);
    if (upd.rows[0].kind === "request_fee") {
      const r = await c.query("UPDATE service_requests SET status='new', updated_at=now() WHERE id=$1 AND status='awaiting_payment' RETURNING reference", [row.request_id]);
      if (r.rowCount) {
        await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'new','Frais payés — demande reçue')", [row.request_id]);
        await notify(row.user_id, "Demande reçue", `Frais de ${fmtPi(row.amount_pi)} reçus : votre demande ${r.rows[0].reference} a bien été envoyée.`, c);
      }
      return;
    }
    const qt = (await c.query("SELECT * FROM quotes WHERE id=$1", [row.quote_id])).rows[0];
    const paid = toUnits((await c.query("SELECT COALESCE(SUM(amount_pi),0)::text AS s FROM payments WHERE quote_id=$1 AND status='completed'", [row.quote_id])).rows[0].s);
    const total = toUnits(qt.total_pi);
    const status = paid >= total ? "paid" : "partial";
    await c.query(
      `INSERT INTO invoices (number,quote_id,request_id,user_id,total_pi,paid_pi,balance_pi,status)
       VALUES ('FAC-'||to_char(now(),'YYYY')||'-'||lpad(nextval('invoice_seq')::text,5,'0'),$1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (quote_id) DO UPDATE SET paid_pi=$5, balance_pi=$6, status=$7`,
      [qt.id, qt.request_id, qt.user_id, qt.total_pi, toDb(paid), toDb(total - paid), status],
    );
    await notify(row.user_id, "Paiement Pi confirmé", `Votre paiement de ${fmtPi(row.amount_pi)} est confirmé.`, c);
  });
  return { ok: true };
}

paymentsRouter.post("/payments/complete", requireCustomer, async (req, res) => {
  const b = z.object({ paymentId: z.string().uuid(), piPaymentId: z.string().min(5), txid: z.string().min(5).optional() }).parse(req.body);
  const row = await q1("SELECT user_id FROM payments WHERE id=$1", [b.paymentId]);
  if (!row || row.user_id !== req.auth!.id) throw new HttpError(404, "Paiement introuvable");
  try {
    res.json(await finalizePayment(b.paymentId, b.piPaymentId, b.txid));
  } catch (e) {
    if (e instanceof PiApiError) throw new HttpError(502, "Vérification Pi impossible, réessayez");
    throw e;
  }
});

paymentsRouter.post("/payments/cancel", requireCustomer, async (req, res) => {
  const b = z.object({ paymentId: z.string().uuid() }).parse(req.body);
  const r = await q1("SELECT id,status,pi_payment_id FROM payments WHERE id=$1 AND user_id=$2", [b.paymentId, req.auth!.id]);
  if (!r) throw new HttpError(404, "Paiement introuvable");
  if (r.status === "completed") throw new HttpError(409, "Paiement déjà confirmé");
  await q("UPDATE payments SET status='cancelled' WHERE id=$1", [r.id]);
  if (r.pi_payment_id) await log(r.id, r.pi_payment_id, "cancelled", null);
  res.json({ ok: true });
});

/** Paiement interrompu détecté par le SDK à la connexion. */
paymentsRouter.post("/payments/incomplete", requireCustomer, async (req, res) => {
  const b = z.object({ piPaymentId: z.string().min(5) }).parse(req.body);
  let pi: PiPayment;
  try {
    pi = await getPiPayment(b.piPaymentId);
  } catch {
    return res.json({ handled: false });
  }
  const paymentId = (pi.metadata as any)?.paymentId;
  const row = paymentId ? await q1("SELECT * FROM payments WHERE id=$1 AND user_id=$2", [paymentId, req.auth!.id]) : null;
  if (!row) return res.json({ handled: false });
  if (pi.status.cancelled || pi.status.user_cancelled) {
    await q("UPDATE payments SET status='cancelled' WHERE id=$1 AND status<>'completed'", [row.id]);
    return res.json({ handled: true, status: "cancelled" });
  }
  if (pi.transaction?.txid && pi.status.developer_approved) {
    try {
      await finalizePayment(row.id, b.piPaymentId, pi.transaction.txid);
      return res.json({ handled: true, status: "completed" });
    } catch {
      return res.json({ handled: false });
    }
  }
  if (!pi.status.developer_approved) {
    await cancelPiPayment(b.piPaymentId).catch(() => undefined);
    await q("UPDATE payments SET status='cancelled' WHERE id=$1 AND status<>'completed'", [row.id]);
    return res.json({ handled: true, status: "cancelled" });
  }
  res.json({ handled: false });
});

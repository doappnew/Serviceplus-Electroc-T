import { Router } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { z } from "zod";
import { q, q1, withTx } from "../db.js";
import { HttpError, readFileToken, requireAny, requireCustomer, signFileToken } from "../auth.js";
import { config } from "../config.js";
import { newReference, notify } from "../notify.js";
import { streamInvoicePdf } from "../pdf.js";
import { toUnits } from "../money.js";

export const customerRouter = Router();

fs.mkdirSync(config.uploadDir, { recursive: true });
const ALLOWED = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);
const upload = multer({
  storage: multer.diskStorage({
    destination: config.uploadDir,
    filename: (_r, file, cb) => cb(null, crypto.randomUUID() + (ALLOWED.get(file.mimetype) ?? "")),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_r, file, cb) => cb(null, ALLOWED.has(file.mimetype)),
});

// ---------- Demandes d'intervention ----------
/** Frais de demande de devis, en unités de 1e-7 Pi (0 = désactivé). */
export function requestFeeUnits(): bigint {
  try { const u = toUnits(config.requestFeePi); return u > 0n ? u : 0n; } catch { return toUnits("0.5"); }
}
export const requestFeeString = () => (requestFeeUnits() > 0n ? config.requestFeePi.replace(",", ".") : null);

const requestSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  serviceId: z.string().uuid(),
  description: z.string().min(5).max(2000),
  city: z.string().min(1).max(80),
  district: z.string().min(1).max(80),
  address: z.string().min(3).max(200),
  desiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  desiredTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
});

customerRouter.post("/requests", requireCustomer, upload.array("photos", 5), async (req, res) => {
  const b = requestSchema.parse(req.body);
  if (!(await q1("SELECT 1 FROM services WHERE id=$1 AND active", [b.serviceId]))) throw new HttpError(400, "Service inconnu");
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const reference = newReference();
  const feeRequired = requestFeeUnits() > 0n;
  const id = await withTx(async (c) => {
    const r = await c.query(
      `INSERT INTO service_requests (reference,user_id,service_id,full_name,phone,description,city,district,address,desired_date,desired_time,status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [reference, req.auth!.id, b.serviceId, b.fullName, b.phone, b.description, b.city, b.district, b.address, b.desiredDate || null, b.desiredTime || null, feeRequired ? "awaiting_payment" : "new"],
    );
    const rid = r.rows[0].id as string;
    for (const f of files)
      await c.query("INSERT INTO request_images (request_id,file_name,mime_type) VALUES ($1,$2,$3)", [rid, f.filename, f.mimetype]);
    if (feeRequired) {
      await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'awaiting_payment','En attente du paiement des frais de demande de devis')", [rid]);
    } else {
      await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'new','Demande reçue')", [rid]);
      await notify(req.auth!.id, "Demande reçue", `Votre demande ${reference} a bien été reçue.`, c);
    }
    return rid;
  });
  res.status(201).json({ id, reference, feeRequired, feePi: feeRequired ? requestFeeString() : null });
});

customerRouter.get("/requests", requireCustomer, async (req, res) => {
  res.json(
    await q(
      `SELECT r.id, r.reference, r.status, r.created_at, r.description, s.name AS service_name,
              qt.total_pi, qt.status AS quote_status
         FROM service_requests r
         LEFT JOIN services s ON s.id=r.service_id
         LEFT JOIN quotes qt ON qt.request_id=r.id AND qt.status<>'draft'
        WHERE r.user_id=$1 ORDER BY r.created_at DESC`,
      [req.auth!.id],
    ),
  );
});

customerRouter.get("/requests/:id", requireCustomer, async (req, res) => {
  const r = await q1(
    `SELECT r.*, s.name AS service_name, t.full_name AS technician_name, t.phone AS technician_phone
       FROM service_requests r LEFT JOIN services s ON s.id=r.service_id LEFT JOIN technicians t ON t.id=r.technician_id
      WHERE r.id=$1 AND r.user_id=$2`,
    [req.params.id, req.auth!.id],
  );
  if (!r) throw new HttpError(404, "Demande introuvable");
  const quote = await q1("SELECT * FROM quotes WHERE request_id=$1 AND status<>'draft'", [r.id]);
  const items = quote ? await q("SELECT * FROM quote_items WHERE quote_id=$1", [quote.id]) : [];
  const payments = await q("SELECT * FROM payments WHERE request_id=$1 AND (quote_id=$2 OR kind='request_fee') ORDER BY created_at", [r.id, quote?.id ?? null]);
  const paid = quote
    ? (await q1("SELECT COALESCE(SUM(amount_pi),0)::text AS s FROM payments WHERE quote_id=$1 AND status='completed'", [quote.id]))!.s
    : "0";
  const history = await q("SELECT status,note,created_at FROM intervention_history WHERE request_id=$1 ORDER BY created_at", [r.id]);
  const images = await q("SELECT id FROM request_images WHERE request_id=$1", [r.id]);
  res.json({ request: r, quote, items, payments, paid_pi: paid, history, images, feePi: requestFeeString() });
});

customerRouter.post("/requests/:id/cancel", requireCustomer, async (req, res) => {
  const r = await q1("SELECT id,status FROM service_requests WHERE id=$1 AND user_id=$2", [req.params.id, req.auth!.id]);
  if (!r) throw new HttpError(404, "Demande introuvable");
  if (!["awaiting_payment", "new", "study", "quote_sent"].includes(r.status)) throw new HttpError(409, "Annulation impossible à ce stade");
  await withTx(async (c) => {
    await c.query("UPDATE service_requests SET status='cancelled', updated_at=now() WHERE id=$1", [r.id]);
    await c.query("UPDATE quotes SET status='refused' WHERE request_id=$1 AND status IN ('draft','sent')", [r.id]);
    await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'cancelled','Annulée par le client')", [r.id]);
  });
  res.json({ ok: true });
});

// Photos : accessibles uniquement au propriétaire ou à l'administrateur.
customerRouter.get("/images/:id", requireAny, async (req, res) => {
  const img = await q1(
    `SELECT i.file_name, i.mime_type, r.user_id FROM request_images i JOIN service_requests r ON r.id=i.request_id WHERE i.id=$1`,
    [req.params.id],
  );
  if (!img || (req.auth!.role === "customer" && img.user_id !== req.auth!.id)) throw new HttpError(404, "Image introuvable");
  res.type(img.mime_type).sendFile(path.resolve(config.uploadDir, path.basename(img.file_name)));
});

// ---------- Devis : acceptation / refus ----------
async function ownSentQuote(id: string, userId: string) {
  const qt = await q1("SELECT * FROM quotes WHERE id=$1 AND user_id=$2", [id, userId]);
  if (!qt) throw new HttpError(404, "Devis introuvable");
  if (qt.status !== "sent") throw new HttpError(409, "Ce devis n'est plus en attente de réponse");
  if (new Date(qt.valid_until) < new Date(new Date().toDateString())) {
    await q("UPDATE quotes SET status='expired' WHERE id=$1", [qt.id]);
    throw new HttpError(409, "Ce devis a expiré");
  }
  return qt;
}

customerRouter.post("/quotes/:id/accept", requireCustomer, async (req, res) => {
  const qt = await ownSentQuote(String(req.params.id), req.auth!.id);
  await withTx(async (c) => {
    await c.query("UPDATE quotes SET status='accepted' WHERE id=$1", [qt.id]);
    await c.query("UPDATE service_requests SET status='quote_accepted', updated_at=now() WHERE id=$1", [qt.request_id]);
    await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'quote_accepted','Devis accepté par le client')", [qt.request_id]);
    await notify(req.auth!.id, "Devis accepté", `Votre devis ${qt.number} est accepté. Vous pouvez payer en Pi.`, c);
  });
  res.json({ ok: true });
});

customerRouter.post("/quotes/:id/refuse", requireCustomer, async (req, res) => {
  const qt = await ownSentQuote(String(req.params.id), req.auth!.id);
  await withTx(async (c) => {
    await c.query("UPDATE quotes SET status='refused' WHERE id=$1", [qt.id]);
    await c.query("UPDATE service_requests SET status='study', updated_at=now() WHERE id=$1", [qt.request_id]);
    await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'study','Devis refusé par le client')", [qt.request_id]);
  });
  res.json({ ok: true });
});

// ---------- Paiements, factures, notifications, avis ----------
customerRouter.get("/payments", requireCustomer, async (req, res) => {
  res.json(
    await q(
      `SELECT p.id, p.kind, p.amount_pi, p.status, p.txid, p.created_at, p.completed_at, r.reference, i.id AS invoice_id
         FROM payments p JOIN service_requests r ON r.id=p.request_id LEFT JOIN invoices i ON i.quote_id=p.quote_id
        WHERE p.user_id=$1 ORDER BY p.created_at DESC`,
      [req.auth!.id],
    ),
  );
});

customerRouter.get("/invoices", requireCustomer, async (req, res) => {
  res.json(
    await q(
      `SELECT i.id,i.number,i.total_pi,i.paid_pi,i.balance_pi,i.status,i.issued_at,r.reference
         FROM invoices i JOIN service_requests r ON r.id=i.request_id WHERE i.user_id=$1 ORDER BY i.issued_at DESC`,
      [req.auth!.id],
    ),
  );
});

for (const [route, mode] of [["pdf", "invoice"], ["receipt", "receipt"]] as const) {
  // Authentification : jeton Bearer OU lien signé court (?t=…) pour que le navigateur télécharge directement.
  customerRouter.get(
    `/invoices/:id/${route}`,
    async (req, res, next) => {
      const t = typeof req.query.t === "string" ? req.query.t : null;
      if (!t) return requireAny(req, res, next);
      const a = readFileToken(t, String(req.params.id), mode);
      if (!a) throw new HttpError(401, "Lien expiré : relancez le téléchargement");
      req.auth = a;
      next();
    },
    async (req, res) => {
      const inv = await q1("SELECT user_id FROM invoices WHERE id=$1", [req.params.id]);
      if (!inv || (req.auth!.role === "customer" && inv.user_id !== req.auth!.id)) throw new HttpError(404, "Facture introuvable");
      await streamInvoicePdf(res, String(req.params.id), mode);
    },
  );
}

/** Crée un lien de téléchargement temporaire (le propriétaire ou un administrateur uniquement). */
customerRouter.post("/invoices/:id/link", requireAny, async (req, res) => {
  const kind = z.object({ kind: z.enum(["pdf", "receipt"]) }).parse(req.body).kind;
  const inv = await q1("SELECT user_id FROM invoices WHERE id=$1", [req.params.id]);
  if (!inv || (req.auth!.role === "customer" && inv.user_id !== req.auth!.id)) throw new HttpError(404, "Facture introuvable");
  const t = signFileToken(String(req.params.id), kind === "pdf" ? "invoice" : "receipt", req.auth!.id, req.auth!.role);
  res.json({ url: `/api/invoices/${req.params.id}/${kind}?t=${encodeURIComponent(t)}` });
});

customerRouter.get("/notifications", requireCustomer, async (req, res) => {
  res.json(await q("SELECT id,title,body,read,created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [req.auth!.id]));
});
customerRouter.post("/notifications/read", requireCustomer, async (req, res) => {
  await q("UPDATE notifications SET read=true WHERE user_id=$1", [req.auth!.id]);
  res.json({ ok: true });
});

customerRouter.get("/my-reviews", requireCustomer, async (req, res) => {
  res.json(await q("SELECT request_id,rating,comment,created_at FROM reviews WHERE user_id=$1", [req.auth!.id]));
});
customerRouter.post("/requests/:id/review", requireCustomer, async (req, res) => {
  const b = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(1000).optional() }).parse(req.body);
  const r = await q1("SELECT status FROM service_requests WHERE id=$1 AND user_id=$2", [req.params.id, req.auth!.id]);
  if (!r || r.status !== "done") throw new HttpError(409, "Avis possible uniquement une fois les travaux terminés");
  await q(
    `INSERT INTO reviews (request_id,user_id,rating,comment) VALUES ($1,$2,$3,$4)
     ON CONFLICT (request_id) DO UPDATE SET rating=$3, comment=$4`,
    [req.params.id, req.auth!.id, b.rating, b.comment ?? null],
  );
  res.json({ ok: true });
});

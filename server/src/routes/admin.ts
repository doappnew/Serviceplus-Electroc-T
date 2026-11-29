import { Router } from "express";
import { z } from "zod";
import { q, q1, withTx } from "../db.js";
import { HttpError, requireAdmin } from "../auth.js";
import { MoneyError, computeQuote, toDb, toUnits } from "../money.js";
import { STATUS_LABELS, notify } from "../notify.js";
import { CLOSED_KEY, servedCount, testsClosed } from "../testnet.js";
import { MAX_PIONEERS } from "../testnet-rules.js";

export const adminRouter = Router();
adminRouter.use("/admin", requireAdmin);

// ---------- Tableau de bord (tout en Pi) ----------
adminRouter.get("/admin/dashboard", async (_req, res) => {
  const d = await q1(`
    SELECT
      (SELECT COUNT(*) FROM users)::int AS clients,
      (SELECT COUNT(*) FROM service_requests WHERE status='new')::int AS new_requests,
      (SELECT COUNT(*) FROM quotes WHERE status='sent')::int AS pending_quotes,
      (SELECT COUNT(*) FROM service_requests WHERE status='scheduled')::int AS scheduled,
      (SELECT COUNT(*) FROM service_requests WHERE status='done')::int AS done,
      (SELECT COALESCE(SUM(amount_pi),0)::text FROM payments WHERE status='completed') AS revenue_pi,
      (SELECT COALESCE(SUM(amount_pi),0)::text FROM payments WHERE status='completed') AS payments_received_pi,
      (SELECT COALESCE(SUM(amount_pi),0)::text FROM payments WHERE status='completed' AND kind='deposit') AS deposits_pi,
      (SELECT COALESCE(SUM(qt.total_pi - COALESCE(p.paid,0)),0)::text
         FROM quotes qt LEFT JOIN (SELECT quote_id, SUM(amount_pi) paid FROM payments WHERE status='completed' GROUP BY quote_id) p
           ON p.quote_id=qt.id WHERE qt.status='accepted') AS pending_balances_pi`);
  res.json(d);
});

// ---------- Tests Testnet ----------
adminRouter.get("/admin/testnet", async (_req, res) => {
  const list = await q(
    `SELECT u.pi_username, t.status, t.amount::text AS amount, t.created_at
       FROM testnet_payouts t JOIN users u ON u.id=t.customer_id ORDER BY t.created_at`,
  );
  const ok = await q1("SELECT COUNT(*)::int AS n FROM payments WHERE status='completed'");
  res.json({ served: await servedCount(), max: MAX_PIONEERS, closed: await testsClosed(), successfulPayments: ok!.n, payouts: list });
});
adminRouter.post("/admin/testnet/close", async (_req, res) => {
  await q("INSERT INTO company_settings (key,value) VALUES ($1,'1') ON CONFLICT (key) DO UPDATE SET value='1'", [CLOSED_KEY]);
  res.json({ ok: true });
});

// ---------- Clients ----------
adminRouter.get("/admin/customers", async (_req, res) => {
  res.json(
    await q(
      `SELECT u.id,u.pi_username,u.created_at,p.full_name,p.phone,p.city,
              (SELECT COUNT(*) FROM service_requests r WHERE r.user_id=u.id)::int AS requests
         FROM users u LEFT JOIN customer_profiles p ON p.user_id=u.id ORDER BY u.created_at DESC`,
    ),
  );
});
adminRouter.get("/admin/customers/:id", async (req, res) => {
  const c = await q1("SELECT u.*,p.full_name,p.phone,p.city,p.district,p.address FROM users u LEFT JOIN customer_profiles p ON p.user_id=u.id WHERE u.id=$1", [req.params.id]);
  if (!c) throw new HttpError(404, "Client introuvable");
  const requests = await q("SELECT id,reference,status,created_at FROM service_requests WHERE user_id=$1 ORDER BY created_at DESC", [c.id]);
  res.json({ customer: c, requests });
});

// ---------- Demandes / interventions ----------
adminRouter.get("/admin/requests", async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : null;
  res.json(
    await q(
      `SELECT r.id,r.reference,r.status,r.created_at,r.full_name,r.phone,r.city,s.name AS service_name,
              t.full_name AS technician_name, qt.total_pi, qt.status AS quote_status
         FROM service_requests r LEFT JOIN services s ON s.id=r.service_id
         LEFT JOIN technicians t ON t.id=r.technician_id LEFT JOIN quotes qt ON qt.request_id=r.id
        WHERE r.status<>'awaiting_payment' AND ($1::text IS NULL OR r.status=$1) ORDER BY r.created_at DESC`,
      [status],
    ),
  );
});

adminRouter.get("/admin/requests/:id", async (req, res) => {
  const r = await q1(
    `SELECT r.*, s.name AS service_name, u.pi_username FROM service_requests r
       LEFT JOIN services s ON s.id=r.service_id JOIN users u ON u.id=r.user_id WHERE r.id=$1`,
    [req.params.id],
  );
  if (!r) throw new HttpError(404, "Demande introuvable");
  const quote = await q1("SELECT * FROM quotes WHERE request_id=$1", [r.id]);
  const items = quote ? await q("SELECT * FROM quote_items WHERE quote_id=$1", [quote.id]) : [];
  const payments = await q("SELECT id,kind,amount_pi,status,txid,created_at FROM payments WHERE request_id=$1 ORDER BY created_at", [r.id]);
  const history = await q("SELECT status,note,created_at FROM intervention_history WHERE request_id=$1 ORDER BY created_at", [r.id]);
  const images = await q("SELECT id FROM request_images WHERE request_id=$1", [r.id]);
  const intervention = await q1("SELECT * FROM interventions WHERE request_id=$1", [r.id]);
  res.json({ request: r, quote, items, payments, history, images, intervention });
});

const STATUSES = Object.keys(STATUS_LABELS) as [string, ...string[]];
adminRouter.put("/admin/requests/:id/status", async (req, res) => {
  const b = z.object({ status: z.enum(STATUSES), note: z.string().max(500).optional() }).parse(req.body);
  if (b.status === "quote_sent" || b.status === "quote_accepted")
    throw new HttpError(400, "Ce statut est géré via l'envoi / l'acceptation du devis");
  const r = await q1("SELECT * FROM service_requests WHERE id=$1", [req.params.id]);
  if (!r) throw new HttpError(404, "Demande introuvable");
  if (["scheduled", "in_progress", "done"].includes(b.status) && r.status !== "scheduled" && !["quote_accepted", "scheduled", "in_progress"].includes(r.status))
    throw new HttpError(409, "Le devis doit d'abord être accepté par le client");
  await withTx(async (c) => {
    await c.query("UPDATE service_requests SET status=$2, updated_at=now() WHERE id=$1", [r.id, b.status]);
    await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,$2,$3)", [r.id, b.status, b.note ?? null]);
    if (b.status === "in_progress") await c.query("UPDATE interventions SET started_at=COALESCE(started_at,now()) WHERE request_id=$1", [r.id]);
    if (b.status === "done") await c.query("UPDATE interventions SET finished_at=now() WHERE request_id=$1", [r.id]);
    const msgs: Record<string, string> = {
      scheduled: "Votre intervention est programmée.",
      in_progress: "Vos travaux ont commencé.",
      done: "Vos travaux sont terminés.",
    };
    if (msgs[b.status]) await notify(r.user_id, STATUS_LABELS[b.status], `${r.reference} : ${msgs[b.status]}`, c);
  });
  res.json({ ok: true });
});

adminRouter.put("/admin/requests/:id/assign", async (req, res) => {
  const b = z.object({ technicianId: z.string().uuid(), scheduledAt: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)) }).parse(req.body);
  const r = await q1("SELECT * FROM service_requests WHERE id=$1", [req.params.id]);
  if (!r) throw new HttpError(404, "Demande introuvable");
  if (!["quote_accepted", "scheduled"].includes(r.status)) throw new HttpError(409, "Le devis doit être accepté avant de programmer");
  if (!(await q1("SELECT 1 FROM technicians WHERE id=$1", [b.technicianId]))) throw new HttpError(404, "Technicien introuvable");
  await withTx(async (c) => {
    await c.query("UPDATE service_requests SET technician_id=$2, status='scheduled', updated_at=now() WHERE id=$1", [r.id, b.technicianId]);
    await c.query(
      `INSERT INTO interventions (request_id,technician_id,scheduled_at) VALUES ($1,$2,$3)
       ON CONFLICT (request_id) DO UPDATE SET technician_id=$2, scheduled_at=$3`,
      [r.id, b.technicianId, b.scheduledAt],
    );
    await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'scheduled',$2)", [r.id, `Programmée le ${b.scheduledAt}`]);
    await notify(r.user_id, "Intervention programmée", `${r.reference} : intervention programmée le ${new Date(b.scheduledAt).toLocaleString("fr-FR")}.`, c);
  });
  res.json({ ok: true });
});

// ---------- Devis (en Pi) ----------
const quoteSchema = z.object({
  requestId: z.string().uuid(),
  description: z.string().min(3).max(3000),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(z.object({ label: z.string().min(1).max(200), quantity: z.number().int().positive(), unit: z.string().trim().max(20).default("unité"), unitPrice: z.string() })).max(100),
  labor: z.string(),
  extraFees: z.string().default("0"),
  deposit: z.string().default("0"),
});

adminRouter.post("/admin/quotes", async (req, res) => {
  const b = quoteSchema.parse(req.body);
  let calc;
  try {
    calc = computeQuote({ items: b.items, labor: b.labor, extraFees: b.extraFees, deposit: b.deposit });
  } catch (e) {
    if (e instanceof MoneyError) throw new HttpError(400, e.message);
    throw e;
  }
  const r = await q1("SELECT id,user_id,status FROM service_requests WHERE id=$1", [b.requestId]);
  if (!r) throw new HttpError(404, "Demande introuvable");
  const existing = await q1("SELECT id,status FROM quotes WHERE request_id=$1", [b.requestId]);
  if (existing?.status === "accepted") throw new HttpError(409, "Devis déjà accepté : non modifiable");
  if (r.status === "cancelled") throw new HttpError(409, "Demande annulée");
  if (r.status === "awaiting_payment") throw new HttpError(409, "Les frais de demande de devis ne sont pas encore payés");

  const id = await withTx(async (c) => {
    let qid: string;
    if (existing) {
      qid = existing.id;
      await c.query("DELETE FROM quote_items WHERE quote_id=$1", [qid]);
      await c.query(
        `UPDATE quotes SET description=$2, valid_until=$3, materials_pi=$4, labor_pi=$5, extra_fees_pi=$6,
                total_pi=$7, deposit_pi=$8, balance_pi=$9, status='draft', issued_at=CURRENT_DATE WHERE id=$1`,
        [qid, b.description, b.validUntil, calc.materials, calc.labor, calc.extraFees, calc.total, calc.deposit, calc.balance],
      );
    } else {
      const ins = await c.query(
        `INSERT INTO quotes (number,request_id,user_id,valid_until,description,materials_pi,labor_pi,extra_fees_pi,total_pi,deposit_pi,balance_pi)
         VALUES ('DEV-'||to_char(now(),'YYYY')||'-'||lpad(nextval('quote_seq')::text,5,'0'),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [b.requestId, r.user_id, b.validUntil, b.description, calc.materials, calc.labor, calc.extraFees, calc.total, calc.deposit, calc.balance],
      );
      qid = ins.rows[0].id;
    }
    for (const it of calc.items)
      await c.query("INSERT INTO quote_items (quote_id,label,quantity,unit,unit_price_pi,total_pi) VALUES ($1,$2,$3,$4,$5,$6)", [qid, it.label, it.quantity, it.unit, it.unitPrice, it.total]);
    return qid;
  });
  res.status(existing ? 200 : 201).json({ id, ...calc });
});

adminRouter.post("/admin/quotes/:id/send", async (req, res) => {
  const qt = await q1("SELECT * FROM quotes WHERE id=$1", [req.params.id]);
  if (!qt) throw new HttpError(404, "Devis introuvable");
  if (qt.status !== "draft") throw new HttpError(409, "Seul un brouillon peut être envoyé");
  await withTx(async (c) => {
    await c.query("UPDATE quotes SET status='sent' WHERE id=$1", [qt.id]);
    await c.query("UPDATE service_requests SET status='quote_sent', updated_at=now() WHERE id=$1", [qt.request_id]);
    await c.query("INSERT INTO intervention_history (request_id,status,note) VALUES ($1,'quote_sent',$2)", [qt.request_id, `Devis ${qt.number} envoyé`]);
    await notify(qt.user_id, "Votre devis est disponible", `Le devis ${qt.number} est disponible : ${toDb(toUnits(qt.total_pi)).replace(/0+$/, "").replace(/\.$/, "")} Pi.`, c);
  });
  res.json({ ok: true });
});

// ---------- Techniciens ----------
const techSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  specialties: z.array(z.string().max(60)).max(20).default([]),
  available: z.boolean().default(true),
});
adminRouter.get("/admin/technicians", async (_req, res) => {
  res.json(
    await q(
      `SELECT t.*, (SELECT COUNT(*) FROM service_requests r WHERE r.technician_id=t.id AND r.status='done')::int AS jobs_done
         FROM technicians t ORDER BY t.full_name`,
    ),
  );
});
adminRouter.get("/admin/technicians/:id/history", async (req, res) => {
  res.json(await q("SELECT id,reference,status,created_at FROM service_requests WHERE technician_id=$1 ORDER BY created_at DESC", [req.params.id]));
});
adminRouter.post("/admin/technicians", async (req, res) => {
  const b = techSchema.parse(req.body);
  res.status(201).json(await q1("INSERT INTO technicians (full_name,phone,specialties,available) VALUES ($1,$2,$3,$4) RETURNING *", [b.fullName, b.phone, b.specialties, b.available]));
});
adminRouter.put("/admin/technicians/:id", async (req, res) => {
  const b = techSchema.parse(req.body);
  const t = await q1("UPDATE technicians SET full_name=$2,phone=$3,specialties=$4,available=$5 WHERE id=$1 RETURNING *", [req.params.id, b.fullName, b.phone, b.specialties, b.available]);
  if (!t) throw new HttpError(404, "Technicien introuvable");
  res.json(t);
});

// ---------- Prestations ----------
const serviceSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(2).max(150),
  description: z.string().max(2000).default(""),
  imageUrl: z.string().max(500).refine((v) => /^https:\/\//.test(v) || /^\/img\/[\w.-]+$/.test(v), "URL https ou chemin /img/…").nullable().optional(),
  indicativePrice: z.string().nullable().optional(),
  popular: z.boolean().default(false),
  active: z.boolean().default(true),
});
function priceOrNull(v: string | null | undefined) {
  if (v === null || v === undefined || v === "") return null;
  try {
    return toDb(toUnits(v));
  } catch {
    throw new HttpError(400, "Prix indicatif invalide (en Pi)");
  }
}
adminRouter.get("/admin/services", async (_req, res) => {
  res.json(await q("SELECT s.*, c.name AS category_name FROM services s JOIN service_categories c ON c.id=s.category_id ORDER BY c.sort_order, s.name"));
});
adminRouter.post("/admin/services", async (req, res) => {
  const b = serviceSchema.parse(req.body);
  res.status(201).json(
    await q1(
      "INSERT INTO services (category_id,name,description,image_url,indicative_price_pi,popular,active) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *",
      [b.categoryId, b.name, b.description, b.imageUrl ?? null, priceOrNull(b.indicativePrice), b.popular, b.active],
    ),
  );
});
adminRouter.put("/admin/services/:id", async (req, res) => {
  const b = serviceSchema.parse(req.body);
  const s = await q1(
    "UPDATE services SET category_id=$2,name=$3,description=$4,image_url=$5,indicative_price_pi=$6,popular=$7,active=$8 WHERE id=$1 RETURNING *",
    [req.params.id, b.categoryId, b.name, b.description, b.imageUrl ?? null, priceOrNull(b.indicativePrice), b.popular, b.active],
  );
  if (!s) throw new HttpError(404, "Prestation introuvable");
  res.json(s);
});
adminRouter.delete("/admin/services/:id", async (req, res) => {
  const used = await q1("SELECT 1 FROM service_requests WHERE service_id=$1 LIMIT 1", [req.params.id]);
  if (used) {
    await q("UPDATE services SET active=false WHERE id=$1", [req.params.id]); // conserve l'historique
    return res.json({ ok: true, archived: true });
  }
  await q("DELETE FROM services WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

// ---------- Finance (Pi uniquement) ----------
adminRouter.get("/admin/finance", async (_req, res) => {
  const totals = await q1(`
    SELECT
      COALESCE(SUM(amount_pi) FILTER (WHERE status='completed'),0)::text AS confirmed_pi,
      COALESCE(SUM(amount_pi) FILTER (WHERE status='completed' AND kind='deposit'),0)::text AS deposits_pi,
      COUNT(*) FILTER (WHERE status IN ('pending','approved'))::int AS pending_count,
      COUNT(*) FILTER (WHERE status IN ('failed','cancelled'))::int AS failed_count
    FROM payments`);
  const balances = await q1(`
    SELECT COALESCE(SUM(qt.total_pi - COALESCE(p.paid,0)),0)::text AS due_pi
      FROM quotes qt LEFT JOIN (SELECT quote_id, SUM(amount_pi) paid FROM payments WHERE status='completed' GROUP BY quote_id) p ON p.quote_id=qt.id
     WHERE qt.status='accepted'`);
  const history = await q(
    `SELECT p.id,p.kind,p.amount_pi,p.status,p.txid,p.pi_payment_id,p.created_at,p.completed_at,r.reference,u.pi_username
       FROM payments p JOIN service_requests r ON r.id=p.request_id JOIN users u ON u.id=p.user_id
      ORDER BY p.created_at DESC LIMIT 200`,
  );
  res.json({ ...totals, balances_due_pi: balances!.due_pi, history });
});

adminRouter.get("/admin/invoices", async (_req, res) => {
  res.json(await q("SELECT i.id,i.number,i.total_pi,i.paid_pi,i.balance_pi,i.status,i.issued_at,r.reference FROM invoices i JOIN service_requests r ON r.id=i.request_id ORDER BY i.issued_at DESC"));
});

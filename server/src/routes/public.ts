import { Router } from "express";
import { q } from "../db.js";

export const publicRouter = Router();

publicRouter.get("/categories", async (_req, res) => {
  res.json(await q("SELECT id,name,slug FROM service_categories ORDER BY sort_order"));
});

publicRouter.get("/services", async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : null;
  res.json(
    await q(
      `SELECT s.id, s.name, s.description, s.image_url, s.indicative_price_pi, s.popular,
              c.id AS category_id, c.name AS category_name, c.slug AS category_slug
         FROM services s JOIN service_categories c ON c.id=s.category_id
        WHERE s.active AND ($1::text IS NULL OR c.slug=$1)
        ORDER BY c.sort_order, s.name`,
      [category],
    ),
  );
});

publicRouter.get("/promotions", async (_req, res) => {
  res.json(
    await q(
      `SELECT id,title,description FROM promotions
        WHERE active AND (starts_at IS NULL OR starts_at<=CURRENT_DATE) AND (ends_at IS NULL OR ends_at>=CURRENT_DATE)`,
    ),
  );
});

publicRouter.get("/reviews", async (_req, res) => {
  res.json(
    await q(
      `SELECT rv.rating, rv.comment, u.pi_username, rv.created_at
         FROM reviews rv JOIN users u ON u.id=rv.user_id
        WHERE rv.comment IS NOT NULL ORDER BY rv.created_at DESC LIMIT 10`,
    ),
  );
});

publicRouter.get("/company", async (_req, res) => {
  const rows = await q<{ key: string; value: string }>("SELECT key,value FROM company_settings");
  res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
});

import type { PoolClient } from "pg";
import { q } from "./db.js";

export const STATUS_LABELS: Record<string, string> = {
  awaiting_payment: "En attente de paiement",
  new: "Nouvelle demande",
  study: "En étude",
  quote_sent: "Devis envoyé",
  quote_accepted: "Devis accepté",
  scheduled: "Intervention programmée",
  in_progress: "Travaux en cours",
  done: "Travaux terminés",
  cancelled: "Annulée",
};

export async function notify(userId: string, title: string, body: string, client?: PoolClient) {
  const sql = "INSERT INTO notifications (user_id,title,body) VALUES ($1,$2,$3)";
  if (client) await client.query(sql, [userId, title, body]);
  else await q(sql, [userId, title, body]);
}

export function newReference(): string {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rnd = Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
  return `SPE-${d}-${rnd}`;
}

// Affichage et prévisualisation des montants : TOUJOURS en Pi, calcul exact en BigInt.
// (Le serveur recalcule et fait foi ; ceci n'est qu'un aperçu.)
const UNIT = 10_000_000n;

export function parseUnits(v: string): bigint | null {
  const s = v.trim().replace(",", ".");
  if (s === "") return 0n;
  if (!/^\d+(\.\d{1,7})?$/.test(s)) return null;
  const [w, f = ""] = s.split(".");
  return BigInt(w) * UNIT + BigInt(f.padEnd(7, "0"));
}

export function unitsToPi(u: bigint): string {
  const w = u / UNIT;
  const f = (u % UNIT).toString().padStart(7, "0").replace(/0+$/, "");
  return `${w}${f ? "." + f : ""}`;
}

/** "25.0000000" -> "25 Pi" ; null -> "—". Aucune autre devise n'est jamais affichée. */
export function pi(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const s = typeof v === "number" ? v.toFixed(7) : v;
  const [w, f = ""] = s.split(".");
  const frac = f.replace(/0+$/, "");
  return `${w}${frac ? "." + frac : ""} Pi`;
}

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

export const PAY_LABELS: Record<string, string> = {
  pending: "En attente", approved: "En cours", completed: "Confirmé", failed: "Échoué", cancelled: "Annulé",
};
export const KIND_LABELS: Record<string, string> = { deposit: "Acompte", balance: "Solde", full: "Totalité", request_fee: "Frais de demande de devis" };

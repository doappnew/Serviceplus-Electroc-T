// Règles pures (sans base de données ni réseau) du test de réception Testnet : faciles à tester.
import { toUnits } from "./money.js";

export const MAX_PIONEERS = 5;
export const MAX_PAYOUT_UNITS = toUnits("1"); // jamais plus de 1 Pi par envoi de test

/** Montant d'envoi fixé par le serveur : valeur configurée, 0,1 par défaut, jamais plus de 1 Pi. */
export function payoutAmount(raw: string | undefined): string {
  const v = (raw ?? "").trim() || "0.1";
  let units: bigint;
  try {
    units = toUnits(v);
  } catch {
    return "0.1";
  }
  if (units <= 0n) return "0.1";
  return units > MAX_PAYOUT_UNITS ? "1" : v;
}

export interface PayoutContext {
  enabled: boolean; // TESTNET_PAYOUT == "1"
  hasApiKey: boolean;
  hasWalletSeed: boolean;
  closed: boolean; // test clôturé par l'administrateur
  ownStatus: "pending" | "completed" | "failed" | null; // ligne existante de ce compte
  servedOthers: number; // autres comptes avec statut ≠ failed
}

export type PayoutDecision = { ok: true } | { ok: false; status: 404 | 403 | 409; message: string };

export function decidePayout(c: PayoutContext): PayoutDecision {
  if (!c.enabled || !c.hasApiKey || !c.hasWalletSeed || c.closed) return { ok: false, status: 404, message: "Indisponible" };
  if (c.ownStatus && c.ownStatus !== "failed") return { ok: false, status: 409, message: "Vous avez déjà reçu votre envoi de test." };
  if (c.servedOthers >= MAX_PIONEERS) return { ok: false, status: 403, message: "Le nombre maximal de pionniers du test est atteint." };
  return { ok: true };
}

/** Ce que l'interface doit afficher (blocs, bouton, bannière, notification). */
export function uiState(c: PayoutContext & { servedTotal: number }) {
  const received = c.ownStatus === "completed";
  const payoutAvailable =
    c.enabled && c.hasApiKey && c.hasWalletSeed && !c.closed && !received && c.ownStatus !== "pending" && c.servedTotal < MAX_PIONEERS;
  return {
    closed: c.closed,
    received,
    payoutAvailable, // bloc « Test de réception », bouton et bannière d'accueil
    paymentTestVisible: !c.closed, // le bloc « Test de paiement » ne disparaît qu'à la clôture
  };
}

/** Plafond de montant du test de paiement (en Pi). Vide = aucun plafond. */
export function exceedsMaxPayment(amount: bigint, max: string): boolean {
  return !!max && amount > toUnits(max);
}

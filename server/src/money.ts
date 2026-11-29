// Arithmétique monétaire exacte en Pi : entiers BigInt en unités de 1e-7 Pi.
// Aucun nombre flottant n'est utilisé pour les calculs financiers.

const DECIMALS = 7;
const UNIT = 10n ** BigInt(DECIMALS);

export class MoneyError extends Error {}

/** Convertit "12.5" -> 125000000n. Refuse négatif, notation scientifique et > 7 décimales. */
export function toUnits(value: string | number): bigint {
  const s = typeof value === "number" ? value.toFixed(DECIMALS) : String(value).trim();
  if (!/^\d+(\.\d{1,7})?$/.test(s)) throw new MoneyError(`Montant Pi invalide : ${s}`);
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * UNIT + BigInt(frac.padEnd(DECIMALS, "0"));
}

/** 125000000n -> "12.5000000" (format NUMERIC(20,7)). */
export function toDb(units: bigint): string {
  const whole = units / UNIT;
  const frac = (units % UNIT).toString().padStart(DECIMALS, "0");
  return `${whole}.${frac}`;
}

export interface QuoteInput {
  items: { label: string; quantity: number; unit?: string; unitPrice: string }[];
  labor: string;
  extraFees: string;
  deposit: string;
}

export interface QuoteComputed {
  items: { label: string; quantity: number; unit: string; unitPrice: string; total: string }[];
  materials: string;
  labor: string;
  extraFees: string;
  total: string;
  deposit: string;
  balance: string;
}

/** Calcule automatiquement matériel, total, acompte et solde — tout en Pi. */
export function computeQuote(input: QuoteInput): QuoteComputed {
  let materials = 0n;
  const items = input.items.map((it) => {
    if (!Number.isInteger(it.quantity) || it.quantity <= 0) throw new MoneyError("Quantité invalide");
    const unit = toUnits(it.unitPrice);
    const total = unit * BigInt(it.quantity);
    materials += total;
    return { label: it.label, quantity: it.quantity, unit: (it.unit ?? "unité").trim() || "unité", unitPrice: toDb(unit), total: toDb(total) };
  });
  const labor = toUnits(input.labor);
  const extra = toUnits(input.extraFees);
  const deposit = toUnits(input.deposit);
  const total = materials + labor + extra;
  if (total <= 0n) throw new MoneyError("Le total du devis doit être supérieur à 0 Pi");
  if (deposit > total) throw new MoneyError("L'acompte ne peut pas dépasser le total");
  return {
    items,
    materials: toDb(materials),
    labor: toDb(labor),
    extraFees: toDb(extra),
    total: toDb(total),
    deposit: toDb(deposit),
    balance: toDb(total - deposit),
  };
}

export function sumUnits(values: (string | number)[]): bigint {
  return values.reduce<bigint>((a, v) => a + toUnits(v), 0n);
}

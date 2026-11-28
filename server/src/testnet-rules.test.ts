import { describe, expect, it } from "vitest";
import { decidePayout, exceedsMaxPayment, payoutAmount, uiState, type PayoutContext } from "./testnet-rules.js";
import { toUnits } from "./money.js";

const open: PayoutContext = { enabled: true, hasApiKey: true, hasWalletSeed: true, closed: false, ownStatus: null, servedOthers: 0 };

describe("test de réception A2U", () => {
  it("accepte un pionnier tant que moins de 5 comptes sont servis", () => {
    expect(decidePayout({ ...open, servedOthers: 4 })).toEqual({ ok: true });
  });
  it("plafond de 5 pionniers : 403", () => {
    expect(decidePayout({ ...open, servedOthers: 5 })).toMatchObject({ ok: false, status: 403, message: "Le nombre maximal de pionniers du test est atteint." });
  });
  it("un seul envoi par compte : 409 (pending ou completed), nouvel essai possible après failed", () => {
    expect(decidePayout({ ...open, ownStatus: "completed" })).toMatchObject({ ok: false, status: 409 });
    expect(decidePayout({ ...open, ownStatus: "pending" })).toMatchObject({ ok: false, status: 409 });
    expect(decidePayout({ ...open, ownStatus: "failed" })).toEqual({ ok: true });
  });
  it("route fermée (404 Indisponible) sans configuration ou après clôture", () => {
    for (const c of [{ enabled: false }, { hasApiKey: false }, { hasWalletSeed: false }, { closed: true }])
      expect(decidePayout({ ...open, ...c })).toEqual({ ok: false, status: 404, message: "Indisponible" });
  });
  it("montant fixé par le serveur : 0,1 par défaut, jamais plus de 1", () => {
    expect(payoutAmount(undefined)).toBe("0.1");
    expect(payoutAmount("")).toBe("0.1");
    expect(payoutAmount("0.5")).toBe("0.5");
    expect(payoutAmount("25")).toBe("1");
    expect(payoutAmount("abc")).toBe("0.1");
    expect(payoutAmount("-3")).toBe("0.1");
  });
});

describe("affichage des blocs et boutons", () => {
  const ctx = { ...open, servedTotal: 0 };
  it("visibles au départ", () => {
    expect(uiState(ctx)).toMatchObject({ payoutAvailable: true, paymentTestVisible: true, received: false });
  });
  it("bouton masqué après réception ; bloc paiement test reste visible", () => {
    expect(uiState({ ...ctx, ownStatus: "completed", servedTotal: 1 })).toMatchObject({ payoutAvailable: false, received: true, paymentTestVisible: true });
  });
  it("bouton masqué quand les 5 pionniers sont servis", () => {
    expect(uiState({ ...ctx, servedTotal: 5 }).payoutAvailable).toBe(false);
  });
  it("tout disparaît après la clôture par l'administrateur", () => {
    expect(uiState({ ...ctx, closed: true })).toMatchObject({ payoutAvailable: false, paymentTestVisible: false, closed: true });
  });
  it("bouton masqué si TESTNET_PAYOUT != 1", () => {
    expect(uiState({ ...ctx, enabled: false }).payoutAvailable).toBe(false);
  });
});

describe("plafond de montant du test de paiement", () => {
  it("refuse un montant supérieur au plafond", () => {
    expect(exceedsMaxPayment(toUnits("1.5"), "1")).toBe(true);
    expect(exceedsMaxPayment(toUnits("1"), "1")).toBe(false);
    expect(exceedsMaxPayment(toUnits("1000"), "")).toBe(false);
  });
});

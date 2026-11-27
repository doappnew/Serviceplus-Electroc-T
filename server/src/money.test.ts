import { describe, expect, it } from "vitest";
import { computeQuote, toDb, toUnits, MoneyError } from "./money.js";

describe("money (Pi)", () => {
  it("convertit sans perte", () => {
    expect(toDb(toUnits("0.1") + toUnits("0.2"))).toBe("0.3000000"); // pas de 0.30000000000000004
    expect(toDb(toUnits(12))).toBe("12.0000000");
  });

  it("refuse les valeurs invalides", () => {
    expect(() => toUnits("-1")).toThrow(MoneyError);
    expect(() => toUnits("1e3")).toThrow(MoneyError);
    expect(() => toUnits("1.12345678")).toThrow(MoneyError);
    expect(() => toUnits("abc")).toThrow(MoneyError);
  });

  it("reproduit l'exemple du cahier des charges (15 + 8 + 2 = 25, acompte 10, solde 15)", () => {
    const q = computeQuote({
      items: [{ label: "Matériel électrique", quantity: 1, unitPrice: "15" }],
      labor: "8",
      extraFees: "2",
      deposit: "10",
    });
    expect(q.materials).toBe("15.0000000");
    expect(q.total).toBe("25.0000000");
    expect(q.deposit).toBe("10.0000000");
    expect(q.balance).toBe("15.0000000");
  });

  it("calcule quantité x prix unitaire", () => {
    const q = computeQuote({
      items: [
        { label: "Câble", quantity: 3, unitPrice: "1.5" },
        { label: "Disjoncteur", quantity: 2, unitPrice: "2.25" },
      ],
      labor: "0",
      extraFees: "0",
      deposit: "0",
    });
    expect(q.materials).toBe("9.0000000");
    expect(q.total).toBe("9.0000000");
  });

  it("refuse un acompte supérieur au total et un total nul", () => {
    expect(() =>
      computeQuote({ items: [], labor: "5", extraFees: "0", deposit: "6" }),
    ).toThrow(MoneyError);
    expect(() => computeQuote({ items: [], labor: "0", extraFees: "0", deposit: "0" })).toThrow(MoneyError);
  });
});

import { describe, expect, it } from "vitest";
import {
  parseCreateStockMovementInput,
  parseReverseStockMovementInput,
} from "../../src/modules/inventory/stock-movement-validation";

describe("stock movement validation", () => {
  it("normalizes receipt and issue quantities to three decimal places", () => {
    expect(parseCreateStockMovementInput({
      variantId: "variant-1", type: "RECEIPT", quantity: "0005.25", reason: "استلام مورد", reference: "GRN-1001",
    })).toEqual({
      variantId: "variant-1", type: "RECEIPT", direction: "IN", quantity: "5.250", reason: "استلام مورد", reference: "GRN-1001",
    });
    expect(parseCreateStockMovementInput({
      variantId: "variant-1", type: "ISSUE", quantity: "2", reason: "صرف تالف", reference: "ISS-1001",
    }).direction).toBe("OUT");
  });

  it("requires a direction for adjustments and normalizes the selected direction", () => {
    expect(parseCreateStockMovementInput({
      variantId: "variant-1", type: "ADJUSTMENT", direction: "OUT", quantity: "0.125", reason: "تسوية جرد", reference: "ADJ-2026-1",
    })).toMatchObject({ direction: "OUT", quantity: "0.125" });
    expect(() => parseCreateStockMovementInput({
      variantId: "variant-1", type: "ADJUSTMENT", quantity: "1", reason: "تسوية جرد", reference: "ADJ-1",
    })).toThrow("حدد اتجاه التسوية");
  });

  it.each(["0", "0.000", "-1", "+1", "1.0001", "1e2", "1000000000", "", "1,5"]) (
    "rejects invalid movement quantity %s",
    (quantity) => {
      expect(() => parseCreateStockMovementInput({
        variantId: "variant-1", type: "RECEIPT", quantity, reason: "استلام مورد", reference: "GRN-1",
      })).toThrow();
    },
  );

  it("requires an auditable reason, reference, and known fields", () => {
    expect(() => parseCreateStockMovementInput({
      variantId: "variant-1", type: "RECEIPT", quantity: "1", reason: "ok", reference: "GRN-1",
    })).toThrow();
    expect(() => parseCreateStockMovementInput({
      variantId: "variant-1", type: "RECEIPT", quantity: "1", reason: "استلام مورد", reference: "GRN-1", onHand: "9",
    })).toThrow();
    expect(() => parseReverseStockMovementInput({ reason: "ok" })).toThrow();
    expect(parseReverseStockMovementInput({ reason: "تصحيح حركة بالخطأ" })).toEqual({ reason: "تصحيح حركة بالخطأ" });
  });
});

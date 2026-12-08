import { describe, expect, it } from "vitest";
import { parseUpdateMinimumQuantityInput } from "../../src/modules/inventory/inventory-validation";

describe("inventory minimum quantity validation", () => {
  it("normalizes whole and fractional quantities to three decimal places", () => {
    expect(parseUpdateMinimumQuantityInput({ minimumQuantity: "5" })).toEqual({ minimumQuantity: "5.000" });
    expect(parseUpdateMinimumQuantityInput({ minimumQuantity: "0007.25" })).toEqual({ minimumQuantity: "7.250" });
    expect(parseUpdateMinimumQuantityInput({ minimumQuantity: "0.001" })).toEqual({ minimumQuantity: "0.001" });
  });

  it.each(["-1", "+1", "1.0001", "1e2", "1000000000", "", "1,5"]) (
    "rejects invalid quantity %s",
    (minimumQuantity) => {
      expect(() => parseUpdateMinimumQuantityInput({ minimumQuantity })).toThrow();
    },
  );

  it("rejects non-string input and unknown fields", () => {
    expect(() => parseUpdateMinimumQuantityInput({ minimumQuantity: 5 })).toThrow();
    expect(() => parseUpdateMinimumQuantityInput({ minimumQuantity: "5", onHand: "100" })).toThrow();
  });
});

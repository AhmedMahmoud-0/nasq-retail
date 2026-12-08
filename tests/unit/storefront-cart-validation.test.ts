import { describe, expect, it } from "vitest";
import { parseCartItemInput, parseCartItemsInput, parseCartQuantityInput, parseCartReplacementInput } from "../../src/modules/storefront/cart-validation";
import { buildGuestCartAddition, buildGuestCartReplacement, parseGuestCartItems } from "../../src/lib/guest-cart";

describe("storefront cart validation", () => {
  it("accepts a valid variant quantity", () => {
    expect(parseCartItemInput({ variantId: "variant-1", quantity: 2 })).toEqual({ variantId: "variant-1", quantity: 2 });
    expect(parseCartQuantityInput({ quantity: 4 })).toEqual({ quantity: 4 });
    expect(parseCartReplacementInput({ newVariantId: "variant-2" })).toEqual({ newVariantId: "variant-2" });
  });

  it("rejects invalid quantities, empty identifiers and unexpected fields", () => {
    expect(() => parseCartItemInput({ variantId: "variant-1", quantity: 0 })).toThrow();
    expect(() => parseCartItemInput({ variantId: " ", quantity: 1 })).toThrow();
    expect(() => parseCartQuantityInput({ quantity: 1, userId: "other-user" })).toThrow();
    expect(() => parseCartItemInput({ variantId: "variant-1", quantity: 1, price: 1 })).toThrow();
  });

  it("deduplicates repeated variants and caps the quantity at 99", () => {
    expect(parseCartItemsInput({ items: [
      { variantId: "variant-1", quantity: 2 },
      { variantId: "variant-1", quantity: 3 },
      { variantId: "variant-2", quantity: 1 },
    ] })).toEqual([
      { variantId: "variant-1", quantity: 5 },
      { variantId: "variant-2", quantity: 1 },
    ]);
    expect(() => parseCartItemsInput({ items: [
      { variantId: "variant-1", quantity: 50 }, { variantId: "variant-1", quantity: 50 },
    ] })).toThrow();
  });



  it("merges a guest re-addition and rejects quantities above the line limit", () => {
    const existing = [{ variantId: "variant-1", quantity: 98 }];
    expect(() => buildGuestCartAddition(existing, { variantId: "variant-1", quantity: 2 })).toThrow("99");
    expect(buildGuestCartAddition(existing, { variantId: "variant-1", quantity: 1 })).toEqual([
      { variantId: "variant-1", quantity: 99 },
    ]);
  });

  it("replaces a guest cart variant and merges an existing target line", () => {
    expect(buildGuestCartReplacement([
      { variantId: "variant-1", quantity: 2 },
      { variantId: "variant-2", quantity: 1 },
      { variantId: "variant-3", quantity: 4 },
    ], "variant-1", "variant-2")).toEqual([
      { variantId: "variant-3", quantity: 4 },
      { variantId: "variant-2", quantity: 3 },
    ]);
  });

  it("parses browser guest carts safely and drops malformed entries", () => {
    expect(parseGuestCartItems(JSON.stringify([
      { variantId: "variant-1", quantity: 2 },
      { variantId: "variant-1", quantity: 3 },
      { variantId: "", quantity: 1 },
      { variantId: "variant-2", quantity: 0 },
      { variantId: "variant-3", quantity: 1, userId: "x" },
    ]))).toEqual([{ variantId: "variant-1", quantity: 2 }]);
    expect(parseGuestCartItems("not-json")).toEqual([]);
    expect(parseGuestCartItems(null)).toEqual([]);
  });
});

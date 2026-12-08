import { describe, expect, it } from "vitest";
import {
  addPosCartLine,
  calculatePosCartLineAmounts,
  calculatePosCartTotals,
  createPosCartLine,
  removePosCartLine,
  updatePosCartDiscount,
  updatePosCartQuantity,
  type PosCartCandidate,
} from "../../src/modules/pos/pos-cart";

const candidate: PosCartCandidate = {
  productId: "product-shirt",
  productName: "قميص رجالي",
  variantId: "variant-shirt-m-black",
  sku: "SHIRT-M-BLK",
  unitPrice: "375.00",
  attributes: [
    { name: "اللون", value: "أسود" },
    { name: "المقاس", value: "M" },
  ],
  available: "4.000",
  isAvailable: true,
};

describe("POS sales cart", () => {
  it("creates a cart line with one unit and no discount", () => {
    expect(createPosCartLine(candidate)).toMatchObject({
      productId: "product-shirt",
      variantId: "variant-shirt-m-black",
      unitPrice: "375.00",
      availableQuantity: 4,
      quantity: 1,
      discountPercent: 0,
    });
  });

  it("increments an existing variant instead of creating duplicate lines", () => {
    const first = addPosCartLine([], candidate);
    const second = addPosCartLine(first, candidate);

    expect(second).toHaveLength(1);
    expect(second[0].quantity).toBe(2);
  });

  it("prevents adding or setting a quantity above available stock", () => {
    const lines = addPosCartLine([], candidate);
    const three = updatePosCartQuantity(lines, candidate.variantId, 3);
    const four = updatePosCartQuantity(three, candidate.variantId, 4);

    expect(() => addPosCartLine(four, candidate)).toThrow(/الحد المتاح/);
    expect(() => updatePosCartQuantity(lines, candidate.variantId, 5)).toThrow(/من 1 إلى 4/);
    expect(() => updatePosCartQuantity(lines, candidate.variantId, 0)).toThrow(/من 1 إلى 4/);
    expect(() => updatePosCartQuantity(lines, candidate.variantId, 1.5)).toThrow(/من 1 إلى 4/);
  });

  it("rejects unavailable and fractional-unit stock quantities", () => {
    expect(() => createPosCartLine({ ...candidate, available: "0.750", isAvailable: true })).toThrow(/لا توجد كمية/);
    expect(() => createPosCartLine({ ...candidate, available: "0.000", isAvailable: false })).toThrow(/لا توجد كمية/);
  });

  it("validates and calculates a line-level percentage discount", () => {
    const lines = updatePosCartDiscount(addPosCartLine([], candidate), candidate.variantId, 12.5);
    expect(calculatePosCartLineAmounts(lines[0])).toEqual({
      subtotal: "375.00",
      discount: "46.88",
      total: "328.12",
    });

    expect(() => updatePosCartDiscount(lines, candidate.variantId, -1)).toThrow(/بين 0% و100%/);
    expect(() => updatePosCartDiscount(lines, candidate.variantId, 100.01)).toThrow(/بين 0% و100%/);
    expect(() => updatePosCartDiscount(lines, candidate.variantId, Number.NaN)).toThrow(/بين 0% و100%/);
  });

  it("calculates cart subtotal, total discounts, net total and unit count", () => {
    const secondCandidate = {
      ...candidate,
      productId: "product-trousers",
      productName: "بنطال رجالي",
      variantId: "variant-trousers-32",
      sku: "TROUSERS-32",
      unitPrice: "420.00",
      available: "3.000",
    };
    let lines = addPosCartLine([], candidate);
    lines = updatePosCartQuantity(lines, candidate.variantId, 2);
    lines = updatePosCartDiscount(lines, candidate.variantId, 10);
    lines = addPosCartLine(lines, secondCandidate);

    expect(calculatePosCartTotals(lines)).toEqual({
      lineCount: 2,
      quantityCount: 3,
      subtotal: "1170.00",
      discount: "75.00",
      total: "1095.00",
    });
  });

  it("removes only the selected cart line", () => {
    const secondCandidate = { ...candidate, variantId: "variant-shirt-l-black", sku: "SHIRT-L-BLK" };
    const lines = addPosCartLine(addPosCartLine([], candidate), secondCandidate);

    expect(removePosCartLine(lines, candidate.variantId).map((line) => line.variantId)).toEqual([secondCandidate.variantId]);
  });

  it("rejects invalid prices", () => {
    expect(() => createPosCartLine({ ...candidate, unitPrice: "-1.00" })).toThrow(/سعر الصنف/);
    expect(() => createPosCartLine({ ...candidate, unitPrice: "1.999" })).toThrow(/سعر الصنف/);
  });
});

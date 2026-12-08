import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { parsePosCheckoutInput } from "../../src/modules/pos/pos-checkout-validation";

function validInput() {
  return {
    idempotencyKey: randomUUID(),
    financeCashAccountId: "finance-cash-main",
    paymentMethodId: "pay-method-cash",
    reference: null,
    items: [{ variantId: "variant-1", quantity: 2, expectedUnitPrice: "350.00", discountPercent: 10 }],
  };
}

describe("POS checkout validation", () => {
  it("accepts a valid single-tender checkout payload", () => {
    expect(parsePosCheckoutInput(validInput())).toMatchObject({
      financeCashAccountId: "finance-cash-main",
      paymentMethodId: "pay-method-cash",
      items: [{ variantId: "variant-1", quantity: 2, expectedUnitPrice: "350.00", discountPercent: 10 }],
    });
  });

  it("rejects an invalid idempotency key", () => {
    expect(() => parsePosCheckoutInput({ ...validInput(), idempotencyKey: "retry-me" })).toThrow();
  });

  it("rejects duplicate variants instead of allowing duplicated stock deductions", () => {
    const input = validInput();
    input.items.push({ ...input.items[0] });
    expect(() => parsePosCheckoutInput(input)).toThrow();
  });

  it("rejects fractional or non-positive quantities", () => {
    expect(() => parsePosCheckoutInput({ ...validInput(), items: [{ ...validInput().items[0], quantity: 1.5 }] })).toThrow();
    expect(() => parsePosCheckoutInput({ ...validInput(), items: [{ ...validInput().items[0], quantity: 0 }] })).toThrow();
  });

  it("rejects discounts outside 0 to 100 percent", () => {
    expect(() => parsePosCheckoutInput({ ...validInput(), items: [{ ...validInput().items[0], discountPercent: 100.01 }] })).toThrow();
    expect(() => parsePosCheckoutInput({ ...validInput(), items: [{ ...validInput().items[0], discountPercent: -1 }] })).toThrow();
  });

  it("rejects malformed prices and oversized references", () => {
    expect(() => parsePosCheckoutInput({ ...validInput(), items: [{ ...validInput().items[0], expectedUnitPrice: "1.999" }] })).toThrow();
    expect(() => parsePosCheckoutInput({ ...validInput(), reference: "x".repeat(121) })).toThrow();
  });
});

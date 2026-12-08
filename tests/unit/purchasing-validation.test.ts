import { describe, expect, it } from "vitest";
import {
  parseCreatePurchaseInvoiceInput,
  parseCreatePurchasePaymentInput,
  parseCreatePurchaseReceiptInput,
} from "../../src/modules/purchasing/validation";

describe("purchasing validation", () => {
  it("normalizes a purchase invoice with items, discounts and expenses", () => {
    expect(parseCreatePurchaseInvoiceInput({
      supplierId: "supplier-1",
      supplierInvoiceNumber: " INV-001 ",
      invoiceDate: "2026-12-02",
      discountAmount: "10",
      expensesAmount: 15,
      notes: " توريد شتوي ",
      items: [{ variantId: "variant-1", quantity: "2.5", unitCost: "100", discountAmount: "5" }],
    })).toEqual({
      supplierId: "supplier-1",
      supplierInvoiceNumber: "INV-001",
      invoiceDate: new Date("2026-12-02").toISOString(),
      discountAmount: "10.00",
      expensesAmount: "15.00",
      notes: "توريد شتوي",
      items: [{ variantId: "variant-1", quantity: "2.500", unitCost: "100.00", discountAmount: "5.00" }],
    });
  });

  it("rejects duplicate variants, discounts above line value and unknown fields", () => {
    const base = { supplierId: "supplier-1", invoiceDate: "2026-12-02", items: [{ variantId: "variant-1", quantity: 1, unitCost: 10 }] };
    expect(() => parseCreatePurchaseInvoiceInput({ ...base, items: [...base.items, ...base.items] })).toThrow("لا يمكن تكرار نفس المتغير");
    expect(() => parseCreatePurchaseInvoiceInput({ ...base, items: [{ variantId: "variant-1", quantity: 1, unitCost: "10.123" }] })).toThrow();
    expect(() => parseCreatePurchaseInvoiceInput({ ...base, unexpected: true })).toThrow("غير مسموح");
  });

  it("accepts a partial payment with a supported method and rejects invalid amounts", () => {
    expect(parseCreatePurchasePaymentInput({ amount: "125.50", method: "BANK_TRANSFER", cashAccountId: "cash-main", paidAt: "2026-12-02" })).toMatchObject({
      amount: "125.50", method: "BANK_TRANSFER", cashAccountId: "cash-main", reference: null, notes: null,
    });
    expect(() => parseCreatePurchasePaymentInput({ amount: "0", method: "CASH", cashAccountId: "cash-main" })).toThrow();
    expect(() => parseCreatePurchasePaymentInput({ amount: "12.345", method: "CASH", cashAccountId: "cash-main" })).toThrow();
  });

  it("accepts partial receipt quantities and rejects repeated invoice lines", () => {
    expect(parseCreatePurchaseReceiptInput({ items: [{ invoiceItemId: "line-1", quantity: "1.250" }] }).items)
      .toEqual([{ invoiceItemId: "line-1", quantity: "1.250" }]);
    expect(() => parseCreatePurchaseReceiptInput({ items: [
      { invoiceItemId: "line-1", quantity: 1 }, { invoiceItemId: "line-1", quantity: 1 },
    ] })).toThrow("لا يمكن تكرار نفس بند الفاتورة");
  });
});

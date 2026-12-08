import { describe, expect, it } from "vitest";
import {
  parseCreateExpenseCategoryInput,
  parseCreateExpenseInput,
  parseUpdateExpenseCategoryInput,
} from "../../src/modules/accounting/expense-validation";
import { detectExpenseAttachmentMimeType, normalizeExpenseAttachmentFileName } from "../../src/modules/accounting/expense-attachment-validation";

describe("expense validation", () => {
  it("normalizes new expense categories and validates changes", () => {
    expect(parseCreateExpenseCategoryInput({ code: "rent-monthly", name: "إيجار شهري", chartAccountId: "coa-rent" }))
      .toEqual({ code: "RENT-MONTHLY", name: "إيجار شهري", chartAccountId: "coa-rent" });
    expect(parseUpdateExpenseCategoryInput({ isActive: false })).toEqual({ isActive: false });
    expect(parseUpdateExpenseCategoryInput({ name: "رواتب" })).toEqual({ name: "رواتب" });
    expect(() => parseCreateExpenseCategoryInput({ code: "bad code", name: "غير صالح", chartAccountId: "coa" })).toThrow();
    expect(() => parseUpdateExpenseCategoryInput({ chartAccountId: "other-account" })).toThrow("غير مسموح");
    expect(() => parseUpdateExpenseCategoryInput({})).toThrow("لا توجد بيانات");
  });

  it("normalizes expense dates and monetary values while rejecting unsafe input", () => {
    expect(parseCreateExpenseInput({
      categoryId: "category-1", financeCashAccountId: "cash-1", paymentMethodId: "method-1",
      amount: "000012.5", occurredAt: "2026-12-06", reference: "INV-01", notes: "إيجار ديسمبر",
    })).toMatchObject({ amount: "12.50", reference: "INV-01", notes: "إيجار ديسمبر", occurredAt: "2026-12-06T00:00:00.000Z" });
    expect(() => parseCreateExpenseInput({
      categoryId: "category-1", financeCashAccountId: "cash-1", paymentMethodId: "method-1",
      amount: "0", occurredAt: "2026-12-06",
    })).toThrow("أكبر من صفر");
    expect(() => parseCreateExpenseInput({
      categoryId: "category-1", financeCashAccountId: "cash-1", paymentMethodId: "method-1",
      amount: "10.999", occurredAt: "2026-12-06",
    })).toThrow();
    expect(() => parseCreateExpenseInput({
      categoryId: "category-1", financeCashAccountId: "cash-1", paymentMethodId: "method-1",
      amount: "10", occurredAt: "not-a-date", unexpected: true,
    })).toThrow("غير مسموح");
  });

  it("detects attachment types from bytes and sanitizes file names", () => {
    expect(detectExpenseAttachmentMimeType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(detectExpenseAttachmentMimeType(new Uint8Array([0xff, 0xd8, 0xff, 0x00]))).toBe("image/jpeg");
    expect(detectExpenseAttachmentMimeType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectExpenseAttachmentMimeType(new TextEncoder().encode("not-an-attachment"))).toBeNull();
    expect(normalizeExpenseAttachmentFileName("../receipt\n.pdf")).toBe(".._receipt.pdf");
  });
});

import { describe, expect, it } from "vitest";
import {
  parseCreateCashMovementInput,
  parseCreateFinanceCashAccountInput,
  parseCreateFinancePaymentMethodInput,
  parseUpdateFinanceCashAccountInput,
  parseUpdateFinancePaymentMethodInput,
} from "../../src/modules/accounting/cash-management-validation";

describe("cash management validation", () => {
  it("normalizes cash and bank account setup", () => {
    expect(parseCreateFinanceCashAccountInput({
      code: "bank-02", name: "حساب البنك الثاني", type: "BANK", chartAccountId: "coa-bank-02",
      bankName: "بنك الاختبار", accountHolder: "نَسَق", accountReference: "7788", isDefault: false,
    })).toEqual({
      code: "BANK-02", name: "حساب البنك الثاني", type: "BANK", chartAccountId: "coa-bank-02",
      bankName: "بنك الاختبار", accountHolder: "نَسَق", accountReference: "7788", isDefault: false,
    });
    expect(parseUpdateFinanceCashAccountInput({ isActive: false })).toEqual({ isActive: false });
    expect(() => parseCreateFinanceCashAccountInput({ code: "bad code", name: "خزينة", type: "CASH", chartAccountId: "coa" })).toThrow();
    expect(() => parseCreateFinanceCashAccountInput({ code: "CASH-2", name: "خزينة", type: "CASH", chartAccountId: "coa", bankName: "بنك" })).toThrow();
  });

  it("supports configurable payment methods", () => {
    expect(parseCreateFinancePaymentMethodInput({ code: "MOBILE_WALLET", name: "محفظة إلكترونية", requiresReference: true }))
      .toEqual({ code: "MOBILE_WALLET", name: "محفظة إلكترونية", requiresReference: true });
    expect(parseUpdateFinancePaymentMethodInput({ isActive: false })).toEqual({ isActive: false });
    expect(() => parseCreateFinancePaymentMethodInput({ code: "bad code", name: "غير صالح" })).toThrow();
  });

  it("normalizes receipts and payments with required source references", () => {
    expect(parseCreateCashMovementInput({
      direction: "RECEIPT", financeCashAccountId: "cash-1", paymentMethodId: "method-1",
      counterAccountId: "coa-revenue", amount: "250", occurredAt: "2026-12-05", reference: "RC-01",
    })).toMatchObject({ amount: "250.00", direction: "RECEIPT", reference: "RC-01" });
    expect(parseCreateCashMovementInput({ direction: "PAYMENT", financeCashAccountId: "cash-1", paymentMethodId: "method-1", counterAccountId: "coa-expense", amount: "0000000001.5" }).amount).toBe("1.50");
    expect(() => parseCreateCashMovementInput({ direction: "PAYMENT", financeCashAccountId: "cash-1", paymentMethodId: "method-1", counterAccountId: "coa-expense", amount: "0.00" })).toThrow();
    expect(() => parseCreateCashMovementInput({ direction: "TRANSFER", financeCashAccountId: "cash", paymentMethodId: "method", counterAccountId: "coa", amount: "10" })).toThrow();
    expect(() => parseCreateCashMovementInput({ direction: "PAYMENT", financeCashAccountId: "cash", paymentMethodId: "method", counterAccountId: "coa", amount: "0" })).toThrow();
    expect(() => parseCreateCashMovementInput({ direction: "PAYMENT", financeCashAccountId: "cash", paymentMethodId: "method", counterAccountId: "coa", amount: "10", unexpected: true })).toThrow("غير مسموح");
  });
});

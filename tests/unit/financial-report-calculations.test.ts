import { describe, expect, it } from "vitest";
import {
  calculateCashClosingBalance,
  calculateInventoryLineValue,
  calculateProfitAndLoss,
  calculateSupplierBalance,
  money,
  signedLedgerBalance,
  splitBalance,
} from "../../src/modules/accounting/financial-report-calculations";

describe("financial report calculations", () => {
  it("keeps debit and credit balances on their actual sides", () => {
    expect(money(signedLedgerBalance("125.00", "25.00"))).toBe("100.00");
    const debit = splitBalance("100.00");
    expect(money(debit.debit)).toBe("100.00");
    expect(money(debit.credit)).toBe("0.00");
    const credit = splitBalance("-40.00");
    expect(money(credit.debit)).toBe("0.00");
    expect(money(credit.credit)).toBe("40.00");
  });

  it("calculates revenue, expenses, and the period result without floating-point arithmetic", () => {
    const result = calculateProfitAndLoss({
      revenueCredit: "1250.75",
      revenueDebit: "50.25",
      expenseDebit: "400.10",
      expenseCredit: "10.10",
    });
    expect(money(result.revenue)).toBe("1200.50");
    expect(money(result.expenses)).toBe("390.00");
    expect(money(result.netResult)).toBe("810.50");
  });

  it("calculates supplier and cash balances from source totals", () => {
    expect(money(calculateSupplierBalance({ invoiceTotal: "900", paymentTotal: "375" }))).toBe("525.00");
    expect(money(calculateCashClosingBalance({ openingBalance: "1000", receipts: "275", payments: "130" }))).toBe("1145.00");
  });

  it("does not invent a value when stock has no moving-average cost", () => {
    expect(money(calculateInventoryLineValue({ onHand: "0", movingAverageUnitCost: null })!)).toBe("0.00");
    expect(calculateInventoryLineValue({ onHand: "3", movingAverageUnitCost: null })).toBeNull();
    expect(money(calculateInventoryLineValue({ onHand: "3", movingAverageUnitCost: "12.3456" })!)).toBe("37.04");
    expect(() => calculateInventoryLineValue({ onHand: "-1", movingAverageUnitCost: "2" })).toThrow();
  });
});

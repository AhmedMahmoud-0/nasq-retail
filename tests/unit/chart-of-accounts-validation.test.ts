import { describe, expect, it } from "vitest";
import {
  parseCreateChartAccountInput,
  parseOpeningBalanceDateInput,
  parseSystemAccountKey,
  parseSystemAccountMappingInput,
  parseUpdateChartAccountInput,
  parseUpdateOpeningBalanceLineInput,
} from "../../src/modules/accounting/chart-of-accounts-validation";

describe("chart of accounts validation", () => {
  it("normalizes a valid chart account and preserves its hierarchy", () => {
    expect(parseCreateChartAccountInput({
      code: "  1310 ",
      name: "  عهد المخزون  ",
      type: "ASSET",
      parentId: "coa-1100",
      isGroup: false,
      description: "حساب فرعي",
    })).toEqual({
      code: "1310",
      name: "عهد المخزون",
      type: "ASSET",
      parentId: "coa-1100",
      isGroup: false,
      description: "حساب فرعي",
    });
  });

  it.each([
    [{ code: "A1", name: "حساب", type: "ASSET", isGroup: false }, "كود الحساب"],
    [{ code: "1310", name: "حساب", type: "UNKNOWN", isGroup: false }, "تصنيف الحساب"],
    [{ code: "1310", name: "حساب", type: "ASSET", isGroup: "no" }, "نوع الحساب"],
    [{ code: "1310", name: "حساب", type: "ASSET", isGroup: false, unknown: true }, "حقول غير مسموح بها"],
  ])("rejects invalid chart account input %j", (input, message) => {
    expect(() => parseCreateChartAccountInput(input)).toThrow(message);
  });

  it("allows a limited account update and rejects code/type mutations", () => {
    expect(parseUpdateChartAccountInput({ name: "خزينة الفرع", isActive: false })).toEqual({ name: "خزينة الفرع", isActive: false });
    expect(() => parseUpdateChartAccountInput({ code: "9999" })).toThrow("حقول غير مسموح بها");
    expect(() => parseUpdateChartAccountInput({})).toThrow("لم يتم إرسال بيانات");
  });

  it("normalizes opening balance amounts to two decimals and enforces one side per account", () => {
    expect(parseUpdateOpeningBalanceLineInput({
      chartAccountId: "coa-1110",
      debit: "125",
      credit: "0",
      note: "رصيد أول المدة",
    })).toEqual({ chartAccountId: "coa-1110", debit: "125.00", credit: "0.00", note: "رصيد أول المدة" });
    expect(() => parseUpdateOpeningBalanceLineInput({ chartAccountId: "coa-1110", debit: "1", credit: "1" }))
      .toThrow("لا يمكن تسجيل مدين ودائن");
    expect(() => parseUpdateOpeningBalanceLineInput({ chartAccountId: "coa-1110", debit: "1.005", credit: "0" }))
      .toThrow("منزلتين عشريتين");
  });

  it("validates the effective opening-balance date", () => {
    expect(parseOpeningBalanceDateInput({ effectiveDate: "2026-12-03" })).toEqual({ effectiveDate: "2026-12-03" });
    expect(() => parseOpeningBalanceDateInput({ effectiveDate: "2026-02-30" })).toThrow("تاريخ الأرصدة الافتتاحية غير صحيح");
  });

  it("accepts only the predefined system mapping keys and account payload", () => {
    expect(parseSystemAccountKey("CASH")).toBe("CASH");
    expect(() => parseSystemAccountKey("PAYROLL")).toThrow("غير معروف");
    expect(parseSystemAccountMappingInput({ chartAccountId: "coa-1120" })).toEqual({ chartAccountId: "coa-1120" });
  });
});

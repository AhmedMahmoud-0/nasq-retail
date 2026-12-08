import { describe, expect, it } from "vitest";
import { parseFinancialReportQuery } from "../../src/modules/accounting/financial-reports-validation";

describe("financial report query validation", () => {
  it("parses an inclusive date range into an exclusive end boundary", () => {
    const query = parseFinancialReportQuery(new URLSearchParams(
      "type=trial-balance&from=2026-12-01&to=2026-12-07",
    ));

    expect(query.type).toBe("trial-balance");
    expect(query.from.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(query.toExclusive.toISOString()).toBe("2026-12-08T00:00:00.000Z");
    expect(query.accountId).toBeNull();
  });

  it("accepts a selected account only for the general ledger", () => {
    const query = parseFinancialReportQuery(new URLSearchParams(
      "type=general-ledger&from=2026-12-01&to=2026-12-07&accountId=account-1",
    ));
    expect(query.accountId).toBe("account-1");

    expect(() => parseFinancialReportQuery(new URLSearchParams(
      "type=profit-loss&accountId=account-1",
    ))).toThrow("دفتر الأستاذ فقط");
  });

  it("rejects unsupported reports, malformed dates, and reversed ranges", () => {
    expect(() => parseFinancialReportQuery(new URLSearchParams("type=balance-sheet"))).toThrow("غير مدعوم");
    expect(() => parseFinancialReportQuery(new URLSearchParams(
      "type=cash-flow&from=2026-02-30&to=2026-03-01",
    ))).toThrow("غير صالح");
    expect(() => parseFinancialReportQuery(new URLSearchParams(
      "type=supplier-balances&from=2026-12-08&to=2026-12-07",
    ))).toThrow("بعد تاريخ النهاية");
  });
});

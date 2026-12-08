import { describe, expect, it } from "vitest";
import { parsePosSalesHistoryQuery } from "../../src/modules/pos/pos-sales-history-validation";

function expectValidationCode(run: () => void, code: string) {
  try {
    run();
    throw new Error(`Expected validation error ${code}.`);
  } catch (error) {
    expect(error).toMatchObject({ code });
  }
}

describe("POS sales history query validation", () => {
  it("parses filters and pagination with bounded page size", () => {
    const params = new URLSearchParams({
      search: " POS-0001 ",
      from: "2026-12-01",
      to: "2026-12-07",
      paymentMethodId: "payment-method-1",
      cashierUserId: "cashier-1",
      page: "2",
      pageSize: "50",
    });
    const result = parsePosSalesHistoryQuery(params);

    expect(result).toMatchObject({
      search: "POS-0001",
      paymentMethodId: "payment-method-1",
      cashierUserId: "cashier-1",
      page: 2,
      pageSize: 50,
    });
    expect(result.from?.toISOString()).toContain("2026-11-30T22:00:00.000Z");
    expect(result.to?.toISOString()).toContain("2026-12-07T21:59:59.999Z");
  });

  it("uses safe defaults when filters are omitted", () => {
    const result = parsePosSalesHistoryQuery(new URLSearchParams());
    expect(result).toMatchObject({
      search: "",
      from: null,
      to: null,
      paymentMethodId: null,
      cashierUserId: null,
      page: 1,
      pageSize: 20,
    });
  });

  it("rejects invalid dates, reversed ranges, and invalid pagination", () => {
    expectValidationCode(() => { parsePosSalesHistoryQuery(new URLSearchParams({ from: "2026-02-30" })); }, "POS_SALES_HISTORY_DATE_INVALID");
    expectValidationCode(() => { parsePosSalesHistoryQuery(new URLSearchParams({ from: "2026-12-08", to: "2026-12-07" })); }, "POS_SALES_HISTORY_DATE_RANGE_INVALID");
    expectValidationCode(() => { parsePosSalesHistoryQuery(new URLSearchParams({ pageSize: "100" })); }, "POS_SALES_HISTORY_PAGINATION_INVALID");
  });

  it("rejects unknown query parameters and overlong search strings", () => {
    expectValidationCode(() => { parsePosSalesHistoryQuery(new URLSearchParams({ unexpected: "value" })); }, "POS_SALES_HISTORY_UNKNOWN_FILTER");
    expectValidationCode(() => { parsePosSalesHistoryQuery(new URLSearchParams({ search: "x".repeat(101) })); }, "POS_SALES_HISTORY_SEARCH_INVALID");
  });
});

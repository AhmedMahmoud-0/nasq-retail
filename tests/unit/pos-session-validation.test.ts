import { describe, expect, it } from "vitest";
import { parsePosSessionCloseInput, parsePosSessionOpenInput } from "../../src/modules/pos/pos-session-validation";

describe("POS cashier session validation", () => {
  it("accepts a valid opening payload", () => {
    expect(parsePosSessionOpenInput({ cashAccountId: "cash-main", openingFloat: "1250.50", openingNotes: "بداية الوردية" })).toEqual({
      cashAccountId: "cash-main",
      openingFloat: "1250.50",
      openingNotes: "بداية الوردية",
    });
  });

  it("accepts numeric zero and normalizes optional notes", () => {
    expect(parsePosSessionOpenInput({ cashAccountId: "cash-main", openingFloat: 0, openingNotes: "   " })).toEqual({
      cashAccountId: "cash-main",
      openingFloat: "0",
      openingNotes: null,
    });
  });

  it("rejects negative, malformed, and over-precision opening balances", () => {
    for (const openingFloat of ["-1.00", "1.999", "1,000", "1e3", "10000000000"]) {
      expect(() => parsePosSessionOpenInput({ cashAccountId: "cash-main", openingFloat })).toThrow();
    }
  });

  it("rejects unknown opening fields", () => {
    expect(() => parsePosSessionOpenInput({ cashAccountId: "cash-main", openingFloat: "10", isAdmin: true })).toThrow();
  });

  it("accepts valid close payload and trims notes", () => {
    expect(parsePosSessionCloseInput({ sessionId: "session-1", countedCash: "1325.25", closingNotes: "  تم العد  " })).toEqual({
      sessionId: "session-1",
      countedCash: "1325.25",
      closingNotes: "تم العد",
    });
  });

  it("accepts larger reconciliation totals and rejects malformed or over-precision cash counts", () => {
    expect(parsePosSessionCloseInput({ sessionId: "session-1", countedCash: "12345678901234.56" }).countedCash).toBe("12345678901234.56");
    for (const countedCash of ["-1", "1.001", "NaN", "1,000", "123456789012345"]) {
      expect(() => parsePosSessionCloseInput({ sessionId: "session-1", countedCash })).toThrow();
    }
  });

  it("rejects oversized notes and unknown close fields", () => {
    expect(() => parsePosSessionCloseInput({ sessionId: "session-1", countedCash: "10", closingNotes: "x".repeat(501) })).toThrow();
    expect(() => parsePosSessionCloseInput({ sessionId: "session-1", countedCash: "10", cashierUserId: "other" })).toThrow();
  });
});

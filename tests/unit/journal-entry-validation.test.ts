import { describe, expect, it } from "vitest";
import {
  parseJournalEntryDraftInput,
  parseReverseJournalEntryInput,
} from "../../src/modules/accounting/journal-entry-validation";

const validDraft = {
  entryDate: "2026-12-03T00:00:00.000Z",
  description: "قيد مصروفات تشغيلية",
  reference: "MANUAL-001",
  lines: [
    { chartAccountId: "coa-5200", debit: "125.5", credit: "0", description: "مصروف" },
    { chartAccountId: "coa-1110", debit: "0", credit: "125.50", description: "خزينة" },
  ],
};

describe("journal entry validation", () => {
  it("normalizes a valid journal draft and permits a draft to remain unbalanced", () => {
    const parsed = parseJournalEntryDraftInput({
      ...validDraft,
      lines: [validDraft.lines[0], { chartAccountId: "coa-1110", debit: "0", credit: "120" }],
    });
    expect(parsed.entryDate).toBe("2026-12-03T00:00:00.000Z");
    expect(parsed.lines).toEqual([
      { chartAccountId: "coa-5200", debit: "125.50", credit: "0.00", description: "مصروف" },
      { chartAccountId: "coa-1110", debit: "0.00", credit: "120.00", description: null },
    ]);
  });

  it("rejects a line with both debit and credit or neither side", () => {
    expect(() => parseJournalEntryDraftInput({
      ...validDraft,
      lines: [
        { chartAccountId: "coa-5200", debit: "10", credit: "10" },
        { chartAccountId: "coa-1110", debit: "0", credit: "20" },
      ],
    })).toThrow("يجب أن يحتوي على مدين أو دائن موجب واحد فقط");
    expect(() => parseJournalEntryDraftInput({
      ...validDraft,
      lines: [
        { chartAccountId: "coa-5200", debit: "0", credit: "0" },
        { chartAccountId: "coa-1110", debit: "0", credit: "20" },
      ],
    })).toThrow("يجب أن يحتوي على مدين أو دائن موجب واحد فقط");
  });

  it("normalizes large monetary strings without floating-point rounding", () => {
    const parsed = parseJournalEntryDraftInput({
      ...validDraft,
      lines: [
        { chartAccountId: "coa-5200", debit: "90071992547409.91", credit: "0" },
        { chartAccountId: "coa-1110", debit: "0", credit: "90071992547409.91" },
      ],
    });
    expect(parsed.lines[0]?.debit).toBe("90071992547409.91");
    expect(parsed.lines[1]?.credit).toBe("90071992547409.91");
  });

  it("rejects malformed line amounts, dates, and unexpected keys", () => {
    expect(() => parseJournalEntryDraftInput({
      ...validDraft,
      lines: [
        { chartAccountId: "coa-5200", debit: "1.001", credit: "0" },
        { chartAccountId: "coa-1110", debit: "0", credit: "1" },
      ],
    })).toThrow("منزلتين عشريتين");
    expect(() => parseJournalEntryDraftInput({ ...validDraft, entryDate: "not-a-date" })).toThrow("تاريخ القيد غير صالح");
    expect(() => parseJournalEntryDraftInput({ ...validDraft, isPosted: true })).toThrow("غير مسموح به");
  });

  it("requires at least two lines and validates reversal reasons", () => {
    expect(() => parseJournalEntryDraftInput({ ...validDraft, lines: [validDraft.lines[0]] })).toThrow("سطرين على الأقل");
    expect(parseReverseJournalEntryInput({ reason: "تصحيح مرجع القيد" })).toEqual({ reason: "تصحيح مرجع القيد" });
    expect(() => parseReverseJournalEntryInput({ reason: " " })).toThrow("سبب العكس مطلوب");
    expect(() => parseReverseJournalEntryInput({ reason: "تصحيح", extra: true })).toThrow("غير مسموح به");
  });
});

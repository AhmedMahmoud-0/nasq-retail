import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  createChartAccount,
} from "../../src/modules/accounting/chart-of-accounts";
import {
  createJournalEntryDraft,
  createPostedJournalEntryTx,
  postJournalEntry,
  reverseJournalEntry,
  updateJournalEntryDraft,
} from "../../src/modules/accounting/journal-entries";
import { parseJournalEntryDraftInput } from "../../src/modules/accounting/journal-entry-validation";
import { testPrisma } from "../helpers/auth.test-config";

const suffix = randomUUID();
const numericSuffix = BigInt(`0x${suffix.replaceAll("-", "").slice(0, 8)}`).toString().slice(0, 6).padStart(6, "0");
const actorId = `journal-engine-${suffix}`;
const createdAccountIds: string[] = [];
const createdJournalIds: string[] = [];
let currencyBefore: string | null = null;
let changedCurrency = false;

async function ensureTestCurrency() {
  const settings = await testPrisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
  currencyBefore = settings?.currencyCode ?? null;
  if (!currencyBefore) {
    await testPrisma.storeSettings.upsert({
      where: { id: "default" },
      create: { id: "default", storeName: "نَسَق", currencyCode: "EGP" },
      update: { currencyCode: "EGP" },
    });
    changedCurrency = true;
  }
}

describe("double-entry journal engine", () => {
  it("rejects unbalanced posting, posts balanced drafts, reverses once, and prevents duplicate source posting", async () => {
    const now = new Date();
    await ensureTestCurrency();
    await testPrisma.user.create({
      data: {
        id: actorId,
        name: "اختبار محرك القيود",
        email: `journal-engine-${suffix}@example.test`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        isActive: true,
      },
    });
    const actor = await testPrisma.user.findUniqueOrThrow({
      where: { id: actorId },
      select: { id: true, name: true, email: true, isActive: true },
    });

    const asset = await createChartAccount({
      code: `98${numericSuffix}`,
      name: "أصل اختبار القيود",
      type: "ASSET",
      parentId: "coa-1100",
      isGroup: false,
      description: null,
    }, actorId);
    createdAccountIds.push(asset.id);
    const equity = await createChartAccount({
      code: `97${numericSuffix}`,
      name: "حقوق ملكية اختبار القيود",
      type: "EQUITY",
      parentId: "coa-3000",
      isGroup: false,
      description: null,
    }, actorId);
    createdAccountIds.push(equity.id);

    const cashAccount = await testPrisma.financeCashAccount.findFirstOrThrow({ where: { type: "CASH", isActive: true, isDefault: true }, include: { chartAccount: { select: { id: true, code: true, name: true } } } });
    await expect(createJournalEntryDraft(parseJournalEntryDraftInput({
      entryDate: now.toISOString(),
      description: "رفض استخدام حساب الخزينة من قيد يدوي",
      lines: [
        { chartAccountId: cashAccount.chartAccount.id, debit: "1.00", credit: "0.00" },
        { chartAccountId: equity.id, debit: "0.00", credit: "1.00" },
      ],
    }), actorId)).rejects.toMatchObject({ code: "JOURNAL_CASH_ACCOUNT_REQUIRES_MOVEMENT" });

    // Simulate a legacy manual journal created before cash movements were enforced.
    const legacyCashJournal = await testPrisma.journalEntry.create({ data: {
      number: `J-LEGACY-${suffix.slice(0, 8).toUpperCase()}`,
      entryDate: now, description: "قيد خزينة يدوي قديم لاختبار منع العكس المباشر",
      status: "POSTED", sourceType: "MANUAL", currencyCode: (await testPrisma.storeSettings.findUniqueOrThrow({ where: { id: "default" }, select: { currencyCode: true } })).currencyCode ?? "EGP",
      totalDebit: "1.00", totalCredit: "1.00", createdByUserId: actorId, postedByUserId: actorId, postedAt: now,
      lines: { create: [
        { lineOrder: 1, chartAccountId: cashAccount.chartAccount.id, accountCodeSnapshot: cashAccount.chartAccount.code, accountNameSnapshot: cashAccount.chartAccount.name, debit: "1.00", credit: "0.00" },
        { lineOrder: 2, chartAccountId: equity.id, accountCodeSnapshot: equity.code, accountNameSnapshot: equity.name, debit: "0.00", credit: "1.00" },
      ] },
    } });
    createdJournalIds.push(legacyCashJournal.id);
    await expect(reverseJournalEntry(legacyCashJournal.id, "عكس قيد خزينة قديم", actorId))
      .rejects.toMatchObject({ code: "JOURNAL_CASH_ACCOUNT_REQUIRES_MOVEMENT" });

    const draftInput = parseJournalEntryDraftInput({
      entryDate: now.toISOString(),
      description: "اختبار قيد يدوي",
      reference: `MANUAL-${suffix.slice(0, 8)}`,
      lines: [
        { chartAccountId: asset.id, debit: "100.00", credit: "0.00", description: "مدين اختبار" },
        { chartAccountId: equity.id, debit: "0.00", credit: "90.00", description: "دائن اختبار" },
      ],
    });
    const draft = await createJournalEntryDraft(draftInput, actorId);
    createdJournalIds.push(draft.id);
    await expect(postJournalEntry(draft.id, actorId)).rejects.toMatchObject({ code: "JOURNAL_ENTRY_NOT_BALANCED" });

    const balancedDraft = await updateJournalEntryDraft(draft.id, parseJournalEntryDraftInput({
      ...draftInput,
      lines: [
        { chartAccountId: asset.id, debit: "100.00", credit: "0.00", description: "مدين اختبار" },
        { chartAccountId: equity.id, debit: "0.00", credit: "100.00", description: "دائن اختبار" },
      ],
    }), actorId);
    expect(balancedDraft).toMatchObject({ status: "DRAFT", totalDebit: "100.00", totalCredit: "100.00" });

    const posted = await postJournalEntry(draft.id, actorId);
    expect(posted).toMatchObject({ status: "POSTED", totalDebit: "100.00", totalCredit: "100.00" });
    expect(posted.lines.map((line) => ({
      lineOrder: line.lineOrder,
      chartAccountId: line.chartAccountId,
      accountCode: line.accountCode,
      accountName: line.accountName,
      debit: line.debit,
      credit: line.credit,
    }))).toEqual([
      { lineOrder: 1, chartAccountId: asset.id, accountCode: asset.code, accountName: asset.name, debit: "100.00", credit: "0.00" },
      { lineOrder: 2, chartAccountId: equity.id, accountCode: equity.code, accountName: equity.name, debit: "0.00", credit: "100.00" },
    ]);
    await expect(postJournalEntry(draft.id, actorId)).rejects.toMatchObject({ code: "JOURNAL_ENTRY_NOT_POSTABLE" });

    const reversed = await reverseJournalEntry(draft.id, "تصحيح اختبار القيد", actorId);
    createdJournalIds.push(reversed.reversal.id);
    expect(reversed.reversal).toMatchObject({
      status: "POSTED",
      sourceType: "REVERSAL",
      totalDebit: "100.00",
      totalCredit: "100.00",
      reversalOf: { id: draft.id, number: posted.number },
    });
    expect(reversed.reversal.lines[0]).toMatchObject({ debit: "0.00", credit: "100.00" });
    expect(await testPrisma.journalEntry.findUniqueOrThrow({ where: { id: draft.id }, select: { status: true } })).toEqual({ status: "REVERSED" });
    await expect(reverseJournalEntry(draft.id, "محاولة عكس ثانية", actorId)).rejects.toMatchObject({ code: "JOURNAL_ENTRY_NOT_REVERSIBLE" });

    const duplicateSourceId = `purchase-source-${suffix}`;
    const duplicatePosting = () => testPrisma.$transaction((tx) => createPostedJournalEntryTx(tx, actor, {
      sourceType: "PURCHASE_INVOICE",
      sourceId: duplicateSourceId,
      entryDate: now,
      description: "اختبار منع تكرار الترحيل",
      lines: [
        { chartAccountId: asset.id, debit: "50.00", credit: "0.00" },
        { chartAccountId: equity.id, debit: "0.00", credit: "50.00" },
      ],
    }));
    const sourceEntry = await duplicatePosting();
    createdJournalIds.push(sourceEntry.id);
    await expect(duplicatePosting()).rejects.toMatchObject({ code: "JOURNAL_SOURCE_ALREADY_POSTED" });
    await expect(reverseJournalEntry(sourceEntry.id, "محاولة عكس مستند آلي مباشرة", actorId))
      .rejects.toMatchObject({ code: "JOURNAL_ENTRY_NOT_REVERSIBLE" });
  });
});

// The test data is explicitly removed while production journals remain append-only.
afterAll(async () => {
    const reversalIds = await testPrisma.journalEntry.findMany({
      where: { id: { in: createdJournalIds }, sourceType: "REVERSAL" },
      select: { id: true },
    });
    const remainingIds = createdJournalIds.filter((id) => !reversalIds.some((entry) => entry.id === id));
    if (createdJournalIds.length) await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: { in: createdJournalIds } } });
    if (reversalIds.length) await testPrisma.journalEntry.deleteMany({ where: { id: { in: reversalIds.map((entry) => entry.id) } } });
    if (remainingIds.length) await testPrisma.journalEntry.deleteMany({ where: { id: { in: remainingIds } } });
    await testPrisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
    await testPrisma.chartAccount.deleteMany({ where: { id: { in: createdAccountIds } } });
    await testPrisma.user.deleteMany({ where: { id: actorId } });
  if (changedCurrency) await testPrisma.storeSettings.update({ where: { id: "default" }, data: { currencyCode: currencyBefore } });
});

import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  createChartAccount,
  finalizeOpeningBalances,
  getChartOfAccountsSetup,
  updateOpeningBalanceLine,
  updateSystemAccountMapping,
} from "../../src/modules/accounting/chart-of-accounts";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const actorId = `chart-account-test-${randomUUID()}`;
const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
const numericSuffix = BigInt(`0x${suffix}`).toString().slice(0, 6).padStart(6, "0");
const createdAccountIds: string[] = [];
let openingSetBaseline: {
  effectiveDate: Date;
  currencyCode: string | null;
  totalDebit: string;
  totalCredit: string;
} | null = null;
let shouldRestoreOpeningSet = false;
let createdOpeningJournalEntryId: string | null = null;

async function createActor() {
  const now = new Date();
  await testPrisma.user.create({
    data: {
      id: actorId,
      name: "اختبار دليل الحسابات",
      email: `chart-account-${suffix}@example.test`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      isActive: true,
    },
  });
}

describe("chart of accounts and opening balances", () => {
  it("seeds the account hierarchy and control mappings, then validates balanced opening balances", async () => {
    await createActor();
    const setup = await getChartOfAccountsSetup();
    expect(setup.accounts.map((account) => account.code)).toContain("1000");
    expect(setup.accounts.map((account) => account.code)).toContain("4100");
    expect(setup.mappings.map((mapping) => mapping.key).sort()).toEqual(["BANK", "CASH", "INVENTORY", "INVENTORY_TRANSIT", "SALES", "SUPPLIERS"]);

    const asset = await createChartAccount({
      code: `98${numericSuffix}`,
      name: "حساب أصل للاختبار",
      type: "ASSET",
      parentId: "coa-1100",
      isGroup: false,
      description: null,
    }, actorId);
    createdAccountIds.push(asset.id);
    await expect(updateSystemAccountMapping("CASH", asset.id, actorId))
      .rejects.toMatchObject({ code: "ACCOUNT_MAPPING_CASH_MANAGED_BY_CASH" });

    const equity = await createChartAccount({
      code: `97${numericSuffix}`,
      name: "حساب حقوق ملكية للاختبار",
      type: "EQUITY",
      parentId: "coa-3000",
      isGroup: false,
      description: null,
    }, actorId);
    createdAccountIds.push(equity.id);

    const settings = await testPrisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
    const openingSet = await testPrisma.openingBalanceSet.findUnique({ where: { id: "initial" } });
    const existingOpeningLines = await testPrisma.openingBalanceLine.count({ where: { openingBalanceSetId: "initial" } });
    // Never alter an opening-balance set that already contains business data or has been finalized.
    if (!openingSet || openingSet.status !== "DRAFT" || existingOpeningLines > 0) return;
    if (!settings?.currencyCode) {
      await expect(updateOpeningBalanceLine({ chartAccountId: asset.id, debit: "125.00", credit: "0.00", note: "أصل افتتاحي اختباري" }, actorId))
        .rejects.toMatchObject({ code: "OPENING_BALANCE_CURRENCY_MISSING" });
      return;
    }
    openingSetBaseline = {
      effectiveDate: openingSet.effectiveDate,
      currencyCode: openingSet.currencyCode,
      totalDebit: openingSet.totalDebit.toString(),
      totalCredit: openingSet.totalCredit.toString(),
    };
    shouldRestoreOpeningSet = true;

    await updateOpeningBalanceLine({ chartAccountId: asset.id, debit: "125.00", credit: "0.00", note: "أصل افتتاحي اختباري" }, actorId);
    let current = await getChartOfAccountsSetup();
    expect(current.openingBalance).toMatchObject({ totalDebit: "125.00", totalCredit: "0.00", status: "DRAFT" });

    await expect(finalizeOpeningBalances(actorId)).rejects.toMatchObject({ code: "OPENING_BALANCE_NOT_BALANCED" });
    await updateOpeningBalanceLine({ chartAccountId: equity.id, debit: "0.00", credit: "125.00", note: "مقابل افتتاحي اختباري" }, actorId);
    current = await getChartOfAccountsSetup();
    expect(current.openingBalance).toMatchObject({ totalDebit: "125.00", totalCredit: "125.00", status: "DRAFT", lineCount: 2 });
    expect(current.openingLines.map((line) => line.chartAccountId)).toEqual(expect.arrayContaining(createdAccountIds));

    await finalizeOpeningBalances(actorId);
    const openingJournal = await testPrisma.journalEntry.findUnique({ where: { sourceType_sourceId: { sourceType: "OPENING_BALANCE", sourceId: "initial" } }, select: { id: true } });
    createdOpeningJournalEntryId = openingJournal?.id ?? null;
    expect(createdOpeningJournalEntryId).toBeTruthy();
    current = await getChartOfAccountsSetup();
    expect(current.openingBalance).toMatchObject({ totalDebit: "125.00", totalCredit: "125.00", status: "FINALIZED" });
  });
});

afterAll(async () => {
  if (createdOpeningJournalEntryId) {
    await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: createdOpeningJournalEntryId } });
    await testPrisma.auditLog.deleteMany({ where: { entityType: "JOURNAL_ENTRY", entityId: createdOpeningJournalEntryId } });
    await testPrisma.journalEntry.deleteMany({ where: { id: createdOpeningJournalEntryId } });
  }
  await testPrisma.openingBalanceLine.deleteMany({ where: { chartAccountId: { in: createdAccountIds } } });
  if (shouldRestoreOpeningSet && openingSetBaseline) {
    await testPrisma.openingBalanceSet.update({
      where: { id: "initial" },
      data: {
        status: "DRAFT",
        effectiveDate: openingSetBaseline.effectiveDate,
        currencyCode: openingSetBaseline.currencyCode,
        totalDebit: openingSetBaseline.totalDebit,
        totalCredit: openingSetBaseline.totalCredit,
        finalizedAt: null,
        finalizedByUserId: null,
      },
    });
  }
  await testPrisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
  await testPrisma.chartAccount.deleteMany({ where: { id: { in: createdAccountIds } } });
  await testPrisma.user.deleteMany({ where: { id: actorId } });
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});

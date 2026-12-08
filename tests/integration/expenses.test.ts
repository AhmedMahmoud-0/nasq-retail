import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getCashManagementSetup, recordCashMovement } from "../../src/modules/accounting/cash-management";
import { createExpenseCategory, getExpenseAttachment, getExpenseManagementSetup, recordExpense, updateExpenseCategory } from "../../src/modules/accounting/expenses";
import { testPrisma } from "../helpers/auth.test-config";

const created = {
  actorId: "",
  accountIds: [] as string[],
  cashAccountIds: [] as string[],
  categoryIds: [] as string[],
  expenseIds: [] as string[],
  movementIds: [] as string[],
  journalEntryIds: [] as string[],
};

function numericAccountCode() {
  const digits = randomUUID().replace(/[^0-9]/g, "").slice(0, 11).padEnd(11, "7");
  return `9${digits}`;
}

async function createChartAccount(input: { groupId: string; type: "ASSET" | "EXPENSE" | "EQUITY"; name: string }) {
  const account = await testPrisma.chartAccount.create({
    data: {
      code: numericAccountCode(),
      name: input.name,
      type: input.type,
      normalSide:
        input.type === "ASSET" || input.type === "EXPENSE" ? "DEBIT" : "CREDIT",
      parentId: input.groupId,
      isGroup: false,
      isSystem: false,
      isActive: true,
    },
  });
  created.accountIds.push(account.id);
  return account;
}

async function createCashAccount(type: "CASH" | "BANK", chartAccountId: string) {
  const account = await testPrisma.financeCashAccount.create({
    data: {
      code: `EX${type === "CASH" ? "C" : "B"}${randomUUID().replaceAll("-", "").slice(0, 7).toUpperCase()}`,
      name: type === "CASH" ? "خزينة اختبار المصروفات" : "بنك اختبار المصروفات",
      type,
      chartAccountId,
      bankName: type === "BANK" ? "بنك الاختبار" : null,
      accountHolder: null,
      accountReference: null,
      isDefault: false,
      isActive: true,
      createdByUserId: created.actorId,
    },
  });
  created.cashAccountIds.push(account.id);
  return account;
}

async function cleanup() {
  if (created.movementIds.length) {
    await testPrisma.auditLog.deleteMany({ where: { entityType: "CASH_MOVEMENT", entityId: { in: created.movementIds } } });
    await testPrisma.cashMovement.deleteMany({ where: { id: { in: created.movementIds } } });
  }
  if (created.journalEntryIds.length) await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: { in: created.journalEntryIds } } });
  if (created.journalEntryIds.length) await testPrisma.auditLog.deleteMany({ where: { entityType: "JOURNAL_ENTRY", entityId: { in: created.journalEntryIds } } });
  if (created.journalEntryIds.length) await testPrisma.journalEntry.deleteMany({ where: { id: { in: created.journalEntryIds } } });
  if (created.expenseIds.length) await testPrisma.auditLog.deleteMany({ where: { entityType: "EXPENSE", entityId: { in: created.expenseIds } } });
  if (created.expenseIds.length) await testPrisma.expense.deleteMany({ where: { id: { in: created.expenseIds } } });
  if (created.categoryIds.length) await testPrisma.auditLog.deleteMany({ where: { entityType: "EXPENSE_CATEGORY", entityId: { in: created.categoryIds } } });
  if (created.categoryIds.length) await testPrisma.expenseCategory.deleteMany({ where: { id: { in: created.categoryIds } } });
  if (created.cashAccountIds.length) await testPrisma.financeCashAccount.deleteMany({ where: { id: { in: created.cashAccountIds } } });
  if (created.accountIds.length) await testPrisma.chartAccount.deleteMany({ where: { id: { in: created.accountIds } } });
  if (created.actorId) await testPrisma.user.deleteMany({ where: { id: created.actorId } });
}

afterAll(async () => { await cleanup(); });

describe("operating expenses", () => {
  it("records cash and bank expenses, posts balanced journal entries, stores attachments and updates ledger balances", async () => {
    const settings = await testPrisma.storeSettings.findUniqueOrThrow({ where: { id: "default" }, select: { currencyCode: true } });
    if (!settings.currencyCode) await testPrisma.storeSettings.update({ where: { id: "default" }, data: { currencyCode: "EGP" } });
    const [assetGroup, expenseGroup, equityGroup] = await Promise.all([
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "ASSET", isGroup: true, isActive: true }, select: { id: true } }),
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EXPENSE", isGroup: true, isActive: true }, select: { id: true } }),
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EQUITY", isGroup: true, isActive: true }, select: { id: true } }),
    ]);
    const [cashMethod, bankMethod] = await Promise.all([
      testPrisma.financePaymentMethod.findUniqueOrThrow({ where: { code: "CASH" } }),
      testPrisma.financePaymentMethod.findUniqueOrThrow({ where: { code: "BANK_TRANSFER" } }),
    ]);
    const actorId = `expense-test-${randomUUID()}`;
    created.actorId = actorId;
    const now = new Date();
    await testPrisma.user.create({ data: { id: actorId, name: "اختبار المصروفات", email: `${actorId}@example.test`, emailVerified: false, createdAt: now, updatedAt: now, isActive: true } });

    const cashChart = await createChartAccount({ groupId: assetGroup.id, type: "ASSET", name: "أصل خزينة اختبار المصروفات" });
    const bankChart = await createChartAccount({ groupId: assetGroup.id, type: "ASSET", name: "أصل بنك اختبار المصروفات" });
    const expenseChart = await createChartAccount({ groupId: expenseGroup.id, type: "EXPENSE", name: "مصروف تشغيلي اختبار" });
    const equityChart = await createChartAccount({ groupId: equityGroup.id, type: "EQUITY", name: "رأس مال تمويل اختبار المصروفات" });
    const cashAccount = await createCashAccount("CASH", cashChart.id);
    const bankAccount = await createCashAccount("BANK", bankChart.id);
    const cashFunding = await recordCashMovement({
      direction: "RECEIPT", financeCashAccountId: cashAccount.id, paymentMethodId: cashMethod.id,
      counterAccountId: equityChart.id, amount: "500.00", reference: `EXP-FUND-${randomUUID().slice(0, 6)}`,
      notes: "تمويل خزينة اختبار المصروفات", occurredAt: now.toISOString(),
    }, actorId);
    created.movementIds.push(cashFunding.id);
    created.journalEntryIds.push(cashFunding.journalEntry.id);
    const bankFunding = await recordCashMovement({
      direction: "RECEIPT", financeCashAccountId: bankAccount.id, paymentMethodId: cashMethod.id,
      counterAccountId: equityChart.id, amount: "200.00", reference: `EXP-FUND-${randomUUID().slice(0, 6)}`,
      notes: "تمويل بنك اختبار المصروفات", occurredAt: now.toISOString(),
    }, actorId);
    created.movementIds.push(bankFunding.id);
    created.journalEntryIds.push(bankFunding.journalEntry.id);

    const category = await createExpenseCategory({ code: `UTIL-${randomUUID().slice(0, 6).toUpperCase()}`, name: "مرافق واختبار", chartAccountId: expenseChart.id }, actorId);
    created.categoryIds.push(category.id);
    const pdf = new TextEncoder().encode("%PDF-1.7\nTest receipt content");
    const cashReference = `CASH-EXP-${randomUUID().slice(0, 8).toUpperCase()}`;
    const bankReference = `BANK-EXP-${randomUUID().slice(0, 8).toUpperCase()}`;
    const cashExpense = await recordExpense({
      categoryId: category.id, financeCashAccountId: cashAccount.id, paymentMethodId: cashMethod.id,
      amount: "125.50", occurredAt: now.toISOString(), reference: cashReference, notes: "مصروف نقدي للاختبار",
    }, actorId);
    created.expenseIds.push(cashExpense.id);
    created.movementIds.push(cashExpense.cashMovement!.id);
    created.journalEntryIds.push(cashExpense.cashMovement!.journalEntry.id);
    const bankExpense = await recordExpense({
      categoryId: category.id, financeCashAccountId: bankAccount.id, paymentMethodId: bankMethod.id,
      amount: "75.25", occurredAt: now.toISOString(), reference: bankReference, notes: "مصروف بنكي للاختبار",
    }, actorId, { data: pdf, mimeType: "application/pdf", fileName: "bank-receipt.pdf" });
    created.expenseIds.push(bankExpense.id);
    created.movementIds.push(bankExpense.cashMovement!.id);
    created.journalEntryIds.push(bankExpense.cashMovement!.journalEntry.id);

    for (const [expense, expectedAmount, expectedCashAccount] of [
      [cashExpense, "125.50", cashChart.id],
      [bankExpense, "75.25", bankChart.id],
    ] as const) {
      const journal = await testPrisma.journalEntry.findUniqueOrThrow({
        where: { sourceType_sourceId: { sourceType: "EXPENSE", sourceId: expense.id } },
        include: { lines: { orderBy: { lineOrder: "asc" } } },
      });
      expect(journal.status).toBe("POSTED");
      expect(journal.totalDebit.toFixed(2)).toBe(expectedAmount);
      expect(journal.totalCredit.toFixed(2)).toBe(expectedAmount);
      expect(journal.lines.map((line) => [line.chartAccountId, line.debit.toFixed(2), line.credit.toFixed(2)]))
        .toEqual([[expenseChart.id, expectedAmount, "0.00"], [expectedCashAccount, "0.00", expectedAmount]]);
      const movement = await testPrisma.cashMovement.findUniqueOrThrow({ where: { expenseId: expense.id } });
      expect(movement.sourceType).toBe("EXPENSE_PAYMENT");
      expect(movement.sourceId).toBe(expense.id);
      expect(movement.journalEntryId).toBe(journal.id);
    }

    const afterCash = await getCashManagementSetup();
    const expectedCashBalance = "374.50";
    const expectedBankBalance = "124.75";
    expect(afterCash.accounts.find((item) => item.id === cashAccount.id)?.balance).toBe(expectedCashBalance);
    expect(afterCash.accounts.find((item) => item.id === bankAccount.id)?.balance).toBe(expectedBankBalance);
    await expect(recordExpense({
      categoryId: category.id, financeCashAccountId: cashAccount.id, paymentMethodId: cashMethod.id,
      amount: (Number(expectedCashBalance) + 0.01).toFixed(2), occurredAt: now.toISOString(), reference: "OVER-BALANCE", notes: null,
    }, actorId)).rejects.toMatchObject({ code: "EXPENSE_INSUFFICIENT_BALANCE" });

    const attachment = await getExpenseAttachment(bankExpense.id);
    expect(attachment.mimeType).toBe("application/pdf");
    expect(new TextDecoder().decode(attachment.data.slice(0, 8))).toBe("%PDF-1.7");
    const setup = await getExpenseManagementSetup(bankReference);
    expect(setup.expenses.some((item) => item.id === bankExpense.id && item.attachment?.fileName === "bank-receipt.pdf")).toBe(true);

    const disabled = await updateExpenseCategory(category.id, { isActive: false }, actorId);
    expect(disabled.isActive).toBe(false);
    const historicalExpense = await testPrisma.expense.findUniqueOrThrow({ where: { id: cashExpense.id } });
    expect(historicalExpense.categoryNameSnapshot).toBe("مرافق واختبار");
  });
});

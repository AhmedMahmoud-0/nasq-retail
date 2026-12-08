import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createFinanceCashAccount, createFinancePaymentMethod, getCashManagementSetup, recordCashMovement, updateFinanceCashAccount } from "../../src/modules/accounting/cash-management";
import { testPrisma } from "../helpers/auth.test-config";

const createdIds: { movementIds: string[]; journalIds: string[]; actorId?: string; cashAccountId?: string; chartAccountId?: string; counterAccountId?: string; paymentMethodId?: string } = {
  movementIds: [], journalIds: [],
};

afterAll(async () => {
  if (createdIds.movementIds.length) await testPrisma.cashMovement.deleteMany({ where: { id: { in: createdIds.movementIds } } });
  if (createdIds.journalIds.length) await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: { in: createdIds.journalIds } } });
  if (createdIds.journalIds.length) await testPrisma.auditLog.deleteMany({ where: { entityType: "JOURNAL_ENTRY", entityId: { in: createdIds.journalIds } } });
  if (createdIds.journalIds.length) await testPrisma.journalEntry.deleteMany({ where: { id: { in: createdIds.journalIds } } });
  await testPrisma.auditLog.deleteMany({ where: { OR: [
    { entityType: "CASH_MOVEMENT", entityId: { in: createdIds.movementIds } },
    ...(createdIds.cashAccountId ? [{ entityType: "FINANCE_CASH_ACCOUNT", entityId: createdIds.cashAccountId }] : []),
    ...(createdIds.paymentMethodId ? [{ entityType: "FINANCE_PAYMENT_METHOD", entityId: createdIds.paymentMethodId }] : []),
  ] } });
  if (createdIds.cashAccountId) await testPrisma.financeCashAccount.deleteMany({ where: { id: createdIds.cashAccountId } });
  if (createdIds.paymentMethodId) await testPrisma.financePaymentMethod.deleteMany({ where: { id: createdIds.paymentMethodId } });
  if (createdIds.chartAccountId) await testPrisma.chartAccount.deleteMany({ where: { id: createdIds.chartAccountId } });
  if (createdIds.counterAccountId) await testPrisma.chartAccount.deleteMany({ where: { id: createdIds.counterAccountId } });
  if (createdIds.actorId) await testPrisma.user.deleteMany({ where: { id: createdIds.actorId } });
});

describe("cash management and posted money movements", () => {
  it("records receipts and payments against cash/bank accounts and derives balances from the journal", async () => {
    const settings = await testPrisma.storeSettings.findUniqueOrThrow({ where: { id: "default" }, select: { currencyCode: true } });
    if (!settings.currencyCode) await testPrisma.storeSettings.update({ where: { id: "default" }, data: { currencyCode: "EGP" } });
    const setup = await getCashManagementSetup();
    const method = setup.paymentMethods.find((item) => item.isActive && item.code === "CASH");
    const defaultCash = setup.accounts.find((item) => item.isActive && item.isDefault && item.type === "CASH");
    const expense = setup.chartAccounts.find((account) => account.type === "EXPENSE");
    const supplierControl = await testPrisma.accountSystemMapping.findUniqueOrThrow({ where: { key: "SUPPLIERS" }, select: { chartAccountId: true } });
    const assetGroup = await testPrisma.chartAccount.findFirst({ where: { type: "ASSET", isGroup: true }, select: { id: true } });
    const revenueGroup = await testPrisma.chartAccount.findFirst({ where: { type: "REVENUE", isGroup: true, isActive: true }, select: { id: true } });
    const controlMappings = await testPrisma.accountSystemMapping.findMany({ select: { chartAccountId: true } });
    if (!method || !expense || !assetGroup || !revenueGroup || !defaultCash) throw new Error("Cash management seed data or chart accounts are missing.");
    expect(setup.chartAccounts.some((account) => controlMappings.some((mapping) => mapping.chartAccountId === account.id))).toBe(false);

    const actorId = `cash-test-${randomUUID()}`;
    createdIds.actorId = actorId;
    const now = new Date();
    await testPrisma.user.create({ data: { id: actorId, name: "اختبار الخزينة", email: `${actorId}@example.test`, emailVerified: false, createdAt: now, updatedAt: now, isActive: true } });
    const chartAccount = await testPrisma.chartAccount.create({ data: {
      code: `9${randomUUID().replaceAll("-", "").slice(0, 11).split("").map((character) => (parseInt(character, 16) % 10).toString()).join("")}`,
      name: "حساب خزينة اختبار", type: "ASSET", normalSide: "DEBIT", parentId: assetGroup.id,
      isGroup: false, isSystem: false, isActive: true,
    } });
    createdIds.chartAccountId = chartAccount.id;
    const revenueAccount = await testPrisma.chartAccount.create({ data: {
      code: `8${randomUUID().replaceAll("-", "").slice(0, 11).split("").map((character) => (parseInt(character, 16) % 10).toString()).join("")}`,
      name: "إيراد اختبار حركة نقدية", type: "REVENUE", normalSide: "CREDIT", parentId: revenueGroup.id,
      isGroup: false, isSystem: false, isActive: true,
    } });
    createdIds.counterAccountId = revenueAccount.id;
    const cash = await createFinanceCashAccount({
      code: `TC${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`,
      name: "خزينة تكامل اختبار", type: "CASH", chartAccountId: chartAccount.id,
      bankName: null, accountHolder: null, accountReference: null, isDefault: false,
    }, actorId);
    createdIds.cashAccountId = cash.id;
    const customMethod = await createFinancePaymentMethod({
      code: `TEST_${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`,
      name: "طريقة دفع اختبار", requiresReference: true,
    }, actorId);
    createdIds.paymentMethodId = customMethod.id;
    const before = 0;
    await expect(recordCashMovement({
      direction: "PAYMENT", financeCashAccountId: cash.id, paymentMethodId: method.id,
      counterAccountId: expense.id, amount: "1.00", reference: `PM-${randomUUID().slice(0, 8)}`,
      notes: "اختبار منع تجاوز رصيد الخزينة", occurredAt: now.toISOString(),
    }, actorId)).rejects.toMatchObject({ code: "CASH_INSUFFICIENT_BALANCE" });
    await expect(recordCashMovement({
      direction: "RECEIPT", financeCashAccountId: cash.id, paymentMethodId: method.id,
      counterAccountId: supplierControl.chartAccountId, amount: "10.00", reference: `AP-${randomUUID().slice(0, 8)}`,
      notes: "منع تجاوز سجل الموردين", occurredAt: now.toISOString(),
    }, actorId)).rejects.toMatchObject({ code: "CASH_COUNTER_ACCOUNT_REQUIRES_SOURCE" });
    await expect(recordCashMovement({
      direction: "RECEIPT", financeCashAccountId: cash.id, paymentMethodId: customMethod.id,
      counterAccountId: revenueAccount.id, amount: "250.00", reference: null,
      notes: "اختبار مقبوضات دون مرجع", occurredAt: now.toISOString(),
    }, actorId)).rejects.toMatchObject({ code: "CASH_REFERENCE_REQUIRED" });
    const receipt = await recordCashMovement({
      direction: "RECEIPT", financeCashAccountId: cash.id, paymentMethodId: method.id,
      counterAccountId: revenueAccount.id, amount: "250.00", reference: `RC-${randomUUID().slice(0, 8)}`,
      notes: "اختبار مقبوضات", occurredAt: now.toISOString(),
    }, actorId);
    createdIds.movementIds.push(receipt.id);
    const receiptEntry = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "CASH_MOVEMENT", sourceId: receipt.id } }, include: { lines: true },
    });
    createdIds.journalIds.push(receiptEntry.id);
    expect(receipt.direction).toBe("RECEIPT");
    expect(receiptEntry.status).toBe("POSTED");
    expect(receiptEntry.totalDebit.toFixed(2)).toBe("250.00");
    expect(receiptEntry.totalCredit.toFixed(2)).toBe("250.00");
    expect(receiptEntry.lines.map((line) => [line.chartAccountId, line.debit.toFixed(2), line.credit.toFixed(2)]))
      .toEqual([[cash.chartAccount.id, "250.00", "0.00"], [revenueAccount.id, "0.00", "250.00"]]);

    const payment = await recordCashMovement({
      direction: "PAYMENT", financeCashAccountId: cash.id, paymentMethodId: method.id,
      counterAccountId: expense.id, amount: "40.00", reference: `PM-${randomUUID().slice(0, 8)}`,
      notes: "اختبار مدفوعات", occurredAt: now.toISOString(),
    }, actorId);
    createdIds.movementIds.push(payment.id);
    const paymentEntry = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "CASH_MOVEMENT", sourceId: payment.id } }, include: { lines: true },
    });
    createdIds.journalIds.push(paymentEntry.id);
    expect(payment.direction).toBe("PAYMENT");
    expect(paymentEntry.totalDebit.toFixed(2)).toBe("40.00");
    expect(paymentEntry.totalCredit.toFixed(2)).toBe("40.00");
    expect(paymentEntry.lines.map((line) => [line.chartAccountId, line.debit.toFixed(2), line.credit.toFixed(2)]))
      .toEqual([[expense.id, "40.00", "0.00"], [cash.chartAccount.id, "0.00", "40.00"]]);

    await expect(recordCashMovement({
      direction: "PAYMENT", financeCashAccountId: cash.id, paymentMethodId: method.id,
      counterAccountId: expense.id, amount: "211.00", reference: `PM-${randomUUID().slice(0, 8)}`,
      notes: "اختبار منع السحب بأكثر من الرصيد", occurredAt: now.toISOString(),
    }, actorId)).rejects.toMatchObject({ code: "CASH_INSUFFICIENT_BALANCE" });
    const after = await getCashManagementSetup();
    const updated = after.accounts.find((account) => account.id === cash.id);
    expect(Number(updated?.balance) - before).toBeCloseTo(210, 2);
    const movementRecords = await testPrisma.cashMovement.findMany({ where: { id: { in: createdIds.movementIds } }, select: { id: true, journalEntryId: true } });
    expect(movementRecords).toHaveLength(2);
    expect(movementRecords.every((item) => Boolean(item.journalEntryId))).toBe(true);
    await expect(updateFinanceCashAccount(cash.id, { isActive: false }, actorId))
      .rejects.toMatchObject({ code: "CASH_ACCOUNT_NON_ZERO_BALANCE" });
    const finalPayment = await recordCashMovement({
      direction: "PAYMENT", financeCashAccountId: cash.id, paymentMethodId: method.id,
      counterAccountId: expense.id, amount: "210.00", reference: `PM-${randomUUID().slice(0, 8)}`,
      notes: "تصفير رصيد خزينة الاختبار قبل التعطيل", occurredAt: now.toISOString(),
    }, actorId);
    createdIds.movementIds.push(finalPayment.id);
    const finalBalance = (await getCashManagementSetup()).accounts.find((account) => account.id === cash.id);
    expect(finalBalance?.balance).toBe("0.00");
    const finalEntry = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "CASH_MOVEMENT", sourceId: finalPayment.id } },
      select: { id: true },
    });
    createdIds.journalIds.push(finalEntry.id);
    await updateFinanceCashAccount(cash.id, { isDefault: true }, actorId);
    const mappedToTestCash = await testPrisma.accountSystemMapping.findUniqueOrThrow({ where: { key: "CASH" }, select: { chartAccountId: true } });
    expect(mappedToTestCash.chartAccountId).toBe(cash.chartAccount.id);
    const disabled = await updateFinanceCashAccount(cash.id, { isActive: false }, actorId);
    expect(disabled.defaultAccountId).toBe(defaultCash.id);
    const mappedBackToDefault = await testPrisma.accountSystemMapping.findUniqueOrThrow({ where: { key: "CASH" }, select: { chartAccountId: true } });
    expect(mappedBackToDefault.chartAccountId).toBe(defaultCash.chartAccount.id);
    const defaultsAfterDisable = await testPrisma.financeCashAccount.findMany({
      where: { type: "CASH", isDefault: true, isActive: true }, select: { id: true },
    });
    expect(defaultsAfterDisable.map((item) => item.id)).toEqual([defaultCash.id]);
  });
});

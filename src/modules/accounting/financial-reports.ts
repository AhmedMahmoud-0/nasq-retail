import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import {
  asDecimal,
  calculateCashClosingBalance,
  calculateInventoryLineValue,
  calculateProfitAndLoss,
  calculateSupplierBalance,
  money,
  quantity,
  splitBalance,
} from "./financial-report-calculations";
import type { FinancialReportQuery } from "./financial-reports-validation";

const POSTED_STATUSES = ["POSTED", "REVERSED"] as const;
type ReportDb = Prisma.TransactionClient;
type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
type NormalSide = "DEBIT" | "CREDIT";

function reportError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function emptyTotals() {
  return { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
}

function accountBalanceDto(netDebit: Prisma.Decimal) {
  const sides = splitBalance(netDebit);
  return { debit: money(sides.debit), credit: money(sides.credit) };
}

function accountNormalBalance(netDebit: Prisma.Decimal, normalSide: NormalSide) {
  return normalSide === "DEBIT" ? netDebit : netDebit.negated();
}

function isZero(value: Prisma.Decimal) {
  return value.isZero();
}

async function getCurrencyCode(prisma: ReportDb = getPrismaClient()) {
  const settings = await prisma.storeSettings.findUnique({
    where: { id: "default" },
    select: { currencyCode: true },
  });
  return settings?.currencyCode ?? null;
}

type LedgerReportWindow =
  | { before: Date; from?: never; toExclusive: Date }
  | { before?: never; from: Date; toExclusive: Date };

async function aggregateJournalLines(input: LedgerReportWindow & { chartAccountIds?: string[] }, prisma: ReportDb = getPrismaClient()) {
  if (input.chartAccountIds && input.chartAccountIds.length === 0) return [];

  return prisma.journalEntryLine.groupBy({
    by: ["chartAccountId"],
    where: {
      ...(input.chartAccountIds ? { chartAccountId: { in: input.chartAccountIds } } : {}),
      journalEntry: {
        status: { in: [...POSTED_STATUSES] },
        ...(input.before
          ? { entryDate: { lt: input.before } }
          : { entryDate: { gte: input.from!, lt: input.toExclusive } }),
      },
    },
    _sum: { debit: true, credit: true },
  });
}

function totalsMap(rows: Array<{
  chartAccountId: string;
  _sum: { debit: Prisma.Decimal | null; credit: Prisma.Decimal | null };
}>) {
  return new Map(rows.map((row) => [row.chartAccountId, {
    debit: row._sum.debit ?? new Prisma.Decimal(0),
    credit: row._sum.credit ?? new Prisma.Decimal(0),
  }]));
}

async function getAccounts(input?: { ids?: string[]; types?: AccountType[] }, prisma: ReportDb = getPrismaClient()) {
  return prisma.chartAccount.findMany({
    where: {
      isGroup: false,
      ...(input?.ids ? { id: { in: input.ids } } : {}),
      ...(input?.types ? { type: { in: input.types } } : {}),
    },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      normalSide: true,
      isActive: true,
    },
  });
}

async function getSystemMappedAccount(key: "INVENTORY" | "SUPPLIERS", prisma: ReportDb = getPrismaClient()) {
  const mapping = await prisma.accountSystemMapping.findUnique({
    where: { key },
    select: {
      chartAccount: {
        select: { id: true, code: true, name: true, normalSide: true, type: true, isActive: true, isGroup: true },
      },
    },
  });
  if (!mapping) return null;

  const expectedType = key === "INVENTORY" ? "ASSET" : "LIABILITY";
  if (!mapping.chartAccount.isActive || mapping.chartAccount.isGroup || mapping.chartAccount.type !== expectedType) {
    reportError(`ربط حساب النظام ${key} غير صالح. راجع دليل الحسابات قبل اعتماد التقرير.`, "FINANCIAL_REPORT_SYSTEM_ACCOUNT_INVALID", 409);
  }
  return mapping;
}

async function getLedgerBalanceAsOf(chartAccountId: string, asOfExclusive: Date, prisma: ReportDb = getPrismaClient()) {
  const totals = await prisma.journalEntryLine.aggregate({
    where: {
      chartAccountId,
      journalEntry: {
        status: { in: [...POSTED_STATUSES] },
        entryDate: { lt: asOfExclusive },
      },
    },
    _sum: { debit: true, credit: true },
  });
  return (totals._sum.debit ?? new Prisma.Decimal(0)).minus(totals._sum.credit ?? new Prisma.Decimal(0));
}

export async function getGeneralLedgerReport(query: FinancialReportQuery, prisma: ReportDb = getPrismaClient()) {
  const currencyCode = await getCurrencyCode(prisma);
  const accounts = await getAccounts(query.accountId ? { ids: [query.accountId] } : undefined, prisma);
  if (query.accountId && accounts.length === 0) {
    reportError("الحساب المحدد غير موجود أو غير قابل للترحيل.", "FINANCIAL_REPORT_ACCOUNT_NOT_FOUND", 404);
  }

  const accountIds = accounts.map((account) => account.id);
  const [openingRows, periodRows] = await Promise.all([
    aggregateJournalLines({ chartAccountIds: accountIds, before: query.from, toExclusive: query.toExclusive }, prisma),
    aggregateJournalLines({ chartAccountIds: accountIds, from: query.from, toExclusive: query.toExclusive }, prisma),
  ]);
  const openingByAccount = totalsMap(openingRows);
  const periodByAccount = totalsMap(periodRows);

  const accountSummaries = accounts.map((account) => {
    const opening = openingByAccount.get(account.id) ?? emptyTotals();
    const period = periodByAccount.get(account.id) ?? emptyTotals();
    const openingNet = opening.debit.minus(opening.credit);
    const periodNet = period.debit.minus(period.credit);
    const closingNet = openingNet.plus(periodNet);
    return {
      account: { id: account.id, code: account.code, name: account.name, type: account.type, normalSide: account.normalSide },
      openingBalance: accountBalanceDto(openingNet),
      periodDebit: money(period.debit),
      periodCredit: money(period.credit),
      closingBalance: accountBalanceDto(closingNet),
      closingNormalBalance: money(accountNormalBalance(closingNet, account.normalSide)),
    };
  });

  let details: Array<Record<string, unknown>> = [];
  if (query.accountId) {
    const lines = await prisma.journalEntryLine.findMany({
      where: {
        chartAccountId: query.accountId,
        journalEntry: {
          status: { in: [...POSTED_STATUSES] },
          entryDate: { gte: query.from, lt: query.toExclusive },
        },
      },
      orderBy: [
        { journalEntry: { entryDate: "asc" } },
        { journalEntry: { number: "asc" } },
        { lineOrder: "asc" },
      ],
      select: {
        id: true,
        lineOrder: true,
        accountCodeSnapshot: true,
        accountNameSnapshot: true,
        debit: true,
        credit: true,
        description: true,
        journalEntry: {
          select: {
            id: true,
            number: true,
            entryDate: true,
            description: true,
            reference: true,
            status: true,
            sourceType: true,
            currencyCode: true,
          },
        },
      },
    });

    const opening = openingByAccount.get(query.accountId) ?? emptyTotals();
    let runningNet = opening.debit.minus(opening.credit);
    details = lines.map((line) => {
      runningNet = runningNet.plus(line.debit).minus(line.credit);
      return {
        id: line.id,
        date: line.journalEntry.entryDate.toISOString(),
        journalEntryId: line.journalEntry.id,
        journalNumber: line.journalEntry.number,
        description: line.journalEntry.description,
        lineDescription: line.description,
        reference: line.journalEntry.reference,
        sourceType: line.journalEntry.sourceType,
        status: line.journalEntry.status,
        currencyCode: line.journalEntry.currencyCode,
        accountCode: line.accountCodeSnapshot,
        accountName: line.accountNameSnapshot,
        debit: money(line.debit),
        credit: money(line.credit),
        runningBalance: accountBalanceDto(runningNet),
      };
    });
  }

  const totals = accountSummaries.reduce((sum, row) => ({
    periodDebit: sum.periodDebit.plus(row.periodDebit),
    periodCredit: sum.periodCredit.plus(row.periodCredit),
  }), { periodDebit: new Prisma.Decimal(0), periodCredit: new Prisma.Decimal(0) });

  return {
    type: "general-ledger" as const,
    period: { from: query.fromDate, to: query.toDate },
    currencyCode,
    selectedAccountId: query.accountId,
    accounts: accountSummaries,
    entries: details,
    totals: { periodDebit: money(totals.periodDebit), periodCredit: money(totals.periodCredit) },
    entryDetailsLoaded: Boolean(query.accountId),
  };
}

export async function getTrialBalanceReport(query: FinancialReportQuery, prisma: ReportDb = getPrismaClient()) {
  const currencyCode = await getCurrencyCode(prisma);
  const accounts = await getAccounts(undefined, prisma);
  const ids = accounts.map((account) => account.id);
  const [openingRows, movementRows] = await Promise.all([
    aggregateJournalLines({ chartAccountIds: ids, before: query.from, toExclusive: query.toExclusive }, prisma),
    aggregateJournalLines({ chartAccountIds: ids, from: query.from, toExclusive: query.toExclusive }, prisma),
  ]);
  const openingByAccount = totalsMap(openingRows);
  const movementByAccount = totalsMap(movementRows);

  const rows = accounts.map((account) => {
    const opening = openingByAccount.get(account.id) ?? emptyTotals();
    const movement = movementByAccount.get(account.id) ?? emptyTotals();
    const openingNet = opening.debit.minus(opening.credit);
    const movementNet = movement.debit.minus(movement.credit);
    const closingNet = openingNet.plus(movementNet);
    const closing = splitBalance(closingNet);
    return {
      account: { id: account.id, code: account.code, name: account.name, type: account.type, normalSide: account.normalSide, isActive: account.isActive },
      openingBalance: accountBalanceDto(openingNet),
      periodDebit: money(movement.debit),
      periodCredit: money(movement.credit),
      closingDebit: money(closing.debit),
      closingCredit: money(closing.credit),
    };
  }).filter((row) => {
    const opening = asDecimal(row.openingBalance.debit).plus(row.openingBalance.credit);
    const closing = asDecimal(row.closingDebit).plus(row.closingCredit);
    return !opening.isZero() || !closing.isZero() || !asDecimal(row.periodDebit).isZero() || !asDecimal(row.periodCredit).isZero();
  });

  const totals = rows.reduce((sum, row) => ({
    openingDebit: sum.openingDebit.plus(row.openingBalance.debit),
    openingCredit: sum.openingCredit.plus(row.openingBalance.credit),
    periodDebit: sum.periodDebit.plus(row.periodDebit),
    periodCredit: sum.periodCredit.plus(row.periodCredit),
    closingDebit: sum.closingDebit.plus(row.closingDebit),
    closingCredit: sum.closingCredit.plus(row.closingCredit),
  }), {
    openingDebit: new Prisma.Decimal(0),
    openingCredit: new Prisma.Decimal(0),
    periodDebit: new Prisma.Decimal(0),
    periodCredit: new Prisma.Decimal(0),
    closingDebit: new Prisma.Decimal(0),
    closingCredit: new Prisma.Decimal(0),
  });

  return {
    type: "trial-balance" as const,
    period: { from: query.fromDate, to: query.toDate },
    currencyCode,
    rows,
    totals: {
      openingDebit: money(totals.openingDebit),
      openingCredit: money(totals.openingCredit),
      periodDebit: money(totals.periodDebit),
      periodCredit: money(totals.periodCredit),
      closingDebit: money(totals.closingDebit),
      closingCredit: money(totals.closingCredit),
    },
    difference: money(totals.closingDebit.minus(totals.closingCredit)),
    isBalanced: totals.closingDebit.equals(totals.closingCredit),
  };
}

export async function getProfitLossReport(query: FinancialReportQuery, prisma: ReportDb = getPrismaClient()) {
  const currencyCode = await getCurrencyCode(prisma);
  const accounts = await getAccounts({ types: ["REVENUE", "EXPENSE"] }, prisma);
  const ids = accounts.map((account) => account.id);
  const movementRows = await aggregateJournalLines({ chartAccountIds: ids, from: query.from, toExclusive: query.toExclusive }, prisma);
  const movementByAccount = totalsMap(movementRows);

  const revenueAccounts: Array<{ id: string; code: string; name: string; amount: string }> = [];
  const expenseAccounts: Array<{ id: string; code: string; name: string; amount: string }> = [];
  let revenueCredit = new Prisma.Decimal(0);
  let revenueDebit = new Prisma.Decimal(0);
  let expenseDebit = new Prisma.Decimal(0);
  let expenseCredit = new Prisma.Decimal(0);

  for (const account of accounts) {
    const movement = movementByAccount.get(account.id) ?? emptyTotals();
    if (account.type === "REVENUE") {
      const amount = movement.credit.minus(movement.debit);
      revenueCredit = revenueCredit.plus(movement.credit);
      revenueDebit = revenueDebit.plus(movement.debit);
      if (!isZero(amount)) revenueAccounts.push({ id: account.id, code: account.code, name: account.name, amount: money(amount) });
    } else {
      const amount = movement.debit.minus(movement.credit);
      expenseDebit = expenseDebit.plus(movement.debit);
      expenseCredit = expenseCredit.plus(movement.credit);
      if (!isZero(amount)) expenseAccounts.push({ id: account.id, code: account.code, name: account.name, amount: money(amount) });
    }
  }

  const totals = calculateProfitAndLoss({ revenueCredit, revenueDebit, expenseDebit, expenseCredit });
  return {
    type: "profit-loss" as const,
    period: { from: query.fromDate, to: query.toDate },
    currencyCode,
    revenueAccounts,
    expenseAccounts,
    totals: {
      revenue: money(totals.revenue),
      expenses: money(totals.expenses),
      netResult: money(totals.netResult),
    },
    classification: {
      cogsSeparated: false,
      note: "يتم تجميع حسابات المصروفات حسب دليل الحسابات الحالي؛ لا يوجد حتى الآن ربط مستقل لتكلفة البضاعة المباعة قبل تنفيذ ترحيل مبيعات POS والمتجر.",
    },
  };
}

export async function getCashFlowReport(query: FinancialReportQuery, prisma: ReportDb = getPrismaClient()) {
  const currencyCode = await getCurrencyCode(prisma);
  const accounts = await prisma.financeCashAccount.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      isActive: true,
      chartAccountId: true,
      chartAccount: { select: { code: true, name: true } },
    },
  });
  const chartAccountIds = accounts.map((account) => account.chartAccountId);
  const [openingRows, closingRows, movements] = await Promise.all([
    aggregateJournalLines({ chartAccountIds, before: query.from, toExclusive: query.toExclusive }, prisma),
    aggregateJournalLines({ chartAccountIds, toExclusive: query.toExclusive, before: query.toExclusive }, prisma),
    prisma.cashMovement.findMany({
      where: { occurredAt: { gte: query.from, lt: query.toExclusive } },
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        number: true,
        direction: true,
        sourceType: true,
        amount: true,
        currencyCode: true,
        occurredAt: true,
        reference: true,
        financeCashAccountId: true,
        financeCashAccount: { select: { name: true, type: true, chartAccountId: true } },
        journalEntry: { select: { id: true, number: true, status: true } },
      },
    }),
  ]);
  const openingByAccount = totalsMap(openingRows);
  const closingByAccount = totalsMap(closingRows);
  const movementByCashAccount = new Map<string, { receipts: Prisma.Decimal; payments: Prisma.Decimal }>();
  const movementRows = movements.map((movement) => {
    const current = movementByCashAccount.get(movement.financeCashAccountId) ?? {
      receipts: new Prisma.Decimal(0),
      payments: new Prisma.Decimal(0),
    };
    if (movement.direction === "RECEIPT") current.receipts = current.receipts.plus(movement.amount);
    else current.payments = current.payments.plus(movement.amount);
    movementByCashAccount.set(movement.financeCashAccountId, current);
    return {
      id: movement.id,
      number: movement.number,
      date: movement.occurredAt.toISOString(),
      direction: movement.direction,
      sourceType: movement.sourceType,
      amount: money(movement.amount),
      currencyCode: movement.currencyCode,
      reference: movement.reference,
      cashAccountName: movement.financeCashAccount.name,
      cashAccountType: movement.financeCashAccount.type,
      chartAccountId: movement.financeCashAccount.chartAccountId,
      journalEntry: movement.journalEntry,
    };
  });

  let openingTotal = new Prisma.Decimal(0);
  let receiptsTotal = new Prisma.Decimal(0);
  let paymentsTotal = new Prisma.Decimal(0);
  let ledgerClosingTotal = new Prisma.Decimal(0);

  const accountRows = accounts.map((account) => {
    const openingTotals = openingByAccount.get(account.chartAccountId) ?? emptyTotals();
    const closingTotals = closingByAccount.get(account.chartAccountId) ?? emptyTotals();
    const opening = openingTotals.debit.minus(openingTotals.credit);
    const ledgerClosing = closingTotals.debit.minus(closingTotals.credit);
    const movement = movementByCashAccount.get(account.id) ?? { receipts: new Prisma.Decimal(0), payments: new Prisma.Decimal(0) };
    const calculatedClosing = calculateCashClosingBalance({
      openingBalance: opening,
      receipts: movement.receipts,
      payments: movement.payments,
    });
    const difference = ledgerClosing.minus(calculatedClosing);
    openingTotal = openingTotal.plus(opening);
    receiptsTotal = receiptsTotal.plus(movement.receipts);
    paymentsTotal = paymentsTotal.plus(movement.payments);
    ledgerClosingTotal = ledgerClosingTotal.plus(ledgerClosing);
    return {
      id: account.id,
      code: account.code,
      name: account.name,
      type: account.type,
      isActive: account.isActive,
      chartAccount: account.chartAccount,
      openingBalance: money(opening),
      receipts: money(movement.receipts),
      payments: money(movement.payments),
      netMovement: money(movement.receipts.minus(movement.payments)),
      calculatedClosingBalance: money(calculatedClosing),
      ledgerClosingBalance: money(ledgerClosing),
      reconciliationDifference: money(difference),
      isReconciled: difference.isZero(),
    };
  });

  return {
    type: "cash-flow" as const,
    period: { from: query.fromDate, to: query.toDate },
    currencyCode,
    accounts: accountRows,
    movements: movementRows,
    totals: {
      openingBalance: money(openingTotal),
      receipts: money(receiptsTotal),
      payments: money(paymentsTotal),
      netMovement: money(receiptsTotal.minus(paymentsTotal)),
      calculatedClosingBalance: money(calculateCashClosingBalance({ openingBalance: openingTotal, receipts: receiptsTotal, payments: paymentsTotal })),
      ledgerClosingBalance: money(ledgerClosingTotal),
      reconciliationDifference: money(ledgerClosingTotal.minus(calculateCashClosingBalance({ openingBalance: openingTotal, receipts: receiptsTotal, payments: paymentsTotal }))),
    },
    reconciled: accountRows.every((row) => row.isReconciled),
  };
}

async function aggregateSupplierLedger(input: LedgerReportWindow, prisma: ReportDb = getPrismaClient()) {
  return prisma.supplierLedgerEntry.groupBy({
    by: ["supplierId", "entryType"],
    where: "before" in input
      ? { occurredAt: { lt: input.before } }
      : { occurredAt: { gte: input.from!, lt: input.toExclusive } },
    _sum: { amount: true },
  });
}

function supplierLedgerMap(rows: Array<{
  supplierId: string;
  entryType: "INVOICE" | "PAYMENT";
  _sum: { amount: Prisma.Decimal | null };
}>) {
  const map = new Map<string, { invoices: Prisma.Decimal; payments: Prisma.Decimal }>();
  for (const row of rows) {
    const current = map.get(row.supplierId) ?? { invoices: new Prisma.Decimal(0), payments: new Prisma.Decimal(0) };
    if (row.entryType === "INVOICE") current.invoices = current.invoices.plus(row._sum.amount ?? 0);
    else current.payments = current.payments.plus(row._sum.amount ?? 0);
    map.set(row.supplierId, current);
  }
  return map;
}

export async function getSupplierBalancesReport(query: FinancialReportQuery, prisma: ReportDb = getPrismaClient()) {
  const currencyCode = await getCurrencyCode(prisma);
  const [suppliers, openingRows, periodRows, supplierMapping] = await Promise.all([
    prisma.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, code: true, name: true, isActive: true } }),
    aggregateSupplierLedger({ before: query.from, toExclusive: query.toExclusive }, prisma),
    aggregateSupplierLedger({ from: query.from, toExclusive: query.toExclusive }, prisma),
    getSystemMappedAccount("SUPPLIERS", prisma),
  ]);
  const openingBySupplier = supplierLedgerMap(openingRows);
  const periodBySupplier = supplierLedgerMap(periodRows);

  let openingTotal = new Prisma.Decimal(0);
  let invoiceTotal = new Prisma.Decimal(0);
  let paymentTotal = new Prisma.Decimal(0);
  let closingTotal = new Prisma.Decimal(0);

  const rows = suppliers.map((supplier) => {
    const opening = openingBySupplier.get(supplier.id) ?? { invoices: new Prisma.Decimal(0), payments: new Prisma.Decimal(0) };
    const period = periodBySupplier.get(supplier.id) ?? { invoices: new Prisma.Decimal(0), payments: new Prisma.Decimal(0) };
    const openingBalance = calculateSupplierBalance({ invoiceTotal: opening.invoices, paymentTotal: opening.payments });
    const closingBalance = calculateSupplierBalance({
      invoiceTotal: opening.invoices.plus(period.invoices),
      paymentTotal: opening.payments.plus(period.payments),
    });
    openingTotal = openingTotal.plus(openingBalance);
    invoiceTotal = invoiceTotal.plus(period.invoices);
    paymentTotal = paymentTotal.plus(period.payments);
    closingTotal = closingTotal.plus(closingBalance);
    return {
      supplier,
      openingBalance: money(openingBalance),
      invoices: money(period.invoices),
      payments: money(period.payments),
      closingBalance: money(closingBalance),
    };
  });

  let controlAccountReconciliation: Record<string, unknown> | null = null;
  if (supplierMapping) {
    const controlNet = await getLedgerBalanceAsOf(supplierMapping.chartAccount.id, query.toExclusive, prisma);
    const controlNormalBalance = accountNormalBalance(controlNet, supplierMapping.chartAccount.normalSide);
    const difference = controlNormalBalance.minus(closingTotal);
    controlAccountReconciliation = {
      account: supplierMapping.chartAccount,
      controlAccountBalance: money(controlNormalBalance),
      supplierSubledgerBalance: money(closingTotal),
      difference: money(difference),
      isReconciled: difference.isZero(),
    };
  }

  return {
    type: "supplier-balances" as const,
    period: { from: query.fromDate, to: query.toDate },
    currencyCode,
    rows,
    totals: {
      openingBalance: money(openingTotal),
      invoices: money(invoiceTotal),
      payments: money(paymentTotal),
      closingBalance: money(closingTotal),
    },
    controlAccountReconciliation,
  };
}

export async function getInventoryValuationReport(prisma: ReportDb = getPrismaClient()) {
  const asOf = new Date();
  const currencyCode = await getCurrencyCode(prisma);
  const [balances, inventoryMapping] = await Promise.all([
    prisma.inventoryBalance.findMany({
      where: { onHand: { gt: 0 } },
      orderBy: [{ warehouse: { name: "asc" } }, { variant: { sku: "asc" } }],
      select: {
        id: true,
        onHand: true,
        reserved: true,
        movingAverageUnitCost: true,
        warehouse: { select: { id: true, code: true, name: true } },
        variant: { select: { id: true, sku: true, product: { select: { name: true } } } },
      },
    }),
    getSystemMappedAccount("INVENTORY", prisma),
  ]);

  let totalOnHand = new Prisma.Decimal(0);
  let totalReserved = new Prisma.Decimal(0);
  let knownValue = new Prisma.Decimal(0);
  let unvaluedQuantity = new Prisma.Decimal(0);
  let unvaluedItems = 0;
  const byWarehouse = new Map<string, {
    warehouse: { id: string; code: string; name: string };
    quantity: Prisma.Decimal;
    knownValue: Prisma.Decimal;
    unvaluedQuantity: Prisma.Decimal;
    unvaluedItems: number;
  }>();

  const rows = balances.map((balance) => {
    const lineValue = calculateInventoryLineValue({
      onHand: balance.onHand,
      movingAverageUnitCost: balance.movingAverageUnitCost,
    });
    totalOnHand = totalOnHand.plus(balance.onHand);
    totalReserved = totalReserved.plus(balance.reserved);
    const warehouse = byWarehouse.get(balance.warehouse.id) ?? {
      warehouse: balance.warehouse,
      quantity: new Prisma.Decimal(0),
      knownValue: new Prisma.Decimal(0),
      unvaluedQuantity: new Prisma.Decimal(0),
      unvaluedItems: 0,
    };
    warehouse.quantity = warehouse.quantity.plus(balance.onHand);
    if (lineValue === null) {
      unvaluedQuantity = unvaluedQuantity.plus(balance.onHand);
      unvaluedItems += 1;
      warehouse.unvaluedQuantity = warehouse.unvaluedQuantity.plus(balance.onHand);
      warehouse.unvaluedItems += 1;
    } else {
      knownValue = knownValue.plus(lineValue);
      warehouse.knownValue = warehouse.knownValue.plus(lineValue);
    }
    byWarehouse.set(balance.warehouse.id, warehouse);
    return {
      id: balance.id,
      warehouse: balance.warehouse,
      productName: balance.variant.product.name,
      variantId: balance.variant.id,
      sku: balance.variant.sku,
      onHand: quantity(balance.onHand),
      reserved: quantity(balance.reserved),
      available: quantity(balance.onHand.minus(balance.reserved)),
      movingAverageUnitCost: balance.movingAverageUnitCost?.toFixed(4) ?? null,
      inventoryValue: lineValue === null ? null : money(lineValue),
      valuationStatus: lineValue === null ? "UNVALUED" as const : "VALUED" as const,
    };
  });

  let ledgerValue: Prisma.Decimal | null = null;
  let ledgerDifference: Prisma.Decimal | null = null;
  if (inventoryMapping) {
    const ledgerNet = await getLedgerBalanceAsOf(inventoryMapping.chartAccount.id, asOf, prisma);
    ledgerValue = accountNormalBalance(ledgerNet, inventoryMapping.chartAccount.normalSide);
    if (unvaluedItems === 0) ledgerDifference = ledgerValue.minus(knownValue);
  }

  const warehouseRows = [...byWarehouse.values()].map((row) => ({
    warehouse: row.warehouse,
    quantity: quantity(row.quantity),
    knownValue: money(row.knownValue),
    unvaluedQuantity: quantity(row.unvaluedQuantity),
    unvaluedItems: row.unvaluedItems,
    isFullyValued: row.unvaluedItems === 0,
  }));

  return {
    type: "inventory-valuation" as const,
    asOf: asOf.toISOString(),
    currencyCode,
    rows,
    warehouses: warehouseRows,
    totals: {
      onHand: quantity(totalOnHand),
      reserved: quantity(totalReserved),
      available: quantity(totalOnHand.minus(totalReserved)),
      knownValue: money(knownValue),
      totalValue: unvaluedItems === 0 ? money(knownValue) : null,
      unvaluedQuantity: quantity(unvaluedQuantity),
      unvaluedItems,
      isFullyValued: unvaluedItems === 0,
    },
    accountingReconciliation: inventoryMapping ? {
      account: inventoryMapping.chartAccount,
      ledgerBalance: money(ledgerValue ?? 0),
      operationalValue: unvaluedItems === 0 ? money(knownValue) : null,
      difference: ledgerDifference === null ? null : money(ledgerDifference),
      isReconciled: ledgerDifference?.isZero() ?? false,
    } : null,
  };
}

export async function getFinancialReport(query: FinancialReportQuery, prisma: ReportDb = getPrismaClient()) {
  switch (query.type) {
    case "general-ledger": return getGeneralLedgerReport(query, prisma);
    case "trial-balance": return getTrialBalanceReport(query, prisma);
    case "profit-loss": return getProfitLossReport(query, prisma);
    case "cash-flow": return getCashFlowReport(query, prisma);
    case "supplier-balances": return getSupplierBalancesReport(query, prisma);
    case "inventory-valuation": return getInventoryValuationReport(prisma);
    default: return reportError("نوع التقرير غير مدعوم.", "FINANCIAL_REPORT_TYPE_UNSUPPORTED", 400);
  }
}

export const FINANCIAL_REPORT_LIMITATIONS = {
  customerBalances: {
    available: false,
    dependency: "تحتاج إلى وحدة العملاء ودفتر أرصدة العملاء وربط المبيعات بالذمم المدينة؛ هذه البيانات غير موجودة في المخطط الحالي.",
  },
  cogsBreakdown: {
    available: false,
    dependency: "يحتاج إلى ترحيل تكلفة البيع وربط حساب تكلفة البضاعة المباعة بمبيعات POS والمتجر؛ مصدر البيع والترحيل غير موجودين قبل المرحلتين 5 و6.",
  },
  historicalInventoryValuation: {
    available: false,
    currentSnapshotAvailable: true,
    dependency: "المتاح حاليًا تقييم لقطة المخزون الراهنة من InventoryBalance والمتوسط المرجح؛ لا يوجد سجل تقييم تاريخي يومي معتمد لإعادة بناء القيمة في تاريخ سابق.",
  },
} as const;

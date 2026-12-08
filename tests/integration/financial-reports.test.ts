import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Prisma } from "../../src/generated/prisma/client";
import { getGeneralLedgerReport, getProfitLossReport, getSupplierBalancesReport, getTrialBalanceReport } from "../../src/modules/accounting/financial-reports";
import { parseFinancialReportQuery } from "../../src/modules/accounting/financial-reports-validation";
import { testPrisma } from "../helpers/auth.test-config";

const suffix = randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase();
const rollbackFixtures = new Error("ROLLBACK_FINANCIAL_REPORT_TEST_FIXTURES");

function numericAccountCode() {
  const digits = randomUUID().replace(/[^0-9]/g, "").slice(0, 11).padEnd(11, "7");
  return `9${digits}`;
}

function getIsolatedReportDate() {
  // Each run uses its own future reporting day so prior append-only test fixtures
  // cannot be included in this run's P&L or supplier subledger period.
  const seed = Number.parseInt(suffix.slice(0, 8), 16);
  const year = 2090 + (seed % 100);
  const month = Math.floor(seed / 100) % 12;
  const day = (Math.floor(seed / 1200) % 27) + 1;
  const periodDate = new Date(Date.UTC(year, month, day));
  const openingDate = new Date(periodDate);
  openingDate.setUTCDate(openingDate.getUTCDate() - 1);
  return {
    from: periodDate.toISOString().slice(0, 10),
    to: periodDate.toISOString().slice(0, 10),
    openingDate: openingDate.toISOString().slice(0, 10),
  };
}

async function createChartAccount(tx: Prisma.TransactionClient, input: {
  groupId: string;
  type: "ASSET" | "EQUITY" | "REVENUE" | "EXPENSE";
  name: string;
}) {
  return tx.chartAccount.create({
    data: {
      code: numericAccountCode(),
      name: input.name,
      type: input.type,
      normalSide: input.type === "ASSET" || input.type === "EXPENSE" ? "DEBIT" : "CREDIT",
      parentId: input.groupId,
      isGroup: false,
      isSystem: false,
      isActive: true,
    },
  });
}

async function createPostedEntry(tx: Prisma.TransactionClient, input: {
  suffix: string;
  actorUserId: string;
  sourceType: "OPENING_BALANCE" | "EXPENSE" | "CASH_MOVEMENT";
  date: string;
  debitAccount: { id: string; code: string; name: string };
  creditAccount: { id: string; code: string; name: string };
  amount: string;
}) {
  const postedAt = new Date();
  return tx.journalEntry.create({
    data: {
      number: `JE-REPORT-${input.suffix}`,
      entryDate: new Date(`${input.date}T12:00:00.000Z`),
      description: `قيد اختبار التقارير ${input.suffix}`,
      status: "POSTED",
      createdByUserId: input.actorUserId,
      postedByUserId: input.actorUserId,
      postedAt,
      sourceType: input.sourceType,
      sourceId: `REPORT-${input.suffix}-${randomUUID()}`,
      currencyCode: "EGP",
      totalDebit: input.amount,
      totalCredit: input.amount,
      lines: {
        create: [
          {
            lineOrder: 1,
            chartAccountId: input.debitAccount.id,
            accountCodeSnapshot: input.debitAccount.code,
            accountNameSnapshot: input.debitAccount.name,
            debit: input.amount,
            credit: "0.00",
          },
          {
            lineOrder: 2,
            chartAccountId: input.creditAccount.id,
            accountCodeSnapshot: input.creditAccount.code,
            accountNameSnapshot: input.creditAccount.name,
            debit: "0.00",
            credit: input.amount,
          },
        ],
      },
    },
    select: { id: true },
  });
}

describe("financial reports", () => {
  it("reconciles the general ledger, trial balance, profit and loss, and supplier subledger with source records", async () => {
    // Run all fixture writes and report reads in one transaction. Throwing the
    // private sentinel after the assertions rolls back even append-only supplier
    // ledger fixtures without deleting or bypassing the production guard.
    try {
      await testPrisma.$transaction(async (tx) => {
      const [assetGroup, equityGroup, revenueGroup, expenseGroup] = await Promise.all([
        tx.chartAccount.findFirstOrThrow({ where: { type: "ASSET", isGroup: true, isActive: true }, select: { id: true } }),
        tx.chartAccount.findFirstOrThrow({ where: { type: "EQUITY", isGroup: true, isActive: true }, select: { id: true } }),
        tx.chartAccount.findFirstOrThrow({ where: { type: "REVENUE", isGroup: true, isActive: true }, select: { id: true } }),
        tx.chartAccount.findFirstOrThrow({ where: { type: "EXPENSE", isGroup: true, isActive: true }, select: { id: true } }),
      ]);

      const [asset, equity, revenue, expense] = await Promise.all([
        createChartAccount(tx, { groupId: assetGroup.id, type: "ASSET", name: `أصل اختبار التقارير ${suffix}` }),
        createChartAccount(tx, { groupId: equityGroup.id, type: "EQUITY", name: `حقوق ملكية اختبار التقارير ${suffix}` }),
        createChartAccount(tx, { groupId: revenueGroup.id, type: "REVENUE", name: `إيراد اختبار التقارير ${suffix}` }),
        createChartAccount(tx, { groupId: expenseGroup.id, type: "EXPENSE", name: `مصروف اختبار التقارير ${suffix}` }),
      ]);

      const actorId = `financial-reports-${suffix.toLowerCase()}`;
      const actorNow = new Date();
      const actor = await tx.user.create({
        data: {
          id: actorId,
          name: "اختبار التقارير المالية",
          email: `financial-reports-${suffix.toLowerCase()}@example.test`,
          emailVerified: false,
          createdAt: actorNow,
          updatedAt: actorNow,
          isActive: true,
        },
        select: { id: true },
      });

      const period = getIsolatedReportDate();
      await createPostedEntry(tx, {
        suffix: `${suffix}-OPEN`, sourceType: "OPENING_BALANCE", date: period.openingDate,
        actorUserId: actor.id, debitAccount: asset, creditAccount: equity, amount: "300.00",
      });
      await createPostedEntry(tx, {
        suffix: `${suffix}-EXP`, sourceType: "EXPENSE", date: period.from,
        actorUserId: actor.id, debitAccount: expense, creditAccount: asset, amount: "50.00",
      });
      await createPostedEntry(tx, {
        suffix: `${suffix}-REV`, sourceType: "CASH_MOVEMENT", date: period.from,
        actorUserId: actor.id, debitAccount: asset, creditAccount: revenue, amount: "250.00",
      });

      const supplierCode = `RPT-${suffix}`;
      const supplier = await tx.supplier.create({
        data: { code: supplierCode, name: `مورد اختبار التقارير ${suffix}` },
        select: { id: true, code: true, name: true, isActive: true },
      });
      await tx.supplierLedgerEntry.create({
        data: {
          supplierId: supplier.id, entryType: "INVOICE", amount: "600.00",
          reference: `RPT-INV-${suffix}`, sourceType: "REPORT_TEST", sourceId: `RPT-INV-${suffix}`,
          occurredAt: new Date(`${period.from}T12:00:00.000Z`),
        }, select: { id: true },
      });
      await tx.supplierLedgerEntry.create({
        data: {
          supplierId: supplier.id, entryType: "PAYMENT", amount: "200.00",
          reference: `RPT-PAY-${suffix}`, sourceType: "REPORT_TEST", sourceId: `RPT-PAY-${suffix}`,
          occurredAt: new Date(`${period.from}T13:00:00.000Z`),
        }, select: { id: true },
      });

      const trialQuery = parseFinancialReportQuery(new URLSearchParams(`type=trial-balance&from=${period.from}&to=${period.to}`));
      const pnlQuery = parseFinancialReportQuery(new URLSearchParams(`type=profit-loss&from=${period.from}&to=${period.to}`));
      const ledgerQuery = parseFinancialReportQuery(new URLSearchParams(`type=general-ledger&from=${period.from}&to=${period.to}&accountId=${asset.id}`));
      const supplierQuery = parseFinancialReportQuery(new URLSearchParams(`type=supplier-balances&from=${period.from}&to=${period.to}`));

      const [trialBalance, profitLoss, ledger, supplierBalances] = await Promise.all([
        getTrialBalanceReport(trialQuery, tx),
        getProfitLossReport(pnlQuery, tx),
        getGeneralLedgerReport(ledgerQuery, tx),
        getSupplierBalancesReport(supplierQuery, tx),
      ]);

      expect(trialBalance.totals.closingDebit).toBe(trialBalance.totals.closingCredit);
      expect(trialBalance.isBalanced).toBe(true);
      expect(profitLoss.totals).toEqual({ revenue: "250.00", expenses: "50.00", netResult: "200.00" });
      expect(ledger.accounts[0]?.openingBalance.debit).toBe("300.00");
      expect(ledger.entries).toHaveLength(2);
      expect(ledger.accounts[0]?.closingBalance.debit).toBe("500.00");
      const supplierRow = supplierBalances.rows.find((row) => row.supplier.id === supplier.id);
      expect(supplierRow?.invoices).toBe("600.00");
      expect(supplierRow?.payments).toBe("200.00");
      expect(supplierRow?.closingBalance).toBe("400.00");

      throw rollbackFixtures;
      }, { timeout: 15000 });
    } catch (error) {
      if (error !== rollbackFixtures) throw error;
    }

    // Verify that the rollback did not leave fixtures in the shared test DB.
    expect(await testPrisma.supplier.count({ where: { code: `RPT-${suffix}` } })).toBe(0);
    expect(await testPrisma.journalEntry.count({ where: { number: { startsWith: `JE-REPORT-${suffix}` } } })).toBe(0);
    expect(await testPrisma.supplierLedgerEntry.count({
      where: { sourceType: "REPORT_TEST", sourceId: { in: [`RPT-INV-${suffix}`, `RPT-PAY-${suffix}`] } },
    })).toBe(0);
  });
});

import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { recordCashMovement } from "../../src/modules/accounting/cash-management";
import { getCashFlowReport, getInventoryValuationReport } from "../../src/modules/accounting/financial-reports";
import { parseFinancialReportQuery } from "../../src/modules/accounting/financial-reports-validation";
import { testPrisma } from "../helpers/auth.test-config";

const suffix = randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase();
const created = {
  actorId: "",
  branchId: "",
  warehouseId: "",
  categoryId: "",
  productId: "",
  variantId: "",
  inventoryBalanceId: "",
  cashAccountId: "",
  accountIds: [] as string[],
  cashMovementIds: [] as string[],
  journalEntryIds: [] as string[],
};

function numericAccountCode() {
  const digits = randomUUID().replace(/[^0-9]/g, "").slice(0, 11).padEnd(11, "7");
  return `9${digits}`;
}

async function createChartAccount(input: {
  groupId: string;
  type: "ASSET" | "EQUITY";
  name: string;
}) {
  const account = await testPrisma.chartAccount.create({
    data: {
      code: numericAccountCode(),
      name: input.name,
      type: input.type,
      normalSide: input.type === "ASSET" ? "DEBIT" : "CREDIT",
      parentId: input.groupId,
      isGroup: false,
      isSystem: false,
      isActive: true,
    },
  });
  created.accountIds.push(account.id);
  return account;
}

async function cleanup() {
  if (created.cashMovementIds.length) {
    await testPrisma.auditLog.deleteMany({ where: { entityType: "CASH_MOVEMENT", entityId: { in: created.cashMovementIds } } });
    await testPrisma.cashMovement.deleteMany({ where: { id: { in: created.cashMovementIds } } });
  }
  if (created.journalEntryIds.length) {
    await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: { in: created.journalEntryIds } } });
    await testPrisma.auditLog.deleteMany({ where: { entityType: "JOURNAL_ENTRY", entityId: { in: created.journalEntryIds } } });
    await testPrisma.journalEntry.deleteMany({ where: { id: { in: created.journalEntryIds } } });
  }
  if (created.cashAccountId) {
    await testPrisma.financeCashAccount.deleteMany({ where: { id: created.cashAccountId } });
  }
  if (created.inventoryBalanceId) {
    await testPrisma.inventoryBalance.deleteMany({ where: { id: created.inventoryBalanceId } });
  }
  if (created.variantId) await testPrisma.productVariant.deleteMany({ where: { id: created.variantId } });
  if (created.productId) await testPrisma.product.deleteMany({ where: { id: created.productId } });
  if (created.categoryId) await testPrisma.category.deleteMany({ where: { id: created.categoryId } });
  if (created.warehouseId) await testPrisma.warehouse.deleteMany({ where: { id: created.warehouseId } });
  if (created.branchId) await testPrisma.branch.deleteMany({ where: { id: created.branchId } });
  if (created.accountIds.length) await testPrisma.chartAccount.deleteMany({ where: { id: { in: created.accountIds } } });
  if (created.actorId) await testPrisma.user.deleteMany({ where: { id: created.actorId } });
}

afterAll(async () => { await cleanup(); });

describe("financial cash flow and inventory valuation reports", () => {
  it("reconciles cash movements to the cash ledger and values stock using its saved moving average cost", async () => {
    const settings = await testPrisma.storeSettings.findUniqueOrThrow({ where: { id: "default" }, select: { currencyCode: true } });
    if (!settings.currencyCode) await testPrisma.storeSettings.update({ where: { id: "default" }, data: { currencyCode: "EGP" } });

    const [assetGroup, equityGroup, branch] = await Promise.all([
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "ASSET", isGroup: true, isActive: true }, select: { id: true } }),
      testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EQUITY", isGroup: true, isActive: true }, select: { id: true } }),
      testPrisma.branch.create({ data: { code: `RPT-${suffix}`, name: `فرع اختبار التقارير ${suffix}`, isPrimary: false, isActive: true }, select: { id: true } }),
    ]);
    created.branchId = branch.id;

    const now = new Date();
    created.actorId = `financial-report-test-${randomUUID()}`;
    await testPrisma.user.create({
      data: {
        id: created.actorId,
        name: "اختبار التقارير المالية",
        email: `${created.actorId}@example.test`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        isActive: true,
      },
    });

    const [cashChart, equityChart, cashMethod] = await Promise.all([
      createChartAccount({ groupId: assetGroup.id, type: "ASSET", name: `أصل خزينة تقرير ${suffix}` }),
      createChartAccount({ groupId: equityGroup.id, type: "EQUITY", name: `تمويل خزينة تقرير ${suffix}` }),
      testPrisma.financePaymentMethod.findUniqueOrThrow({ where: { code: "CASH" } }),
    ]);

    const cashAccount = await testPrisma.financeCashAccount.create({
      data: {
        code: `RF${suffix}`,
        name: `خزينة اختبار التقارير ${suffix}`,
        type: "CASH",
        chartAccountId: cashChart.id,
        isDefault: false,
        isActive: true,
        createdByUserId: created.actorId,
      },
      select: { id: true },
    });
    created.cashAccountId = cashAccount.id;

    const receipt = await recordCashMovement({
      direction: "RECEIPT",
      financeCashAccountId: cashAccount.id,
      paymentMethodId: cashMethod.id,
      counterAccountId: equityChart.id,
      amount: "300.00",
      reference: `RPT-RECEIPT-${suffix}`,
      notes: "إيداع افتتاحي لاختبار تقرير التدفق النقدي",
      occurredAt: "2098-09-03T10:00:00.000Z",
    }, created.actorId);
    created.cashMovementIds.push(receipt.id);
    created.journalEntryIds.push(receipt.journalEntry.id);

    const payment = await recordCashMovement({
      direction: "PAYMENT",
      financeCashAccountId: cashAccount.id,
      paymentMethodId: cashMethod.id,
      counterAccountId: equityChart.id,
      amount: "125.00",
      reference: `RPT-PAYMENT-${suffix}`,
      notes: "سداد اختباري من الخزينة",
      occurredAt: "2098-09-12T11:00:00.000Z",
    }, created.actorId);
    created.cashMovementIds.push(payment.id);
    created.journalEntryIds.push(payment.journalEntry.id);

    const cashQuery = parseFinancialReportQuery(new URLSearchParams(
      "type=cash-flow&from=2098-09-01&to=2098-09-30",
    ));
    const cashReport = await getCashFlowReport(cashQuery);
    const cashRow = cashReport.accounts.find((row) => row.id === cashAccount.id);
    expect(cashRow).toBeDefined();
    expect(cashRow?.openingBalance).toBe("0.00");
    expect(cashRow?.receipts).toBe("300.00");
    expect(cashRow?.payments).toBe("125.00");
    expect(cashRow?.calculatedClosingBalance).toBe("175.00");
    expect(cashRow?.ledgerClosingBalance).toBe("175.00");
    expect(cashRow?.isReconciled).toBe(true);

    const warehouse = await testPrisma.warehouse.create({
      data: {
        branchId: branch.id,
        code: `RW-${suffix}`,
        name: `مخزن اختبار التقارير ${suffix}`,
        isPrimary: false,
        isActive: true,
      },
      select: { id: true },
    });
    created.warehouseId = warehouse.id;

    const category = await testPrisma.category.create({
      data: { name: `تصنيف تقرير ${suffix}`, slug: `report-category-${suffix.toLowerCase()}`, isActive: true },
      select: { id: true },
    });
    created.categoryId = category.id;

    const product = await testPrisma.product.create({
      data: {
        name: `منتج تقرير ${suffix}`,
        slug: `report-product-${suffix.toLowerCase()}`,
        categoryId: category.id,
        basePrice: "250.00",
        isActive: true,
        isPublished: false,
      },
      select: { id: true },
    });
    created.productId = product.id;

    const variant = await testPrisma.productVariant.create({
      data: {
        productId: product.id,
        sku: `RPT-${suffix}`,
        combinationKey: `REPORT-${suffix}`,
        isActive: true,
      },
      select: { id: true },
    });
    created.variantId = variant.id;

    const inventoryBalance = await testPrisma.inventoryBalance.create({
      data: {
        warehouseId: warehouse.id,
        variantId: variant.id,
        onHand: "2.500",
        reserved: "0.500",
        minimumQuantity: "0.000",
        movingAverageUnitCost: "120.2500",
      },
      select: { id: true },
    });
    created.inventoryBalanceId = inventoryBalance.id;

    const inventoryReport = await getInventoryValuationReport();
    const inventoryRow = inventoryReport.rows.find((row) => row.variantId === variant.id);
    expect(inventoryRow).toBeDefined();
    expect(inventoryRow?.onHand).toBe("2.500");
    expect(inventoryRow?.reserved).toBe("0.500");
    expect(inventoryRow?.available).toBe("2.000");
    expect(inventoryRow?.movingAverageUnitCost).toBe("120.2500");
    expect(inventoryRow?.inventoryValue).toBe("300.63");
    expect(inventoryRow?.valuationStatus).toBe("VALUED");
  });
});

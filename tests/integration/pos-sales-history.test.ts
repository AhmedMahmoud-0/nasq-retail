import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { checkoutPosSaleTx } from "../../src/modules/pos/pos-sales";
import { getPosSaleDetailsTx, listPosSalesHistoryTx } from "../../src/modules/pos/pos-sales-history";
import { parsePosSalesHistoryQuery } from "../../src/modules/pos/pos-sales-history-validation";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

describe("POS sales history", () => {
  it("lists completed sales with filters, protects cashier scope, and returns sale details", async () => {
    const suffix = randomUUID();
    const categoryId = `pos-history-category-${suffix}`;
    const productId = `pos-history-product-${suffix}`;
    const variantId = `pos-history-variant-${suffix}`;
    const userId = `pos-history-user-${suffix}`;
    const idempotencyKey = randomUUID();
    const rollbackMarker = "ROLLBACK_POS_SALES_HISTORY_TEST";

    await expect(testPrisma.$transaction(async (tx) => {
      const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true, storeName: true } });
      if (!settings) throw new Error("Business settings fixture is missing. Run npm run db:seed first.");
      if (!settings.currencyCode) await tx.storeSettings.update({ where: { id: "default" }, data: { currencyCode: "EGP" } });
      const warehouse = await tx.warehouse.findFirst({
        where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
        select: { id: true },
      });
      const cashAccount = await tx.financeCashAccount.findFirst({ where: { isActive: true, type: "CASH" }, select: { id: true } });
      const paymentMethod = await tx.financePaymentMethod.findUnique({ where: { code: "CASH" }, select: { id: true } });
      if (!warehouse || !cashAccount || !paymentMethod) throw new Error("Primary warehouse, active cash account and CASH payment method fixtures are required.");

      await tx.user.create({
        data: {
          id: userId,
          name: "كاشير سجل الاختبار",
          email: `${suffix}@pos-sales-history.test`,
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      const cashierSession = await tx.posCashierSession.create({
        data: {
          number: `SHIFT-HISTORY-${suffix.slice(0, 8)}`,
          cashierUserId: userId,
          cashAccountId: cashAccount.id,
          openingFloat: "150.00",
        },
        select: { id: true, number: true },
      });
      await tx.category.create({ data: { id: categoryId, name: "تصنيف سجل المبيعات", slug: `pos-history-${suffix}`, isActive: true } });
      await tx.product.create({ data: { id: productId, name: "قميص سجل المبيعات", slug: `pos-history-product-${suffix}`, categoryId, basePrice: "420.00", isActive: true } });
      const sku = `POS-HISTORY-${suffix.slice(0, 8)}`;
      await tx.productVariant.create({ data: { id: variantId, productId, sku, combinationKey: `pos-history-${suffix}`, isActive: true } });
      await tx.inventoryBalance.create({ data: { warehouseId: warehouse.id, variantId, onHand: "5.000", reserved: "0.000", minimumQuantity: "0.000", movingAverageUnitCost: "180.0000" } });

      const sale = await checkoutPosSaleTx(tx, {
        idempotencyKey,
        financeCashAccountId: cashAccount.id,
        paymentMethodId: paymentMethod.id,
        reference: null,
        items: [{ variantId, quantity: 2, expectedUnitPrice: "420.00", discountPercent: 5 }],
      }, userId);

      const query = parsePosSalesHistoryQuery(new URLSearchParams({ search: sku, paymentMethodId: paymentMethod.id, page: "1", pageSize: "20" }));
      const cashierView = await listPosSalesHistoryTx(tx, query, userId, false);
      expect(cashierView.sales).toHaveLength(1);
      expect(cashierView.sales[0]).toMatchObject({
        id: sale.id,
        number: sale.number,
        cashierName: "كاشير سجل الاختبار",
        cashierSessionNumber: cashierSession.number,
        itemCount: 1,
        total: "798.00",
        payment: { paymentMethodCode: "CASH", amount: "798.00" },
      });
      expect(cashierView.summary).toMatchObject({ salesCount: 1, subtotal: "840.00", discounts: "42.00", total: "798.00" });
      expect(cashierView.filters.cashiers).toEqual([]);

      const hiddenFromOtherCashier = await listPosSalesHistoryTx(tx, parsePosSalesHistoryQuery(new URLSearchParams()), `${userId}-other`, false);
      expect(hiddenFromOtherCashier.sales).toHaveLength(0);
      const adminView = await listPosSalesHistoryTx(tx, parsePosSalesHistoryQuery(new URLSearchParams({ search: sku })), `${userId}-admin`, true);
      expect(adminView.sales.some((item) => item.id === sale.id)).toBe(true);
      expect(adminView.filters.cashiers.some((cashier) => cashier.id === userId)).toBe(true);

      const saleCountBeforeDetailsRead = await tx.posSale.count({ where: { id: sale.id } });
      const details = await getPosSaleDetailsTx(tx, sale.id, userId, false);
      const saleCountAfterDetailsRead = await tx.posSale.count({ where: { id: sale.id } });
      expect(saleCountAfterDetailsRead).toBe(saleCountBeforeDetailsRead);
      expect(details?.sale).toMatchObject({
        storeName: settings.storeName ?? "نَسَق",
        number: sale.number,
        cashierName: "كاشير سجل الاختبار",
        cashierSession: { number: cashierSession.number },
        warehouse: { id: warehouse.id },
        total: "798.00",
        items: [{ productName: "قميص سجل المبيعات", sku, quantity: "2.000", unitPrice: "420.00", discountPercent: "5.00", total: "798.00" }],
        payment: { paymentMethod: { code: "CASH" }, cashAccount: { id: cashAccount.id }, amount: "798.00" },
      });
      expect(await getPosSaleDetailsTx(tx, sale.id, `${userId}-other`, false)).toBeNull();

      throw new Error(rollbackMarker);
    }, { timeout: 20_000 })).rejects.toThrow(rollbackMarker);
  });
});

afterAll(async () => {
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});

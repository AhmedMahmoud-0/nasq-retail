import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { checkoutPosSaleTx } from "../../src/modules/pos/pos-sales";
import { closePosCashierSessionTx } from "../../src/modules/pos/pos-sessions";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

describe("POS checkout and payment", () => {
  it("completes sale, payment, journal posting, and stock issue atomically and is idempotent", async () => {
    const suffix = randomUUID();
    const categoryId = `pos-checkout-category-${suffix}`;
    const productId = `pos-checkout-product-${suffix}`;
    const variantId = `pos-checkout-variant-${suffix}`;
    const userId = `pos-checkout-user-${suffix}`;
    const idempotencyKey = randomUUID();
    const rollbackMarker = "ROLLBACK_POS_CHECKOUT_TEST";

    await expect(testPrisma.$transaction(async (tx) => {
      const settings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
      if (!settings) throw new Error("Business settings fixture is missing. Run npm run db:seed first.");
      if (!settings.currencyCode) {
        await tx.storeSettings.update({ where: { id: "default" }, data: { currencyCode: "EGP" } });
      }
      const warehouse = await tx.warehouse.findFirst({
        where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
        select: { id: true },
      });
      if (!warehouse) throw new Error("Primary warehouse fixture is missing. Run npm run db:seed first.");
      const cashAccount = await tx.financeCashAccount.findFirst({ where: { isActive: true, type: "CASH" }, select: { id: true } });
      const paymentMethod = await tx.financePaymentMethod.findUnique({ where: { code: "CASH" }, select: { id: true } });
      if (!cashAccount || !paymentMethod) throw new Error("Active cash account and CASH payment method fixtures are required.");

      await tx.user.create({
        data: {
          id: userId,
          name: "كاشير اختبار",
          email: `${suffix}@pos-checkout.test`,
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      const cashierSession = await tx.posCashierSession.create({
        data: {
          number: `SHIFT-TEST-${suffix.slice(0, 8)}`,
          cashierUserId: userId,
          cashAccountId: cashAccount.id,
          openingFloat: "100.00",
        },
        select: { id: true, number: true },
      });
      await tx.category.create({ data: { id: categoryId, name: "تصنيف اختبار البيع", slug: `pos-checkout-${suffix}`, isActive: true } });
      await tx.product.create({ data: { id: productId, name: "منتج اختبار البيع", slug: `pos-checkout-product-${suffix}`, categoryId, basePrice: "350.00", isActive: true } });
      await tx.productVariant.create({ data: { id: variantId, productId, sku: `POS-CHECKOUT-${suffix.slice(0, 8)}`, combinationKey: `pos-checkout-${suffix}`, isActive: true } });
      await tx.inventoryBalance.create({ data: { warehouseId: warehouse.id, variantId, onHand: "7.000", reserved: "2.000", minimumQuantity: "0.000", movingAverageUnitCost: "120.0000" } });

      const input = {
        idempotencyKey,
        financeCashAccountId: cashAccount.id,
        paymentMethodId: paymentMethod.id,
        reference: null,
        items: [{ variantId, quantity: 2, expectedUnitPrice: "350.00", discountPercent: 10 }],
      };

      const first = await checkoutPosSaleTx(tx, input, userId);
      const retry = await checkoutPosSaleTx(tx, input, userId);
      expect(retry.id).toBe(first.id);
      await expect(checkoutPosSaleTx(tx, {
        ...input,
        items: [{ ...input.items[0], quantity: 1 }],
      }, userId)).rejects.toMatchObject({ code: "POS_CHECKOUT_IDEMPOTENCY_CONFLICT" });
      await expect(checkoutPosSaleTx(tx, input, `${userId}-other`)).rejects.toMatchObject({ code: "POS_CHECKOUT_IDEMPOTENCY_FORBIDDEN" });
      expect(first).toMatchObject({ number: expect.stringMatching(/^POS-/), subtotal: "700.00", discountTotal: "70.00", total: "630.00" });
      const savedSale = await tx.posSale.findUniqueOrThrow({ where: { id: first.id }, select: { totalCost: true, cashierSessionId: true } });
      expect(savedSale.totalCost.toFixed(2)).toBe("240.00");
      expect(savedSale.cashierSessionId).toBe(cashierSession.id);
      expect(first.cashierSessionNumber).toBe(cashierSession.number);
      expect(first.payment).toMatchObject({ amount: "630.00", paymentMethod: { name: expect.any(String) }, cashAccount: { type: "CASH" } });
      expect(first).not.toHaveProperty("totalCost");
      expect(first.items[0]).not.toHaveProperty("unitCost");
      expect(first.items[0]).not.toHaveProperty("totalCost");
      expect(first.payment).not.toHaveProperty("journalEntry");

      const balance = await tx.inventoryBalance.findUniqueOrThrow({ where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } } });
      expect(balance.onHand.toFixed(3)).toBe("5.000");
      expect(balance.reserved.toFixed(3)).toBe("2.000");

      await expect(checkoutPosSaleTx(tx, {
        ...input,
        idempotencyKey: randomUUID(),
        items: [{ ...input.items[0], quantity: 4 }],
      }, userId)).rejects.toMatchObject({ code: "POS_CHECKOUT_INSUFFICIENT_STOCK" });
      expect(await tx.posSale.count()).toBe(1);
      expect(await tx.cashMovement.count({ where: { sourceType: "POS_SALE" } })).toBe(1);
      const balanceAfterRejectedSale = await tx.inventoryBalance.findUniqueOrThrow({ where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } } });
      expect(balanceAfterRejectedSale.onHand.toFixed(3)).toBe("5.000");

      const stockMovements = await tx.stockMovement.findMany({ where: { reference: first.number } });
      expect(stockMovements).toHaveLength(1);
      expect(stockMovements[0]).toMatchObject({ type: "ISSUE", direction: "OUT" });
      expect(stockMovements[0].quantity.toFixed(3)).toBe("2.000");

      const journal = await tx.journalEntry.findUniqueOrThrow({
        where: { sourceType_sourceId: { sourceType: "POS_SALE", sourceId: first.id } },
        include: { lines: true },
      });
      expect(journal.status).toBe("POSTED");
      expect(journal.totalDebit.toFixed(2)).toBe("870.00");
      expect(journal.totalCredit.toFixed(2)).toBe("870.00");
      const cashMovement = await tx.cashMovement.findUniqueOrThrow({ where: { posSaleId: first.id } });
      expect(cashMovement.sourceType).toBe("POS_SALE");
      expect(cashMovement.direction).toBe("RECEIPT");
      expect(cashMovement.sourceId).toBe(first.id);
      expect(cashMovement.amount.toFixed(2)).toBe("630.00");
      expect(await tx.auditLog.count({ where: { entityType: "POS_SALE", entityId: first.id, action: "POS_SALE_COMPLETED" } })).toBe(1);

      const closedSession = await closePosCashierSessionTx(tx, {
        sessionId: cashierSession.id,
        countedCash: "725.00",
        closingNotes: "اختبار فرق العهدة",
      }, userId);
      expect(closedSession).toMatchObject({
        status: "CLOSED",
        number: cashierSession.number,
        openingFloat: "100.00",
        expectedCash: "730.00",
        countedCash: "725.00",
        cashDifference: "-5.00",
        salesCount: 1,
        salesTotal: "630.00",
      });
      expect(closedSession.payments).toEqual([
        expect.objectContaining({ code: "CASH", amount: "630.00", count: 1 }),
      ]);
      expect(await tx.auditLog.count({ where: { entityType: "POS_CASHIER_SESSION", entityId: cashierSession.id, action: "POS_CASHIER_SESSION_CLOSED" } })).toBe(1);
      const closeRetry = await closePosCashierSessionTx(tx, {
        sessionId: cashierSession.id,
        countedCash: "725.00",
        closingNotes: "اختبار إعادة الطلب",
      }, userId);
      expect(closeRetry.cashDifference).toBe("-5.00");
      expect(await tx.auditLog.count({ where: { entityType: "POS_CASHIER_SESSION", entityId: cashierSession.id, action: "POS_CASHIER_SESSION_CLOSED" } })).toBe(1);

      // Idempotent retry returns the committed sale even after its shift has been closed.
      const retryAfterClose = await checkoutPosSaleTx(tx, input, userId);
      expect(retryAfterClose.id).toBe(first.id);
      await expect(checkoutPosSaleTx(tx, { ...input, idempotencyKey: randomUUID() }, userId))
        .rejects.toMatchObject({ code: "POS_CHECKOUT_SESSION_REQUIRED" });

      throw new Error(rollbackMarker);
    }, { timeout: 20_000 })).rejects.toThrow(rollbackMarker);
  });
});

afterAll(async () => {
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});

import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import { findPrimaryWarehouse } from "@/modules/inventory/inventory-management";
import { createPostedJournalEntryTx } from "@/modules/accounting/journal-entries";
import type { PosCheckoutInput } from "./pos-checkout-validation";

const POS_SALE_INCLUDE = {
  items: { orderBy: { createdAt: "asc" } },
  cashierSession: { select: { id: true, number: true } },
  cashMovement: {
    include: {
      financeCashAccount: { select: { id: true, name: true, type: true } },
      paymentMethod: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.PosSaleInclude;

type Actor = { id: string; name: string; email: string; isActive: boolean };
type SaleRecord = Prisma.PosSaleGetPayload<{ include: typeof POS_SALE_INCLUDE }>;

function checkoutError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function fixed(value: Prisma.Decimal | null | undefined, digits = 2): string {
  return (value ?? new Prisma.Decimal(0)).toFixed(digits);
}

function asMoney(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2);
}

async function loadActor(tx: Prisma.TransactionClient, actorUserId: string): Promise<Actor> {
  const actor = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { id: true, name: true, email: true, isActive: true },
  });
  if (!actor || !actor.isActive) checkoutError("المستخدم المنفذ غير موجود أو غير نشط.", "POS_CHECKOUT_ACTOR_INVALID", 403);
  return actor;
}

async function nextSaleNumber(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ value: bigint }>>(Prisma.sql`
    SELECT nextval('"PosSale_number_seq"') AS value
  `);
  const value = rows[0]?.value;
  if (value === undefined) checkoutError("تعذر توليد رقم عملية البيع.", "POS_SALE_NUMBER_UNAVAILABLE", 500);
  return `POS-${String(value).padStart(8, "0")}`;
}

function saleDto(sale: SaleRecord) {
  const cashMovement = sale.cashMovement;
  return {
    id: sale.id,
    number: sale.number,
    status: sale.status,
    subtotal: fixed(sale.subtotal),
    discountTotal: fixed(sale.discountTotal),
    total: fixed(sale.total),
    currencyCode: sale.currencyCode,
    cashierName: sale.cashierName,
    cashierSessionNumber: sale.cashierSession?.number ?? null,
    soldAt: sale.soldAt.toISOString(),
    items: sale.items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      productName: item.productName,
      sku: item.sku,
      quantity: fixed(item.quantity, 3),
      unitPrice: fixed(item.unitPrice),
      discountPercent: fixed(item.discountPercent),
      subtotal: fixed(item.subtotal),
      discountAmount: fixed(item.discountAmount),
      total: fixed(item.total),
    })),
    payment: cashMovement ? {
      cashMovementId: cashMovement.id,
      cashMovementNumber: cashMovement.number,
      amount: fixed(cashMovement.amount),
      reference: cashMovement.reference,
      cashAccount: {
        name: cashMovement.financeCashAccount.name,
        type: cashMovement.financeCashAccount.type,
      },
      paymentMethod: { name: cashMovement.paymentMethod.name },
    } : null,
  };
}

export async function getPosCheckoutOptions() {
  const prisma = getPrismaClient();
  const [cashAccounts, paymentMethods, settings] = await Promise.all([
    prisma.financeCashAccount.findMany({
      where: {
        isActive: true,
        chartAccount: { isActive: true, isGroup: false, type: "ASSET", normalSide: "DEBIT" },
      },
      orderBy: [{ isDefault: "desc" }, { type: "asc" }, { name: "asc" }],
      select: { id: true, name: true, type: true, isDefault: true },
    }),
    prisma.financePaymentMethod.findMany({
      where: { isActive: true },
      orderBy: [{ code: "asc" }],
      select: { id: true, code: true, name: true, requiresReference: true },
    }),
    prisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);

  return {
    currencyCode: settings?.currencyCode ?? null,
    cashAccounts,
    paymentMethods,
  };
}

export async function checkoutPosSale(input: PosCheckoutInput, actorUserId: string) {
  try {
    return await getPrismaClient().$transaction(
      (tx) => checkoutPosSaleTx(tx, input, actorUserId),
      { isolationLevel: "Serializable", timeout: 20_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      checkoutError("تعارضت عملية البيع مع تحديث متزامن للمخزون أو الوردية. حدّث بيانات نقطة البيع ثم أعد المحاولة.", "POS_CHECKOUT_CONCURRENT_UPDATE", 409);
    }
    throw error;
  }
}

export async function checkoutPosSaleTx(
  tx: Prisma.TransactionClient,
  input: PosCheckoutInput,
  actorUserId: string,
) {
  const previous = await tx.posSale.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: POS_SALE_INCLUDE,
  });
  if (previous) {
    if (previous.cashierUserId !== actorUserId) {
      checkoutError("مفتاح عملية البيع مرتبط بمستخدم آخر.", "POS_CHECKOUT_IDEMPOTENCY_FORBIDDEN", 403);
    }
    const savedItems = [...previous.items].sort((left, right) => left.variantId.localeCompare(right.variantId));
    const requestedItems = [...input.items].sort((left, right) => left.variantId.localeCompare(right.variantId));
    const sameItems = savedItems.length === requestedItems.length && savedItems.every((saved, index) => {
      const requested = requestedItems[index];
      return saved.variantId === requested.variantId
        && saved.quantity.equals(new Prisma.Decimal(requested.quantity))
        && saved.unitPrice.equals(new Prisma.Decimal(requested.expectedUnitPrice))
        && saved.discountPercent.equals(new Prisma.Decimal(requested.discountPercent));
    });
    const savedMovement = previous.cashMovement;
    const samePayment = savedMovement !== null
      && savedMovement.financeCashAccountId === input.financeCashAccountId
      && savedMovement.paymentMethodId === input.paymentMethodId
      && (savedMovement.reference ?? null) === input.reference;
    if (!sameItems || !samePayment) {
      checkoutError("مفتاح محاولة البيع مستخدم لبيانات مختلفة. أعد فتح عملية البيع للحصول على محاولة جديدة.", "POS_CHECKOUT_IDEMPOTENCY_CONFLICT", 409);
    }
    return saleDto(previous);
  }

  const actor = await loadActor(tx, actorUserId);
  const activeSessionRows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "PosCashierSession"
    WHERE "cashierUserId" = ${actorUserId} AND "status" = 'OPEN'
    FOR UPDATE
  `);
  const activeSessionId = activeSessionRows[0]?.id;
  if (!activeSessionId) {
    checkoutError("لا يمكن تسجيل البيع قبل فتح وردية للكاشير. افتح الوردية أولًا ثم أعد المحاولة.", "POS_CHECKOUT_SESSION_REQUIRED", 409);
  }
  const cashierSession = await tx.posCashierSession.findUnique({
    where: { id: activeSessionId },
    select: { id: true, number: true, cashAccountId: true, status: true },
  });
  if (!cashierSession || cashierSession.status !== "OPEN") {
    checkoutError("الوردية غير مفتوحة أو تم إغلاقها. افتح وردية جديدة قبل تسجيل البيع.", "POS_CHECKOUT_SESSION_REQUIRED", 409);
  }
  // Touch the locked session row so a concurrent close cannot calculate totals from a stale snapshot.
  await tx.posCashierSession.update({ where: { id: cashierSession.id }, data: { updatedAt: new Date() } });
  const warehouse = await findPrimaryWarehouse(tx);

  const [settings, cashAccount, paymentMethod, salesMapping, inventoryMapping, cogsAccount] = await Promise.all([
    tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
    tx.financeCashAccount.findUnique({
      where: { id: input.financeCashAccountId },
      include: { chartAccount: { select: { id: true, code: true, name: true, type: true, normalSide: true, isGroup: true, isActive: true } } },
    }),
    tx.financePaymentMethod.findUnique({ where: { id: input.paymentMethodId } }),
    tx.accountSystemMapping.findUnique({ where: { key: "SALES" }, include: { chartAccount: true } }),
    tx.accountSystemMapping.findUnique({ where: { key: "INVENTORY" }, include: { chartAccount: true } }),
    tx.chartAccount.findUnique({ where: { code: "5100" } }),
  ]);

  if (!settings?.currencyCode) checkoutError("عملة النشاط غير محددة. حدّد العملة من إعدادات النشاط أولًا.", "POS_CHECKOUT_CURRENCY_MISSING", 409);
  if (!cashAccount?.isActive || !cashAccount.chartAccount.isActive || cashAccount.chartAccount.isGroup || cashAccount.chartAccount.type !== "ASSET" || cashAccount.chartAccount.normalSide !== "DEBIT") {
    checkoutError("حساب التحصيل غير نشط أو غير متاح. اختر حساب خزينة أو بنك نشطًا.", "POS_CHECKOUT_CASH_ACCOUNT_UNAVAILABLE", 409);
  }
  if (!paymentMethod?.isActive) checkoutError("طريقة الدفع المختارة غير نشطة أو غير موجودة.", "POS_CHECKOUT_PAYMENT_METHOD_UNAVAILABLE", 409);
  if (paymentMethod.code === "CASH" && cashAccount.type !== "CASH") checkoutError("طريقة الدفع النقدي تتطلب اختيار حساب خزينة نقدية.", "POS_CHECKOUT_PAYMENT_ACCOUNT_TYPE_MISMATCH", 400);
  if (["BANK_TRANSFER", "CARD"].includes(paymentMethod.code) && cashAccount.type !== "BANK") checkoutError("طريقة الدفع المختارة تتطلب اختيار حساب بنكي.", "POS_CHECKOUT_PAYMENT_ACCOUNT_TYPE_MISMATCH", 400);
  if (cashAccount.type === "CASH" && cashAccount.id !== cashierSession.cashAccountId) {
    checkoutError("يجب تحصيل المدفوعات النقدية في خزينة الوردية المفتوحة.", "POS_CHECKOUT_SESSION_CASH_ACCOUNT_MISMATCH", 409);
  }
  if (paymentMethod.requiresReference && !input.reference) checkoutError("مرجع الدفع مطلوب لطريقة الدفع المختارة.", "POS_CHECKOUT_REFERENCE_REQUIRED", 400);
  if (!salesMapping?.chartAccount.isActive || salesMapping.chartAccount.isGroup || salesMapping.chartAccount.type !== "REVENUE" || salesMapping.chartAccount.normalSide !== "CREDIT") {
    checkoutError("لم يتم إعداد حساب إيرادات المبيعات بصورة صحيحة. راجع ربط الحسابات.", "POS_CHECKOUT_SALES_ACCOUNT_MISSING", 409);
  }
  if (!inventoryMapping?.chartAccount.isActive || inventoryMapping.chartAccount.isGroup || inventoryMapping.chartAccount.type !== "ASSET" || inventoryMapping.chartAccount.normalSide !== "DEBIT") {
    checkoutError("لم يتم إعداد حساب المخزون بصورة صحيحة. راجع ربط الحسابات.", "POS_CHECKOUT_INVENTORY_ACCOUNT_MISSING", 409);
  }
  if (!cogsAccount?.isActive || cogsAccount.isGroup || cogsAccount.type !== "EXPENSE" || cogsAccount.normalSide !== "DEBIT") {
    checkoutError("حساب تكلفة البضاعة المباعة 5100 غير متاح أو غير مهيأ بصورة صحيحة.", "POS_CHECKOUT_COGS_ACCOUNT_MISSING", 409);
  }

  const soldAt = new Date();
  const preparedLines: Array<{
    variantId: string;
    productName: string;
    sku: string;
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    discountPercent: Prisma.Decimal;
    subtotal: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
    total: Prisma.Decimal;
    unitCost: Prisma.Decimal;
    totalCost: Prisma.Decimal;
    balanceId: string;
    balanceBefore: Prisma.Decimal;
    balanceAfter: Prisma.Decimal;
    reserved: Prisma.Decimal;
  }> = [];

  let subtotalTotal = new Prisma.Decimal(0);
  let discountTotal = new Prisma.Decimal(0);
  let saleTotal = new Prisma.Decimal(0);
  let costTotal = new Prisma.Decimal(0);

  // Lock each inventory row in a stable order so two cashiers cannot oversell the same variant.
  const sortedVariantIds = input.items.map((item) => item.variantId).sort((left, right) => left.localeCompare(right));
  const lockedBalanceIds = new Map<string, string>();
  for (const variantId of sortedVariantIds) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT "id" FROM "InventoryBalance"
      WHERE "warehouseId" = ${warehouse.id} AND "variantId" = ${variantId}
      FOR UPDATE
    `);
    if (rows[0]?.id) lockedBalanceIds.set(variantId, rows[0].id);
  }

  for (const item of input.items) {
    const variant = await tx.productVariant.findUnique({
      where: { id: item.variantId },
      select: {
        id: true,
        sku: true,
        isActive: true,
        priceOverride: true,
        product: {
          select: {
            name: true,
            basePrice: true,
            isActive: true,
            category: { select: { isActive: true } },
          },
        },
      },
    });
    if (!variant || !variant.isActive || !variant.product.isActive || !variant.product.category.isActive) {
      checkoutError("أحد أصناف السلة لم يعد نشطًا أو لم يعد متاحًا للبيع. حدّث المنتجات وحاول مرة أخرى.", "POS_CHECKOUT_VARIANT_UNAVAILABLE", 409);
    }

    const currentPrice = variant.priceOverride ?? variant.product.basePrice;
    if (!currentPrice.equals(new Prisma.Decimal(item.expectedUnitPrice))) {
      checkoutError(`تغير سعر ${variant.product.name} منذ إضافته إلى السلة. حدّث السلة وراجع السعر الجديد.`, "POS_CHECKOUT_PRICE_CHANGED", 409);
    }

    const balanceId = lockedBalanceIds.get(variant.id);
    if (!balanceId) checkoutError(`لا يوجد رصيد مخزني للمتغير ${variant.sku} في المخزن الأساسي.`, "POS_CHECKOUT_STOCK_BALANCE_MISSING", 409);
    const balance = await tx.inventoryBalance.findUnique({
      where: { id: balanceId },
      select: { id: true, onHand: true, reserved: true, movingAverageUnitCost: true },
    });
    if (!balance) checkoutError(`تعذر قراءة رصيد المتغير ${variant.sku}.`, "POS_CHECKOUT_STOCK_BALANCE_MISSING", 409);

    const quantity = new Prisma.Decimal(item.quantity);
    const available = balance.onHand.minus(balance.reserved);
    if (available.lessThan(quantity)) {
      checkoutError(`الكمية المتاحة من ${variant.product.name} أصبحت ${available.toFixed(3)} فقط. حدّث السلة قبل إتمام البيع.`, "POS_CHECKOUT_INSUFFICIENT_STOCK", 409);
    }
    if (balance.movingAverageUnitCost === null || balance.movingAverageUnitCost.isNegative()) {
      checkoutError(`لم يتم تحديد تكلفة مخزنية صالحة للمتغير ${variant.sku}. لا يمكن إتمام البيع قبل استكمال تكلفة المخزون.`, "POS_CHECKOUT_COST_MISSING", 409);
    }

    const unitPrice = asMoney(currentPrice);
    const discountPercent = new Prisma.Decimal(item.discountPercent);
    const lineSubtotal = asMoney(unitPrice.mul(quantity));
    const lineDiscount = asMoney(lineSubtotal.mul(discountPercent).div(100));
    const lineTotal = lineSubtotal.minus(lineDiscount);
    const unitCost = balance.movingAverageUnitCost;
    const lineCost = asMoney(unitCost.mul(quantity));
    const balanceAfter = balance.onHand.minus(quantity);

    preparedLines.push({
      variantId: variant.id,
      productName: variant.product.name,
      sku: variant.sku,
      quantity,
      unitPrice,
      discountPercent,
      subtotal: lineSubtotal,
      discountAmount: lineDiscount,
      total: lineTotal,
      unitCost,
      totalCost: lineCost,
      balanceId: balance.id,
      balanceBefore: balance.onHand,
      balanceAfter,
      reserved: balance.reserved,
    });

    subtotalTotal = subtotalTotal.plus(lineSubtotal);
    discountTotal = discountTotal.plus(lineDiscount);
    saleTotal = saleTotal.plus(lineTotal);
    costTotal = costTotal.plus(lineCost);
  }

  subtotalTotal = asMoney(subtotalTotal);
  discountTotal = asMoney(discountTotal);
  saleTotal = asMoney(saleTotal);
  costTotal = asMoney(costTotal);
  if (saleTotal.lessThanOrEqualTo(0)) checkoutError("لا يمكن إتمام بيع بصافي صفر. راجع الخصومات وقيمة السلة.", "POS_CHECKOUT_ZERO_TOTAL", 409);

  const saleId = randomUUID();
  const saleNumber = await nextSaleNumber(tx);
  const sale = await tx.posSale.create({
    data: {
      id: saleId,
      number: saleNumber,
      idempotencyKey: input.idempotencyKey,
      status: "COMPLETED",
      warehouseId: warehouse.id,
      cashierUserId: actor.id,
      cashierSessionId: cashierSession.id,
      cashierName: actor.name,
      currencyCode: settings.currencyCode,
      subtotal: subtotalTotal,
      discountTotal,
      total: saleTotal,
      totalCost: costTotal,
      soldAt,
      items: {
        create: preparedLines.map((line) => ({
          variantId: line.variantId,
          productName: line.productName,
          sku: line.sku,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discountPercent: line.discountPercent,
          subtotal: line.subtotal,
          discountAmount: line.discountAmount,
          total: line.total,
          unitCost: line.unitCost,
          totalCost: line.totalCost,
        })),
      },
    },
    select: { id: true, number: true },
  });

  for (const line of preparedLines) {
    await tx.inventoryBalance.update({
      where: { id: line.balanceId },
      data: { onHand: line.balanceAfter },
    });
    const movement = await tx.stockMovement.create({
      data: {
        warehouseId: warehouse.id,
        variantId: line.variantId,
        productName: line.productName,
        sku: line.sku,
        type: "ISSUE",
        direction: "OUT",
        quantity: line.quantity,
        balanceBefore: line.balanceBefore,
        balanceAfter: line.balanceAfter,
        unitCost: line.unitCost,
        totalCost: line.totalCost,
        reason: "صرف مخزني نتيجة بيع من نقطة البيع",
        reference: sale.number,
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        action: "STOCK_MOVEMENT_CREATED",
        entityType: "STOCK_MOVEMENT",
        entityId: movement.id,
        summary: `صرف ${line.quantity.toFixed(3)} من المتغير ${line.sku} نتيجة البيع ${sale.number}.`,
        beforeData: {
          variantId: line.variantId,
          sku: line.sku,
          productName: line.productName,
          warehouseId: warehouse.id,
          onHand: line.balanceBefore.toFixed(3),
        },
        afterData: {
          type: "ISSUE",
          direction: "OUT",
          quantity: line.quantity.toFixed(3),
          reason: "صرف مخزني نتيجة بيع من نقطة البيع",
          reference: sale.number,
          onHand: line.balanceAfter.toFixed(3),
          unitCost: line.unitCost.toFixed(4),
          totalCost: line.totalCost.toFixed(2),
        },
      },
    });
  }

  const journalLines: Array<{ chartAccountId: string; debit: Prisma.Decimal; credit: Prisma.Decimal; description: string }> = [
    { chartAccountId: cashAccount.chartAccountId, debit: saleTotal, credit: new Prisma.Decimal(0), description: `تحصيل بيع ${sale.number}` },
    { chartAccountId: salesMapping.chartAccountId, debit: new Prisma.Decimal(0), credit: saleTotal, description: `إيراد بيع ${sale.number}` },
  ];
  if (costTotal.greaterThan(0)) {
    journalLines.push(
      { chartAccountId: cogsAccount.id, debit: costTotal, credit: new Prisma.Decimal(0), description: `تكلفة بضاعة بيع ${sale.number}` },
      { chartAccountId: inventoryMapping.chartAccountId, debit: new Prisma.Decimal(0), credit: costTotal, description: `تخفيض المخزون لبيع ${sale.number}` },
    );
  }

  const journal = await createPostedJournalEntryTx(tx, actor, {
    entryDate: soldAt,
    description: `بيع نقطة بيع ${sale.number}`,
    reference: sale.number,
    sourceType: "POS_SALE",
    sourceId: sale.id,
    currencyCode: settings.currencyCode,
    lines: journalLines,
  });

  const cashMovementId = randomUUID();
  const cashMovementNumber = `CM-${sale.number}`;
  await tx.cashMovement.create({
    data: {
      id: cashMovementId,
      number: cashMovementNumber,
      direction: "RECEIPT",
      sourceType: "POS_SALE",
      sourceId: sale.id,
      financeCashAccountId: cashAccount.id,
      paymentMethodId: paymentMethod.id,
      counterAccountId: salesMapping.chartAccountId,
      journalEntryId: journal.id,
      posSaleId: sale.id,
      amount: saleTotal,
      currencyCode: settings.currencyCode,
      reference: input.reference,
      notes: `تحصيل عملية البيع ${sale.number}.`,
      occurredAt: soldAt,
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
    },
  });

  await tx.auditLog.create({
    data: {
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: "POS_SALE_COMPLETED",
      entityType: "POS_SALE",
      entityId: sale.id,
      summary: `إتمام بيع ${sale.number} بقيمة ${saleTotal.toFixed(2)} ${settings.currencyCode}.`,
      afterData: {
        number: sale.number,
        subtotal: subtotalTotal.toFixed(2),
        discountTotal: discountTotal.toFixed(2),
        total: saleTotal.toFixed(2),
        totalCost: costTotal.toFixed(2),
        currencyCode: settings.currencyCode,
        cashierName: actor.name,
        cashierSessionNumber: cashierSession.number,
        itemCount: preparedLines.length,
        quantityCount: preparedLines.reduce((sum, line) => sum + line.quantity.toNumber(), 0),
        paymentMethod: paymentMethod.name,
        cashAccount: cashAccount.name,
        cashMovementNumber,
        journalEntryNumber: journal.number,
      },
    },
  });

  const completed = await tx.posSale.findUniqueOrThrow({
    where: { id: sale.id },
    include: POS_SALE_INCLUDE,
  });
  return saleDto(completed);
}

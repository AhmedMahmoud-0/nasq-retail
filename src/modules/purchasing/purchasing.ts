import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import { postPurchaseInvoiceJournalTx, postPurchaseReceiptJournalTx } from "@/modules/accounting/journal-entries";
import { postPurchasePaymentCashMovementTx } from "@/modules/accounting/cash-management";
import { findPrimaryWarehouse } from "@/modules/inventory/inventory-management";
import { calculateLandedUnitCost, calculateMovingWeightedAverageCost, calculateMovementTotalCost } from "@/modules/inventory/cost-calculations";
import type {
  CreatePurchaseInvoiceInput,
  CreatePurchasePaymentInput,
  CreatePurchaseReceiptInput,
} from "./validation";

const MAX_MONEY = new Prisma.Decimal("9999999999.99");
const MAX_QUANTITY = new Prisma.Decimal("999999999.999");

type Actor = { id: string; name: string; email: string; isActive: boolean };

function purchasingError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode, exposeMessage: true });
}

function fixedMoney(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

function fixedQuantity(value: Prisma.Decimal): string {
  return value.toFixed(3);
}

function fixedUnitCost(value: Prisma.Decimal | null): string | null {
  return value?.toFixed(4) ?? null;
}

function makeDocumentNumber(prefix: "PUR" | "GRN", date: Date): string {
  const day = date.toISOString().slice(0, 10).replaceAll("-", "");
  return `${prefix}-${day}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

async function loadActor(tx: Prisma.TransactionClient, actorUserId: string): Promise<Actor> {
  const actor = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { id: true, name: true, email: true, isActive: true },
  });
  if (!actor || !actor.isActive) {
    purchasingError("المستخدم المنفذ غير موجود أو غير نشط.", "PURCHASING_ACTOR_INVALID", 403);
  }
  return actor;
}

async function lockPurchaseInvoice(tx: Prisma.TransactionClient, invoiceId: string) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "PurchaseInvoice" WHERE "id" = ${invoiceId} FOR UPDATE
  `);
  if (!locked.length) purchasingError("فاتورة الشراء غير موجودة.", "PURCHASE_INVOICE_NOT_FOUND", 404);
  return tx.purchaseInvoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { supplier: { select: { id: true, name: true } } } });
}

async function lockInventoryBalance(tx: Prisma.TransactionClient, warehouseId: string, variantId: string) {
  const balance = await tx.inventoryBalance.upsert({
    where: { warehouseId_variantId: { warehouseId, variantId } },
    create: { warehouseId, variantId, onHand: 0, reserved: 0, minimumQuantity: 0 },
    update: {},
    select: { id: true },
  });
  await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT "id" FROM "InventoryBalance" WHERE "id" = ${balance.id} FOR UPDATE
  `);
  return tx.inventoryBalance.findUniqueOrThrow({ where: { id: balance.id } });
}

async function writePurchaseAudit(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  beforeData: Prisma.InputJsonValue | null,
  afterData: Prisma.InputJsonValue,
) {
  await tx.auditLog.create({
    data: {
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action,
      entityType,
      entityId,
      summary,
      beforeData: beforeData ?? undefined,
      afterData,
    },
  });
}

function ensureMoneyLimit(value: Prisma.Decimal, label: string) {
  if (value.isNegative() || value.greaterThan(MAX_MONEY)) {
    purchasingError(`${label} يتجاوز الحد المالي المسموح.`, "PURCHASE_AMOUNT_LIMIT_EXCEEDED", 400);
  }
}

export async function listPurchasingVariants(search = "") {
  const normalizedSearch = search.trim().slice(0, 100);
  const variants = await getPrismaClient().productVariant.findMany({
    where: {
      isActive: true,
      product: { isActive: true },
      ...(normalizedSearch ? {
        OR: [
          { sku: { contains: normalizedSearch, mode: "insensitive" } },
          { barcode: { contains: normalizedSearch, mode: "insensitive" } },
          { product: { name: { contains: normalizedSearch, mode: "insensitive" } } },
        ],
      } : {}),
    },
    orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
    take: 300,
    select: {
      id: true,
      sku: true,
      barcode: true,
      product: { select: { id: true, name: true } },
      attributeValues: {
        orderBy: { attributeId: "asc" },
        select: {
          attributeValue: {
            select: { value: true, attribute: { select: { name: true } } },
          },
        },
      },
    },
  });
  return variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    barcode: variant.barcode,
    productId: variant.product.id,
    productName: variant.product.name,
    attributes: variant.attributeValues.map((link) => `${link.attributeValue.attribute.name}: ${link.attributeValue.value}`),
    label: `${variant.product.name} · ${variant.sku}${variant.attributeValues.length ? ` · ${variant.attributeValues.map((link) => link.attributeValue.value).join(" / ")}` : ""}`,
  }));
}

export async function createPurchaseInvoice(input: CreatePurchaseInvoiceInput, actorUserId: string) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "StoreSettings" WHERE "id" = 'default' FOR SHARE`);
    const businessSettings = await tx.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } });
    if (!businessSettings?.currencyCode) purchasingError("حدد عملة النشاط قبل إنشاء فواتير الشراء.", "PURCHASE_CURRENCY_MISSING", 409);
    const supplier = await tx.supplier.findUnique({
      where: { id: input.supplierId },
      select: { id: true, name: true, isActive: true },
    });
    if (!supplier) purchasingError("المورد المحدد غير موجود.", "PURCHASE_SUPPLIER_NOT_FOUND", 404);
    if (!supplier.isActive) purchasingError("لا يمكن إنشاء فاتورة لمورد غير نشط.", "PURCHASE_SUPPLIER_INACTIVE", 409);

    const variantIds = input.items.map((item) => item.variantId);
    const variants = await tx.productVariant.findMany({
      where: { id: { in: variantIds }, isActive: true, product: { isActive: true } },
      select: { id: true, sku: true, product: { select: { name: true } } },
    });
    const variantsById = new Map(variants.map((variant) => [variant.id, variant]));
    if (variantsById.size !== variantIds.length) {
      purchasingError("أحد المتغيرات غير موجود أو غير نشط. راجع الأصناف المحددة.", "PURCHASE_VARIANT_UNAVAILABLE", 409);
    }

    let subtotal = new Prisma.Decimal(0);
    let lineDiscountTotal = new Prisma.Decimal(0);
    const invoiceLines = input.items.map((item) => {
      const variant = variantsById.get(item.variantId);
      if (!variant) purchasingError("المتغير المحدد غير موجود.", "PURCHASE_VARIANT_NOT_FOUND", 404);
      const quantity = new Prisma.Decimal(item.quantity);
      const unitCost = new Prisma.Decimal(item.unitCost);
      const lineSubtotal = quantity.mul(unitCost).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const discountAmount = new Prisma.Decimal(item.discountAmount);
      if (discountAmount.greaterThan(lineSubtotal)) {
        purchasingError(`خصم الصنف ${variant.sku} أكبر من إجمالي قيمته.`, "PURCHASE_LINE_DISCOUNT_EXCEEDED", 400);
      }
      const lineTotal = lineSubtotal.minus(discountAmount);
      ensureMoneyLimit(lineSubtotal, "إجمالي الصنف");
      ensureMoneyLimit(lineTotal, "صافي الصنف");
      subtotal = subtotal.plus(lineSubtotal);
      lineDiscountTotal = lineDiscountTotal.plus(discountAmount);
      return {
        variantId: variant.id,
        productName: variant.product.name,
        sku: variant.sku,
        quantity,
        unitCost,
        discountAmount,
        subtotal: lineSubtotal,
        total: lineTotal,
      };
    });

    const discountAmount = new Prisma.Decimal(input.discountAmount);
    const expensesAmount = new Prisma.Decimal(input.expensesAmount);
    const totalDiscounts = lineDiscountTotal.plus(discountAmount);
    if (totalDiscounts.greaterThan(subtotal)) {
      purchasingError("إجمالي الخصومات يتجاوز قيمة الأصناف.", "PURCHASE_DISCOUNT_EXCEEDED", 400);
    }
    const total = subtotal.minus(totalDiscounts).plus(expensesAmount);
    ensureMoneyLimit(subtotal, "الإجمالي قبل الخصم");
    ensureMoneyLimit(total, "إجمالي الفاتورة");
    if (!total.greaterThan(0)) purchasingError("إجمالي الفاتورة يجب أن يكون أكبر من صفر.", "PURCHASE_TOTAL_INVALID", 400);

    const invoiceNetMerchandiseTotal = invoiceLines.reduce((sum, item) => sum.plus(item.total), new Prisma.Decimal(0));
    const invoiceTotalQuantity = invoiceLines.reduce((sum, item) => sum.plus(item.quantity), new Prisma.Decimal(0));
    const invoiceLinesWithLandedCost = invoiceLines.map((item) => ({
      ...item,
      landedUnitCost: calculateLandedUnitCost({
        itemNetTotal: item.total,
        invoiceNetMerchandiseTotal,
        invoiceDiscount: discountAmount,
        invoiceExpenses: expensesAmount,
        itemQuantity: item.quantity,
        invoiceTotalQuantity,
      }),
    }));

    const warehouse = await findPrimaryWarehouse(tx);
    const actor = await loadActor(tx, actorUserId);
    const invoice = await tx.purchaseInvoice.create({
      data: {
        number: makeDocumentNumber("PUR", new Date(input.invoiceDate)),
        supplierInvoiceNumber: input.supplierInvoiceNumber,
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        status: "DRAFT",
        invoiceDate: new Date(input.invoiceDate),
        currencyCode: businessSettings.currencyCode,
        notes: input.notes,
        subtotal,
        lineDiscountTotal,
        discountAmount,
        expensesAmount,
        total,
        createdByUserId: actor.id,
        creatorName: actor.name,
        items: { create: invoiceLinesWithLandedCost },
      },
      select: { id: true, number: true, total: true },
    });

    await writePurchaseAudit(
      tx,
      actor,
      "PURCHASE_INVOICE_CREATED",
      "PURCHASE_INVOICE",
      invoice.id,
      `إنشاء مسودة فاتورة شراء ${invoice.number} للمورد ${supplier.name}.`,
      null,
      {
        number: invoice.number,
        supplierId: supplier.id,
        supplierName: supplier.name,
        warehouseId: warehouse.id,
        subtotal: fixedMoney(subtotal),
        lineDiscountTotal: fixedMoney(lineDiscountTotal),
        discountAmount: fixedMoney(discountAmount),
        expensesAmount: fixedMoney(expensesAmount),
        total: fixedMoney(total),
        itemCount: invoiceLines.length,
      },
    );
      return { id: invoice.id, number: invoice.number, total: fixedMoney(invoice.total) };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      purchasingError("رقم فاتورة المورد مسجل بالفعل لهذا المورد.", "PURCHASE_SUPPLIER_INVOICE_DUPLICATE", 409);
    }
    throw error;
  }
}

export async function listPurchaseInvoices(search = "") {
  const prisma = getPrismaClient();
  const normalizedSearch = search.trim().slice(0, 100);
  const where = normalizedSearch ? {
    OR: [
      { number: { contains: normalizedSearch, mode: "insensitive" as const } },
      { supplierInvoiceNumber: { contains: normalizedSearch, mode: "insensitive" as const } },
      { supplier: { name: { contains: normalizedSearch, mode: "insensitive" as const } } },
      { supplier: { code: { contains: normalizedSearch, mode: "insensitive" as const } } },
    ],
  } : {};
  const invoices = await prisma.purchaseInvoice.findMany({
    where,
    orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      number: true,
      supplierInvoiceNumber: true,
      status: true,
      invoiceDate: true,
      currencyCode: true,
      subtotal: true,
      lineDiscountTotal: true,
      discountAmount: true,
      expensesAmount: true,
      total: true,
      supplier: { select: { id: true, code: true, name: true } },
      _count: { select: { items: true, receipts: true, payments: true } },
      payments: { select: { amount: true } },
    },
  });
  return invoices.map((invoice) => {
    const paid = invoice.payments.reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
    return {
      id: invoice.id,
      number: invoice.number,
      supplierInvoiceNumber: invoice.supplierInvoiceNumber,
      supplier: invoice.supplier,
      status: invoice.status,
      invoiceDate: invoice.invoiceDate.toISOString(),
      currencyCode: invoice.currencyCode,
      subtotal: fixedMoney(invoice.subtotal),
      lineDiscountTotal: fixedMoney(invoice.lineDiscountTotal),
      discountAmount: fixedMoney(invoice.discountAmount),
      expensesAmount: fixedMoney(invoice.expensesAmount),
      total: fixedMoney(invoice.total),
      paid: fixedMoney(paid),
      remaining: fixedMoney(invoice.total.minus(paid)),
      itemCount: invoice._count.items,
      receiptCount: invoice._count.receipts,
      paymentCount: invoice._count.payments,
    };
  });
}

export async function getPurchaseInvoiceDetails(invoiceId: string) {
  const invoice = await getPrismaClient().purchaseInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      supplier: { select: { id: true, code: true, name: true, phone: true, contactPerson: true } },
      warehouse: { select: { id: true, code: true, name: true } },
      createdBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          receiptItems: { select: { quantity: true } },
          variant: {
            select: {
              attributeValues: {
                orderBy: { attributeId: "asc" },
                select: { attributeValue: { select: { value: true, attribute: { select: { name: true } } } } },
              },
            },
          },
        },
      },
      receipts: {
        orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
        include: { items: { select: { id: true, productName: true, sku: true, quantity: true, unitCostAtReceipt: true } } },
      },
      payments: {
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
        include: { cashMovement: { include: { financeCashAccount: { select: { name: true } }, paymentMethod: { select: { name: true } }, journalEntry: { select: { number: true } } } } },
      },
    },
  });
  if (!invoice) purchasingError("فاتورة الشراء غير موجودة.", "PURCHASE_INVOICE_NOT_FOUND", 404);

  const paid = invoice.payments.reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
  const items = invoice.items.map((item) => {
    const received = item.receiptItems.reduce((sum, receipt) => sum.plus(receipt.quantity), new Prisma.Decimal(0));
    return {
      id: item.id,
      variantId: item.variantId,
      productName: item.productName,
      sku: item.sku,
      attributes: item.variant.attributeValues.map((link) => `${link.attributeValue.attribute.name}: ${link.attributeValue.value}`),
      quantity: fixedQuantity(item.quantity),
      receivedQuantity: fixedQuantity(received),
      remainingQuantity: fixedQuantity(item.quantity.minus(received)),
      unitCost: fixedMoney(item.unitCost),
      landedUnitCost: fixedUnitCost(item.landedUnitCost),
      discountAmount: fixedMoney(item.discountAmount),
      subtotal: fixedMoney(item.subtotal),
      total: fixedMoney(item.total),
    };
  });

  return {
    invoice: {
      id: invoice.id,
      number: invoice.number,
      supplierInvoiceNumber: invoice.supplierInvoiceNumber,
      supplier: invoice.supplier,
      warehouse: invoice.warehouse,
      status: invoice.status,
      invoiceDate: invoice.invoiceDate.toISOString(),
      currencyCode: invoice.currencyCode,
      notes: invoice.notes,
      subtotal: fixedMoney(invoice.subtotal),
      lineDiscountTotal: fixedMoney(invoice.lineDiscountTotal),
      discountAmount: fixedMoney(invoice.discountAmount),
      expensesAmount: fixedMoney(invoice.expensesAmount),
      total: fixedMoney(invoice.total),
      paid: fixedMoney(paid),
      remaining: fixedMoney(invoice.total.minus(paid)),
      creatorName: invoice.creatorName,
      approverName: invoice.approverName,
      approvedAt: invoice.approvedAt?.toISOString() ?? null,
      createdAt: invoice.createdAt.toISOString(),
      updatedAt: invoice.updatedAt.toISOString(),
      items,
      receipts: invoice.receipts.map((receipt) => ({
        id: receipt.id,
        number: receipt.number,
        notes: receipt.notes,
        receivedAt: receipt.receivedAt.toISOString(),
        actorName: receipt.actorName,
        items: receipt.items.map((item) => ({
          id: item.id,
          productName: item.productName,
          sku: item.sku,
          quantity: fixedQuantity(item.quantity),
          unitCostAtReceipt: fixedUnitCost(item.unitCostAtReceipt),
        })),
      })),
      payments: invoice.payments.map((payment) => ({
        id: payment.id,
        amount: fixedMoney(payment.amount),
        method: payment.method,
        paymentMethodName: payment.cashMovement?.paymentMethod.name ?? null,
        reference: payment.reference,
        notes: payment.notes,
        paidAt: payment.paidAt.toISOString(),
        actorName: payment.actorName,
        cashAccountName: payment.cashMovement?.financeCashAccount.name ?? null,
        journalEntryNumber: payment.cashMovement?.journalEntry.number ?? null,
      })),
    },
  };
}

export async function approvePurchaseInvoice(invoiceId: string, actorUserId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const invoice = await lockPurchaseInvoice(tx, invoiceId);
    if (invoice.status !== "DRAFT") {
      purchasingError("لا يمكن اعتماد الفاتورة إلا وهي في حالة مسودة.", "PURCHASE_INVOICE_NOT_DRAFT", 409);
    }
    const invoiceCurrencyCode = invoice.currencyCode;
    if (!invoiceCurrencyCode) {
      purchasingError("هذه فاتورة قديمة لا تحتوي على عملة محفوظة. لا يمكن ترحيلها تلقائيًا؛ أعد إدخالها بعملة النشاط الحالية أو سوِّها ضمن الأرصدة الافتتاحية.", "PURCHASE_INVOICE_CURRENCY_UNKNOWN", 409);
    }
    const actor = await loadActor(tx, actorUserId);
    const updated = await tx.purchaseInvoice.update({
      where: { id: invoice.id },
      data: { status: "APPROVED", approvedByUserId: actor.id, approverName: actor.name, approvedAt: new Date() },
      select: { id: true, number: true, supplierId: true, total: true },
    });
    await tx.supplierLedgerEntry.create({
      data: {
        supplierId: updated.supplierId,
        entryType: "INVOICE",
        amount: updated.total,
        reference: updated.number,
        note: "فاتورة شراء معتمدة.",
        sourceType: "PURCHASE_INVOICE",
        sourceId: updated.id,
        purchaseInvoiceId: updated.id,
        occurredAt: invoice.invoiceDate,
      },
    });
    await postPurchaseInvoiceJournalTx(tx, actor, {
      id: updated.id,
      number: updated.number,
      invoiceDate: invoice.invoiceDate,
      currencyCode: invoiceCurrencyCode,
      total: updated.total,
    });
    await writePurchaseAudit(
      tx, actor, "PURCHASE_INVOICE_APPROVED", "PURCHASE_INVOICE", updated.id,
      `اعتماد فاتورة الشراء ${updated.number}.`,
      { status: "DRAFT" },
      { status: "APPROVED", total: fixedMoney(updated.total), supplierId: updated.supplierId },
    );
    return { id: updated.id, status: "APPROVED" as const };
  });
}

export async function recordPurchasePayment(
  invoiceId: string,
  input: CreatePurchasePaymentInput,
  actorUserId: string,
) {
  return getPrismaClient().$transaction(async (tx) => {
    const invoice = await lockPurchaseInvoice(tx, invoiceId);
    if (invoice.status === "DRAFT") {
      purchasingError("يجب اعتماد فاتورة الشراء قبل تسجيل الدفعات.", "PURCHASE_INVOICE_NOT_APPROVED", 409);
    }
    if (!invoice.currencyCode) {
      purchasingError("هذه الفاتورة لا تحتوي على عملة محفوظة. لا يمكن تسجيل دفعة عليها قبل تسوية عملتها ضمن إجراءات الانتقال المحاسبي.", "PURCHASE_INVOICE_CURRENCY_UNKNOWN", 409);
    }
    const actor = await loadActor(tx, actorUserId);
    const existingPayments = await tx.purchasePayment.aggregate({
      where: { purchaseInvoiceId: invoice.id },
      _sum: { amount: true },
    });
    const paidBefore = existingPayments._sum.amount ?? new Prisma.Decimal(0);
    const amount = new Prisma.Decimal(input.amount);
    const due = invoice.total.minus(paidBefore);
    if (!amount.greaterThan(0)) purchasingError("مبلغ الدفعة يجب أن يكون أكبر من صفر.", "PURCHASE_PAYMENT_AMOUNT_INVALID", 400);
    if (amount.greaterThan(due)) {
      purchasingError(`مبلغ الدفعة يتجاوز المتبقي ${fixedMoney(due)}.`, "PURCHASE_PAYMENT_EXCEEDS_DUE", 409);
    }

    const payment = await tx.purchasePayment.create({
      data: {
        purchaseInvoiceId: invoice.id,
        supplierId: invoice.supplierId,
        amount,
        method: input.method,
        reference: input.reference,
        notes: input.notes,
        paidAt: new Date(input.paidAt),
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
      },
      select: { id: true, amount: true, paidAt: true },
    });
    await tx.supplierLedgerEntry.create({
      data: {
        supplierId: invoice.supplierId,
        entryType: "PAYMENT",
        amount,
        reference: input.reference?.trim() || `PAY-${payment.id.slice(-8).toUpperCase()}`,
        note: input.notes ?? `دفعة على فاتورة الشراء ${invoice.number}.`,
        sourceType: "PURCHASE_PAYMENT",
        sourceId: payment.id,
        purchasePaymentId: payment.id,
        occurredAt: payment.paidAt,
      },
    });

    const paymentPosting = await postPurchasePaymentCashMovementTx(tx, actor, {
      paymentId: payment.id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      supplierId: invoice.supplierId,
      supplierName: invoice.supplier.name,
      cashAccountId: input.cashAccountId,
      methodCode: input.method,
      amount,
      reference: input.reference,
      notes: input.notes,
      paidAt: payment.paidAt,
      currencyCode: invoice.currencyCode,
    });

    const paidAfter = paidBefore.plus(amount);
    await writePurchaseAudit(
      tx, actor, "PURCHASE_PAYMENT_RECORDED", "PURCHASE_INVOICE", invoice.id,
      `تسجيل دفعة بقيمة ${fixedMoney(amount)} على فاتورة ${invoice.number}.`,
      { paid: fixedMoney(paidBefore), remaining: fixedMoney(due) },
      { paymentId: payment.id, amount: fixedMoney(amount), paid: fixedMoney(paidAfter), remaining: fixedMoney(invoice.total.minus(paidAfter)), method: input.method, cashMovementNumber: paymentPosting.number, journalEntryNumber: paymentPosting.journalEntryNumber },
    );
    return {
      paymentId: payment.id,
      amount: fixedMoney(amount),
      paid: fixedMoney(paidAfter),
      remaining: fixedMoney(invoice.total.minus(paidAfter)),
      cashMovementNumber: paymentPosting.number,
      journalEntryNumber: paymentPosting.journalEntryNumber,
    };
  });
}

export async function receivePurchaseGoods(
  invoiceId: string,
  input: CreatePurchaseReceiptInput,
  actorUserId: string,
) {
  return getPrismaClient().$transaction(async (tx) => {
    const invoice = await lockPurchaseInvoice(tx, invoiceId);
    if (invoice.status === "DRAFT") {
      purchasingError("يجب اعتماد فاتورة الشراء قبل استلام البضاعة.", "PURCHASE_INVOICE_NOT_APPROVED", 409);
    }
    const invoiceCurrencyCode = invoice.currencyCode;
    if (!invoiceCurrencyCode) {
      purchasingError("هذه فاتورة قديمة لا تحتوي على عملة محفوظة ولا يوجد لها قيد فاتورة موثوق. لا يمكن ترحيل استلامها تلقائيًا؛ سوِّ رصيدها ضمن إجراءات الانتقال المحاسبي أولًا.", "PURCHASE_INVOICE_CURRENCY_UNKNOWN", 409);
    }
    if (invoice.status === "RECEIVED") {
      purchasingError("تم استلام جميع كميات الفاتورة بالفعل.", "PURCHASE_INVOICE_ALREADY_RECEIVED", 409);
    }

    const actor = await loadActor(tx, actorUserId);
    const invoiceItems = await tx.purchaseInvoiceItem.findMany({
      where: { purchaseInvoiceId: invoice.id },
      select: { id: true, variantId: true, productName: true, sku: true, quantity: true, total: true, landedUnitCost: true },
    });
    const requestedIds = new Set(input.items.map((item) => item.invoiceItemId));
    const requestedItems = invoiceItems.filter((item) => requestedIds.has(item.id));
    const invoiceItemNetTotal = invoiceItems.reduce((sum, item) => sum.plus(item.total), new Prisma.Decimal(0));
    const invoiceItemTotalQuantity = invoiceItems.reduce((sum, item) => sum.plus(item.quantity), new Prisma.Decimal(0));
    const landedCostByItemId = new Map(invoiceItems.map((item) => [item.id, item.landedUnitCost ?? calculateLandedUnitCost({
      itemNetTotal: item.total,
      invoiceNetMerchandiseTotal: invoiceItemNetTotal,
      invoiceDiscount: invoice.discountAmount,
      invoiceExpenses: invoice.expensesAmount,
      itemQuantity: item.quantity,
      invoiceTotalQuantity: invoiceItemTotalQuantity,
    })]));
    const requestedById = new Map(input.items.map((item) => [item.invoiceItemId, item]));
    if (requestedItems.length !== input.items.length) {
      purchasingError("أحد بنود الاستلام لا ينتمي إلى فاتورة الشراء المحددة.", "PURCHASE_RECEIPT_ITEM_INVALID", 400);
    }
    const sortedItems = [...requestedItems].sort((a, b) => a.variantId.localeCompare(b.variantId));
    let receiptTotalCost = new Prisma.Decimal(0);
    const receiptNumber = makeDocumentNumber("GRN", new Date(input.receivedAt));
    const receipt = await tx.purchaseReceipt.create({
      data: {
        number: receiptNumber,
        purchaseInvoiceId: invoice.id,
        warehouseId: invoice.warehouseId,
        notes: input.notes,
        receivedAt: new Date(input.receivedAt),
        actorUserId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
      },
      select: { id: true, number: true },
    });

    for (const item of sortedItems) {
      const requestItem = requestedById.get(item.id);
      if (!requestItem) purchasingError("بيانات صنف الاستلام غير مكتملة.", "PURCHASE_RECEIPT_ITEM_INVALID", 400);
      const quantity = new Prisma.Decimal(requestItem.quantity);
      const receivedAggregate = await tx.purchaseReceiptItem.aggregate({
        where: { purchaseInvoiceItemId: item.id },
        _sum: { quantity: true },
      });
      const receivedBefore = receivedAggregate._sum.quantity ?? new Prisma.Decimal(0);
      const remaining = item.quantity.minus(receivedBefore);
      if (!quantity.greaterThan(0) || quantity.greaterThan(remaining)) {
        purchasingError(`كمية استلام ${item.sku} تتجاوز المتبقي ${fixedQuantity(remaining)}.`, "PURCHASE_RECEIPT_QUANTITY_EXCEEDED", 409);
      }
      if (quantity.greaterThan(MAX_QUANTITY)) {
        purchasingError("كمية الاستلام تتجاوز الحد المسموح.", "PURCHASE_RECEIPT_QUANTITY_LIMIT_EXCEEDED", 400);
      }

      const balance = await lockInventoryBalance(tx, invoice.warehouseId, item.variantId);
      const before = balance.onHand;
      const after = before.plus(quantity);
      if (after.greaterThan(MAX_QUANTITY)) {
        purchasingError(`استلام ${item.sku} سيتجاوز سعة المخزون.`, "PURCHASE_STOCK_BALANCE_LIMIT_EXCEEDED", 409);
      }
      const unitCostAtReceipt = landedCostByItemId.get(item.id);
      if (!unitCostAtReceipt) purchasingError("تعذر تحديد تكلفة الوحدة المستلمة.", "PURCHASE_RECEIPT_COST_UNAVAILABLE", 409);
      const nextAverageCost = calculateMovingWeightedAverageCost({
        existingQuantity: before,
        existingUnitCost: balance.movingAverageUnitCost,
        incomingQuantity: quantity,
        incomingUnitCost: unitCostAtReceipt,
      });
      await tx.inventoryBalance.update({
        where: { id: balance.id },
        data: { onHand: after, movingAverageUnitCost: nextAverageCost },
      });
      const receiptItem = await tx.purchaseReceiptItem.create({
        data: {
          receiptId: receipt.id,
          purchaseInvoiceItemId: item.id,
          variantId: item.variantId,
          productName: item.productName,
          sku: item.sku,
          quantity,
          unitCostAtReceipt,
        },
        select: { id: true },
      });
      const movementTotalCost = calculateMovementTotalCost(quantity, unitCostAtReceipt);
      if (movementTotalCost) receiptTotalCost = receiptTotalCost.plus(movementTotalCost);
      const movement = await tx.stockMovement.create({
        data: {
          warehouseId: invoice.warehouseId,
          variantId: item.variantId,
          productName: item.productName,
          sku: item.sku,
          type: "RECEIPT",
          direction: "IN",
          quantity,
          balanceBefore: before,
          balanceAfter: after,
          unitCost: unitCostAtReceipt,
          totalCost: movementTotalCost,
          reason: `استلام بضاعة من فاتورة الشراء ${invoice.number}.`,
          reference: receipt.number,
          actorUserId: actor.id,
          actorName: actor.name,
          actorEmail: actor.email,
        },
        select: { id: true },
      });
      await writePurchaseAudit(
        tx, actor, "PURCHASE_STOCK_RECEIVED", "STOCK_MOVEMENT", movement.id,
        `استلام ${fixedQuantity(quantity)} من ${item.sku} ضمن الفاتورة ${invoice.number}.`,
        { onHand: fixedQuantity(before), movingAverageUnitCost: fixedUnitCost(balance.movingAverageUnitCost) },
        {
          onHand: fixedQuantity(after),
          quantity: fixedQuantity(quantity),
          unitCostAtReceipt: unitCostAtReceipt.toFixed(4),
          movingAverageUnitCost: fixedUnitCost(nextAverageCost),
          inventoryValue: nextAverageCost === null ? null : calculateMovementTotalCost(after, nextAverageCost)?.toFixed(2),
          receiptNumber: receipt.number,
          receiptItemId: receiptItem.id,
        },
      );
    }

    const refreshedItems = await tx.purchaseInvoiceItem.findMany({
      where: { purchaseInvoiceId: invoice.id },
      select: {
        id: true,
        quantity: true,
        receiptItems: { select: { quantity: true } },
      },
    });
    const allReceived = refreshedItems.every((item) => {
      const received = item.receiptItems.reduce((sum, receiptItem) => sum.plus(receiptItem.quantity), new Prisma.Decimal(0));
      return received.greaterThanOrEqualTo(item.quantity);
    });
    const updated = await tx.purchaseInvoice.update({
      where: { id: invoice.id },
      data: { status: allReceived ? "RECEIVED" : "PARTIALLY_RECEIVED" },
      select: { id: true, status: true },
    });
    await postPurchaseReceiptJournalTx(tx, actor, {
      id: receipt.id,
      number: receipt.number,
      invoiceNumber: invoice.number,
      currencyCode: invoiceCurrencyCode,
      receivedAt: new Date(input.receivedAt),
      totalCost: receiptTotalCost,
    });
    await writePurchaseAudit(
      tx, actor, "PURCHASE_RECEIPT_POSTED", "PURCHASE_INVOICE", invoice.id,
      `تسجيل مستند الاستلام ${receipt.number} للفاتورة ${invoice.number}.`,
      { status: invoice.status },
      { receiptId: receipt.id, receiptNumber: receipt.number, status: updated.status, itemCount: sortedItems.length },
    );
    return { receiptId: receipt.id, receiptNumber: receipt.number, status: updated.status };
  });
}

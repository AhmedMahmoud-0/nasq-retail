import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  approvePurchaseInvoice,
  createPurchaseInvoice,
  getPurchaseInvoiceDetails,
  receivePurchaseGoods,
  recordPurchasePayment,
} from "../../src/modules/purchasing/purchasing";
import { createStockMovement, reverseStockMovement } from "../../src/modules/inventory/stock-movements";
import { recordCashMovement } from "../../src/modules/accounting/cash-management";
import {
  parseCreatePurchaseInvoiceInput,
  parseCreatePurchasePaymentInput,
  parseCreatePurchaseReceiptInput,
} from "../../src/modules/purchasing/validation";
import { testPrisma } from "../helpers/auth.test-config";

type JournalWithTotals = {
  status: string;
  totalDebit: { toFixed(decimalPlaces?: number): string };
  totalCredit: { toFixed(decimalPlaces?: number): string };
};

function expectPostedJournalTotals(journal: JournalWithTotals, debit: string, credit: string) {
  expect(journal.status).toBe("POSTED");
  expect(journal.totalDebit.toFixed(2)).toBe(debit);
  expect(journal.totalCredit.toFixed(2)).toBe(credit);
}

describe("purchase invoices, supplier payments and stock receipts", () => {
  it("approves a purchase, records a partial payment and receives quantities partially then fully", async () => {
    // Purchasing creates retained immutable financial history, so this test fixture
    // establishes the business currency once instead of restoring a null currency.
    const businessSettings = await testPrisma.storeSettings.findUnique({
      where: { id: "default" },
      select: { currencyCode: true },
    });
    if (!businessSettings) throw new Error("Initial business settings are missing. Run npm run db:seed before integration tests.");
    if (!businessSettings.currencyCode) {
      await testPrisma.storeSettings.update({ where: { id: "default" }, data: { currencyCode: "EGP" } });
    }

    const suffix = randomUUID();
    const actorId = `purchase-test-user-${suffix}`;
    const supplierCode = `PUR-${suffix.slice(0, 8).toUpperCase()}`;
    const categoryId = `purchase-category-${suffix}`;
    const productId = `purchase-product-${suffix}`;
    const variantId = `purchase-variant-${suffix}`;
    const sku = `PUR-SKU-${suffix.slice(0, 8).toUpperCase()}`;
    const now = new Date();
    const warehouse = await testPrisma.warehouse.findFirstOrThrow({
      where: { isPrimary: true, isActive: true, branch: { isPrimary: true, isActive: true } },
      select: { id: true },
    });
    const cashAccount = await testPrisma.financeCashAccount.findFirstOrThrow({ where: { type: "CASH", isActive: true, isDefault: true }, select: { id: true } });

    await testPrisma.user.create({ data: {
      id: actorId, name: "اختبار المشتريات", email: `purchase-${suffix}@example.test`,
      emailVerified: false, createdAt: now, updatedAt: now, isActive: true,
    } });
    const supplier = await testPrisma.supplier.create({ data: { code: supplierCode, name: "مورد اختبار المشتريات" } });
    await testPrisma.category.create({ data: { id: categoryId, name: `تصنيف مشتريات ${suffix.slice(0, 6)}`, slug: `purchase-${suffix}`, isActive: true } });
    await testPrisma.product.create({ data: {
      id: productId, name: `منتج مشتريات ${suffix.slice(0, 6)}`, slug: `purchase-product-${suffix}`,
      categoryId, basePrice: "250.00", isActive: true, isPublished: true,
    } });
    await testPrisma.productVariant.create({ data: {
      id: variantId, productId, sku, combinationKey: `purchase-${suffix}`, isActive: true,
    } });
    const cashPaymentMethod = await testPrisma.financePaymentMethod.findUniqueOrThrow({ where: { code: "CASH" }, select: { id: true } });
    const equityAccount = await testPrisma.chartAccount.findFirstOrThrow({ where: { type: "EQUITY", isActive: true, isGroup: false }, select: { id: true } });
    await recordCashMovement({
      direction: "RECEIPT", financeCashAccountId: cashAccount.id, paymentMethodId: cashPaymentMethod.id,
      counterAccountId: equityAccount.id, amount: "10000.00", reference: `FUND-${suffix.slice(0, 8)}`,
      notes: "رصيد افتتاحي افتراضي لحساب خزينة اختبار المشتريات", occurredAt: now.toISOString(),
    }, actorId);

    const invoiceInput = parseCreatePurchaseInvoiceInput({
      supplierId: supplier.id,
      supplierInvoiceNumber: `SUP-INV-${suffix.slice(0, 8)}`,
      invoiceDate: now.toISOString(),
      discountAmount: "0.00",
      expensesAmount: "0.00",
      notes: "اختبار شراء مع دفعة جزئية واستلام جزئي",
      items: [{ variantId, quantity: "5.000", unitCost: "100.00", discountAmount: "0.00" }],
    });

    const created = await createPurchaseInvoice(invoiceInput, actorId);
    const draft = await getPurchaseInvoiceDetails(created.id);
    expect(draft.invoice.status).toBe("DRAFT");
    expect(draft.invoice.total).toBe("500.00");
    expect(draft.invoice.currencyCode).toBeTruthy();
    expect(draft.invoice.remaining).toBe("500.00");
    expect(await testPrisma.inventoryBalance.findUnique({ where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } } })).toBeNull();
    expect(await testPrisma.supplierLedgerEntry.count({ where: { supplierId: supplier.id } })).toBe(0);

    await approvePurchaseInvoice(created.id, actorId);
    expect(await testPrisma.supplierLedgerEntry.findFirst({ where: { purchaseInvoiceId: created.id, entryType: "INVOICE" } })).toBeTruthy();
    const invoiceJournal = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "PURCHASE_INVOICE", sourceId: created.id } },
      include: { lines: true },
    });
    expectPostedJournalTotals(invoiceJournal, "500.00", "500.00");
    expect(invoiceJournal.currencyCode).toBe(draft.invoice.currencyCode);
    expect(invoiceJournal.lines.map((line) => [line.accountCodeSnapshot, line.debit.toFixed(2), line.credit.toFixed(2)]))
      .toEqual([["1210", "500.00", "0.00"], ["2100", "0.00", "500.00"]]);

    // Legacy approved invoices without a currency snapshot must never create cash
    // movements or journals using an empty currency code.
    await testPrisma.purchaseInvoice.update({ where: { id: created.id }, data: { currencyCode: null } });
    await expect(recordPurchasePayment(created.id, parseCreatePurchasePaymentInput({
      amount: "10.00", method: "CASH", cashAccountId: cashAccount.id, paidAt: now.toISOString(),
    }), actorId)).rejects.toThrow("لا تحتوي على عملة محفوظة");
    expect(await testPrisma.purchasePayment.count({ where: { purchaseInvoiceId: created.id } })).toBe(0);
    expect(await testPrisma.cashMovement.count({ where: { purchaseInvoiceId: created.id } })).toBe(0);
    await testPrisma.purchaseInvoice.update({ where: { id: created.id }, data: { currencyCode: draft.invoice.currencyCode } });

    await expect(testPrisma.purchaseInvoiceItem.update({
      where: { id: draft.invoice.items[0]!.id }, data: { unitCost: "110.00" },
    })).rejects.toThrow("immutable");

    const payment = await recordPurchasePayment(created.id, parseCreatePurchasePaymentInput({
      amount: "125.00", method: "BANK_TRANSFER", cashAccountId: cashAccount.id, reference: `BANK-${suffix.slice(0, 8)}`, paidAt: now.toISOString(),
    }), actorId);
    expect(payment).toMatchObject({ paid: "125.00", remaining: "375.00" });
    const paymentJournal = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "PURCHASE_PAYMENT", sourceId: payment.paymentId } },
      include: { lines: true },
    });
    expectPostedJournalTotals(paymentJournal, "125.00", "125.00");
    expect(await testPrisma.cashMovement.findUnique({ where: { purchasePaymentId: payment.paymentId } })).toMatchObject({
      direction: "PAYMENT", financeCashAccountId: cashAccount.id, journalEntryId: paymentJournal.id,
    });
    await expect(testPrisma.purchasePayment.update({
      where: { id: payment.paymentId }, data: { amount: "126.00" },
    })).rejects.toThrow("append-only");
    await expect(recordPurchasePayment(created.id, parseCreatePurchasePaymentInput({
      amount: "400.00", method: "CASH", cashAccountId: cashAccount.id, paidAt: now.toISOString(),
    }), actorId)).rejects.toThrow("يتجاوز المتبقي");

    const firstDetails = await getPurchaseInvoiceDetails(created.id);
    const invoiceItemId = firstDetails.invoice.items[0]!.id;
    const partial = await receivePurchaseGoods(created.id, parseCreatePurchaseReceiptInput({
      receivedAt: now.toISOString(), items: [{ invoiceItemId, quantity: "2.000" }],
    }), actorId);
    expect(partial.status).toBe("PARTIALLY_RECEIVED");
    const partialReceiptJournal = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "PURCHASE_RECEIPT", sourceId: partial.receiptId } },
      include: { lines: true },
    });
    expectPostedJournalTotals(partialReceiptJournal, "200.00", "200.00");
    expect(partialReceiptJournal.lines.map((line) => [line.accountCodeSnapshot, line.debit.toFixed(2), line.credit.toFixed(2)]))
      .toEqual([["1200", "200.00", "0.00"], ["1210", "0.00", "200.00"]]);
    const afterPartial = await testPrisma.inventoryBalance.findUniqueOrThrow({ where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } } });
    expect(afterPartial.onHand.toFixed(3)).toBe("2.000");
    expect((await getPurchaseInvoiceDetails(created.id)).invoice.items[0]!.remainingQuantity).toBe("3.000");

    await expect(receivePurchaseGoods(created.id, parseCreatePurchaseReceiptInput({
      receivedAt: now.toISOString(), items: [{ invoiceItemId, quantity: "4.000" }],
    }), actorId)).rejects.toThrow("تتجاوز المتبقي");

    const completed = await receivePurchaseGoods(created.id, parseCreatePurchaseReceiptInput({
      receivedAt: now.toISOString(), items: [{ invoiceItemId, quantity: "3.000" }],
    }), actorId);
    expect(completed.status).toBe("RECEIVED");
    const finalReceiptJournal = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "PURCHASE_RECEIPT", sourceId: completed.receiptId } },
      select: { totalDebit: true, totalCredit: true, status: true },
    });
    expectPostedJournalTotals(finalReceiptJournal, "300.00", "300.00");
    const finalDetails = await getPurchaseInvoiceDetails(created.id);
    expect(finalDetails.invoice.items[0]!.receivedQuantity).toBe("5.000");
    expect(finalDetails.invoice.items[0]!.remainingQuantity).toBe("0.000");
    expect(finalDetails.invoice.paid).toBe("125.00");
    expect(finalDetails.invoice.remaining).toBe("375.00");
    const finalBalance = await testPrisma.inventoryBalance.findUniqueOrThrow({ where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } } });
    expect(finalBalance.onHand.toFixed(3)).toBe("5.000");
    expect(await testPrisma.stockMovement.count({ where: { warehouseId: warehouse.id, variantId, type: "RECEIPT", reference: { startsWith: "GRN-" } } })).toBe(2);
    expect(await testPrisma.supplierLedgerEntry.count({ where: { supplierId: supplier.id } })).toBe(2);
    expect(finalBalance.movingAverageUnitCost?.toFixed(4)).toBe("100.0000");

    const secondInvoice = await createPurchaseInvoice(parseCreatePurchaseInvoiceInput({
      supplierId: supplier.id,
      supplierInvoiceNumber: `SUP-INV-2-${suffix.slice(0, 8)}`,
      invoiceDate: now.toISOString(),
      discountAmount: "50.00",
      expensesAmount: "20.00",
      notes: "اختبار المتوسط المرجح بتكلفة شراء مختلفة",
      items: [{ variantId, quantity: "5.000", unitCost: "120.00", discountAmount: "25.00" }],
    }), actorId);
    expect(secondInvoice.total).toBe("545.00");
    await approvePurchaseInvoice(secondInvoice.id, actorId);
    const secondInvoiceJournal = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "PURCHASE_INVOICE", sourceId: secondInvoice.id } },
      select: { totalDebit: true, totalCredit: true, status: true },
    });
    expectPostedJournalTotals(secondInvoiceJournal, "545.00", "545.00");
    const secondInvoiceDetails = await getPurchaseInvoiceDetails(secondInvoice.id);
    expect(secondInvoiceDetails.invoice.items[0]!.landedUnitCost).toBe("109.0000");
    const secondReceipt = await receivePurchaseGoods(secondInvoice.id, parseCreatePurchaseReceiptInput({
      receivedAt: now.toISOString(),
      items: [{ invoiceItemId: secondInvoiceDetails.invoice.items[0]!.id, quantity: "5.000" }],
    }), actorId);
    expect(secondReceipt.status).toBe("RECEIVED");
    const secondReceiptJournal = await testPrisma.journalEntry.findUniqueOrThrow({
      where: { sourceType_sourceId: { sourceType: "PURCHASE_RECEIPT", sourceId: secondReceipt.receiptId } },
      select: { totalDebit: true, totalCredit: true, status: true },
    });
    expectPostedJournalTotals(secondReceiptJournal, "545.00", "545.00");

    const weightedBalance = await testPrisma.inventoryBalance.findUniqueOrThrow({
      where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId } },
    });
    expect(weightedBalance.onHand.toFixed(3)).toBe("10.000");
    expect(weightedBalance.movingAverageUnitCost?.toFixed(4)).toBe("104.5000");

    const issue = await createStockMovement({
      variantId,
      type: "ISSUE",
      direction: "OUT",
      quantity: "2.000",
      reason: "اختبار حفظ تكلفة الصرف وقت العملية",
      reference: `SALE-COST-${suffix.slice(0, 8)}`,
    }, actorId);
    expect(issue.movement.unitCost).toBe("104.5000");
    expect(issue.movement.totalCost).toBe("209.00");
    expect(issue.balance).toMatchObject({ onHand: "8.000", movingAverageUnitCost: "104.5000", inventoryValue: "836.00" });

    const issueReversal = await reverseStockMovement(
      issue.movement.id, "اختبار إعادة الكمية بتكلفة الصرف التاريخية", actorId,
    );
    expect(issueReversal.movement.unitCost).toBe("104.5000");
    expect(issueReversal.movement.totalCost).toBe("209.00");
    expect(issueReversal.balance).toMatchObject({
      onHand: "10.000", movingAverageUnitCost: "104.5000", inventoryValue: "1045.00",
    });
    // Purchasing fixtures are retained: invoice, supplier ledger, receipts and stock movements are immutable business history.
  });
});

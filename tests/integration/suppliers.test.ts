import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createSupplier, getSupplierDetails, listSuppliers, updateSupplier } from "../../src/modules/suppliers/suppliers";
import { testPrisma } from "../helpers/auth.test-config";

const actorId = `supplier-test-user-${randomUUID()}`;
const supplierCode = `SUP-${randomUUID().slice(0, 8).toUpperCase()}`;
let supplierId = "";

describe("supplier management and account ledger", () => {
  it("creates and updates suppliers, searches records, and calculates invoice/payment balance", async () => {
    const now = new Date();
    await testPrisma.user.create({
      data: {
        id: actorId,
        name: "اختبار إدارة الموردين",
        email: `supplier-test-${randomUUID()}@example.test`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        isActive: true,
      },
    });

    try {
      const created = await createSupplier({
        code: supplierCode,
        name: "مورد اختبار الأقمشة",
        contactPerson: "مسؤول المورد",
        phone: "+20 100 555 0000",
        email: "SUPPLIERS@EXAMPLE.TEST",
        address: "القاهرة",
        notes: null,
        isActive: true,
      }, actorId);
      supplierId = created.id;

      const searchResult = await listSuppliers({ search: supplierCode, includeInactive: true });
      expect(searchResult.suppliers).toHaveLength(1);
      expect(searchResult.suppliers[0]).toMatchObject({
        id: supplierId,
        code: supplierCode,
        name: "مورد اختبار الأقمشة",
        financials: {
          invoiceCount: 0,
          paymentCount: 0,
          totalInvoices: "0.00",
          totalPaid: "0.00",
          balance: "0.00",
        },
      });

      await testPrisma.supplierLedgerEntry.createMany({
        data: [
          {
            supplierId,
            entryType: "INVOICE",
            amount: "1250.50",
            reference: "PUR-INV-TEST-001",
            note: "سجل فاتورة مرجعي لاختبار كشف الحساب",
            sourceType: "TEST_PURCHASE_INVOICE",
            sourceId: `test-invoice-${randomUUID()}`,
            occurredAt: new Date("2026-11-25T10:00:00.000Z"),
          },
          {
            supplierId,
            entryType: "PAYMENT",
            amount: "350.25",
            reference: "PAY-TEST-001",
            note: "دفعة جزئية للاختبار",
            sourceType: "TEST_SUPPLIER_PAYMENT",
            sourceId: `test-payment-${randomUUID()}`,
            occurredAt: new Date("2026-11-27T10:00:00.000Z"),
          },
        ],
      });

      const details = await getSupplierDetails(supplierId);
      expect(details.supplier.financials).toEqual({
        invoiceCount: 1,
        paymentCount: 1,
        totalInvoices: "1250.50",
        totalPaid: "350.25",
        balance: "900.25",
      });
      expect(details.ledgerEntries).toHaveLength(2);
      expect(details.ledgerEntries[0]).toMatchObject({ entryType: "PAYMENT", reference: "PAY-TEST-001", amount: "350.25" });
      await expect(testPrisma.supplierLedgerEntry.update({
        where: { id: details.ledgerEntries[0].id },
        data: { amount: "400.00" },
      })).rejects.toThrow("append-only");

      await updateSupplier(supplierId, { phone: "+20 111 222 3333", isActive: false }, actorId);
      expect((await listSuppliers({ search: supplierCode, includeInactive: false })).suppliers).toHaveLength(0);
      expect((await listSuppliers({ search: supplierCode, includeInactive: true })).suppliers[0]).toMatchObject({
        isActive: false,
        phone: "+20 111 222 3333",
        financials: { balance: "900.25" },
      });

      const audit = await testPrisma.auditLog.findMany({
        where: { actorUserId: actorId, entityType: "SUPPLIER", entityId: supplierId },
        orderBy: { createdAt: "asc" },
      });
      expect(audit.map((row) => row.action)).toEqual(["SUPPLIER_CREATED", "SUPPLIER_DEACTIVATED"]);
    } finally {
      // Keep supplier ledger fixtures: account history is append-only and must not be deleted.
      await testPrisma.user.deleteMany({ where: { id: actorId } });
    }
  });
});

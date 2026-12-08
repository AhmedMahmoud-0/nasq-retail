import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getBusinessSettings, updateBusinessSettings } from "../../src/modules/settings/business-settings";
import { listAuditLogs } from "../../src/modules/audit/audit-log";
import { getPrismaClient } from "../../src/server/db/prisma";
import { testPrisma } from "../helpers/auth.test-config";

const actorId = randomUUID();
const createdAuditIds: string[] = [];

describe("business settings and audit trail", () => {
  it("seeds the single primary branch, warehouse, and active first Admin", async () => {
    const branch = await testPrisma.branch.findFirst({
      where: { isPrimary: true, isActive: true },
      include: { warehouses: { where: { isPrimary: true, isActive: true } } },
    });
    expect(branch?.code).toBe("MAIN");
    expect(branch?.warehouses[0]?.code).toBe("MAIN");

    const adminCount = await testPrisma.user.count({
      where: { isActive: true, userRoles: { some: { role: { key: "admin" } } } },
    });
    expect(adminCount).toBeGreaterThanOrEqual(1);
  });

  it("locks the business currency after a journal has been posted", async () => {
    const current = await testPrisma.storeSettings.findUniqueOrThrow({ where: { id: "default" } });
    const originalCurrency = current.currencyCode;
    const configuredCurrency = originalCurrency ?? "EGP";
    if (!originalCurrency) {
      await testPrisma.storeSettings.update({ where: { id: "default" }, data: { currencyCode: configuredCurrency } });
    }
    const lockActorId = `settings-currency-lock-${randomUUID()}`;
    const journalId = `settings-currency-journal-${randomUUID()}`;
    const now = new Date();
    await testPrisma.user.create({
      data: {
        id: lockActorId,
        name: "اختبار قفل عملة النشاط",
        email: `nasq-currency-lock-${lockActorId}@example.test`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        isActive: true,
      },
    });

    await testPrisma.journalEntry.create({
      data: {
        id: journalId,
        number: `JE-LOCK-${randomUUID().slice(0, 8).toUpperCase()}`,
        entryDate: now,
        description: "قيد مرحّل لاختبار تثبيت عملة النشاط",
        status: "POSTED",
        sourceType: "MANUAL",
        currencyCode: configuredCurrency,
        totalDebit: "1.00",
        totalCredit: "1.00",
        createdByUserId: lockActorId,
        postedByUserId: lockActorId,
        postedAt: now,
        lines: {
          create: [
            { chartAccountId: "coa-1110", lineOrder: 1, accountCodeSnapshot: "1110", accountNameSnapshot: "الخزينة النقدية", debit: "1.00", credit: "0.00" },
            { chartAccountId: "coa-3100", lineOrder: 2, accountCodeSnapshot: "3100", accountNameSnapshot: "رأس المال", debit: "0.00", credit: "1.00" },
          ],
        },
      },
    });

    const alternateCurrency = configuredCurrency === "USD" ? "EGP" : "USD";
    try {
      await expect(updateBusinessSettings({
        storeName: current.storeName,
        currencyCode: alternateCurrency,
        timeZone: current.timeZone ?? "Africa/Cairo",
      }, lockActorId)).rejects.toMatchObject({ code: "BUSINESS_CURRENCY_LOCKED" });
      const unchanged = await testPrisma.storeSettings.findUniqueOrThrow({ where: { id: "default" }, select: { currencyCode: true } });
      expect(unchanged.currencyCode).toBe(configuredCurrency);
    } finally {
      await testPrisma.journalEntryLine.deleteMany({ where: { journalEntryId: journalId } });
      await testPrisma.journalEntry.deleteMany({ where: { id: journalId } });
      await testPrisma.auditLog.deleteMany({ where: { actorUserId: lockActorId } });
      await testPrisma.user.deleteMany({ where: { id: lockActorId } });
      if (!originalCurrency) {
        await testPrisma.storeSettings.update({ where: { id: "default" }, data: { currencyCode: null } });
      }
    }
  });

  it("updates store settings and records before/after values transactionally", async () => {
    const current = await testPrisma.storeSettings.findUnique({ where: { id: "default" } });
    if (!current) throw new Error("Initial store settings are missing. Run npm run db:seed before integration tests.");

    const now = new Date();
    await testPrisma.user.create({
      data: {
        id: actorId,
        name: "اختبار إعدادات النشاط",
        email: `nasq-settings-${actorId}@example.test`,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        isActive: true,
      },
    });

    const original = {
      storeName: current.storeName,
      currencyCode: current.currencyCode ?? "EGP",
      timeZone: current.timeZone ?? "Africa/Cairo",
    };
    const next = {
      storeName: `نَسَق اختبار ${actorId.slice(0, 6)}`,
      currencyCode: original.currencyCode,
      timeZone: original.timeZone ?? "Africa/Cairo",
    };

    try {
      await updateBusinessSettings(next, actorId);
      const saved = await getBusinessSettings();
      expect(saved.settings?.storeName).toBe(next.storeName);

      const audit = await testPrisma.auditLog.findFirstOrThrow({
        where: { actorUserId: actorId, action: "BUSINESS_SETTINGS_UPDATED" },
        orderBy: { createdAt: "desc" },
      });
      createdAuditIds.push(audit.id);
      expect(audit.beforeData).toMatchObject({ storeName: original.storeName });
      expect(audit.afterData).toMatchObject({ storeName: next.storeName, currencyCode: next.currencyCode });

      const listed = await listAuditLogs(1, 50, "BUSINESS_SETTINGS_UPDATED");
      expect(listed.logs.some((log) => log.id === audit.id)).toBe(true);
    } finally {
      await updateBusinessSettings({
        storeName: original.storeName,
        currencyCode: original.currencyCode ?? "EGP",
        timeZone: original.timeZone ?? "Africa/Cairo",
      }, actorId);
      await testPrisma.storeSettings.update({
        where: { id: "default" },
        data: { currencyCode: current.currencyCode, timeZone: current.timeZone },
      });
      const logs = await testPrisma.auditLog.findMany({ where: { actorUserId: actorId }, select: { id: true } });
      createdAuditIds.push(...logs.map((log) => log.id));
      await testPrisma.auditLog.deleteMany({ where: { actorUserId: actorId } });
      await testPrisma.user.deleteMany({ where: { id: actorId } });
    }
  });
});

afterAll(async () => {
  if (createdAuditIds.length) {
    await testPrisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
  }
  await Promise.all([testPrisma.$disconnect(), getPrismaClient().$disconnect()]);
});

import "server-only";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { BusinessSettingsInput } from "./validation";

export async function getBusinessSettings() {
  const prisma = getPrismaClient();
  const [settings, branch] = await Promise.all([
    prisma.storeSettings.findUnique({ where: { id: "default" } }),
    prisma.branch.findFirst({
      where: { isPrimary: true, isActive: true },
      orderBy: { createdAt: "asc" },
      include: {
        warehouses: {
          where: { isPrimary: true, isActive: true },
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    }),
  ]);

  return {
    settings: settings
      ? {
          storeName: settings.storeName,
          currencyCode: settings.currencyCode,
          timeZone: settings.timeZone,
          locale: settings.locale,
          updatedAt: settings.updatedAt.toISOString(),
        }
      : null,
    primaryBranch: branch
      ? {
          id: branch.id,
          code: branch.code,
          name: branch.name,
          warehouses: branch.warehouses.map((warehouse) => ({
            id: warehouse.id,
            code: warehouse.code,
            name: warehouse.name,
          })),
        }
      : null,
  };
}

export async function updateBusinessSettings(input: BusinessSettingsInput, actorUserId: string) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const current = await tx.storeSettings.findUnique({ where: { id: "default" } });
    if (!current) {
      throw new AppError("لم يتم إنشاء الإعدادات الأولية بعد. نفّذ تهيئة النظام أولًا.", {
        code: "BUSINESS_SETTINGS_NOT_INITIALIZED",
        statusCode: 409,
      });
    }

    const beforeData = {
      storeName: current.storeName,
      currencyCode: current.currencyCode,
      timeZone: current.timeZone,
    };
    const afterData = {
      storeName: input.storeName,
      currencyCode: input.currencyCode,
      timeZone: input.timeZone,
    };
    const hasChanges = Object.keys(afterData).some(
      (key) => beforeData[key as keyof typeof beforeData] !== afterData[key as keyof typeof afterData],
    );

    if (!hasChanges) return current;

    const updated = await tx.storeSettings.update({
      where: { id: "default" },
      data: input,
    });
    const actor = await tx.user.findUnique({
      where: { id: actorUserId },
      select: { name: true, email: true },
    });

    await tx.auditLog.create({
      data: {
        actorUserId,
        actorName: actor?.name ?? "مستخدم النظام",
        actorEmail: actor?.email ?? null,
        action: "BUSINESS_SETTINGS_UPDATED",
        entityType: "STORE_SETTINGS",
        entityId: "default",
        summary: "تحديث إعدادات اسم المتجر والعملة والمنطقة الزمنية.",
        beforeData,
        afterData,
      },
    });

    return updated;
  });
}

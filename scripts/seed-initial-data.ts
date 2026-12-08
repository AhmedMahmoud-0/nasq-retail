import "dotenv/config";
import { betterAuth } from "better-auth";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { createAuthOptions } from "../src/server/auth/auth-options";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required before running the initial seed.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const auth = betterAuth(createAuthOptions(prisma, false, false));

function readOptional(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

async function main() {
  const [adminRole, requiredRoles, permissionCount] = await Promise.all([
    prisma.role.findUnique({ where: { key: "admin" }, select: { id: true } }),
    prisma.role.count({ where: { key: { in: ["admin", "cashier", "customer"] } } }),
    prisma.permission.count(),
  ]);

  if (!adminRole || requiredRoles !== 3 || permissionCount < 29) {
    throw new Error("The role/permission migration is incomplete. Run npm run db:migrate before seeding.");
  }

  const configuredCurrency = readOptional(process.env.NASQ_STORE_CURRENCY)?.toUpperCase() ?? null;
  const configuredTimeZone = readOptional(process.env.NASQ_STORE_TIME_ZONE);
  if (configuredCurrency && !/^[A-Z]{3}$/.test(configuredCurrency)) {
    throw new Error("NASQ_STORE_CURRENCY must be a three-letter currency code, for example EGP.");
  }
  if (configuredTimeZone) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: configuredTimeZone }).format(new Date(0));
    } catch {
      throw new Error("NASQ_STORE_TIME_ZONE is not a recognized IANA time-zone identifier.");
    }
  }

  const existingAdmin = await prisma.user.findFirst({
    where: { userRoles: { some: { role: { key: "admin" } } } },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    select: { id: true, name: true, email: true, isActive: true },
  });

  let initialAdminCredentials: { name: string; email: string; password: string } | null = null;
  if (existingAdmin) {
    if (!existingAdmin.isActive) {
      throw new Error("An Admin account exists but is inactive. Reactivate it through an authorized recovery process before continuing.");
    }
  } else {
    const name = readOptional(process.env.NASQ_INITIAL_ADMIN_NAME);
    const email = readOptional(process.env.NASQ_INITIAL_ADMIN_EMAIL)?.toLowerCase() ?? null;
    const password = process.env.NASQ_INITIAL_ADMIN_PASSWORD ?? "";

    if (!name || name.length < 2 || name.length > 100) {
      throw new Error("Set NASQ_INITIAL_ADMIN_NAME in .env (2–100 characters) before the first seed.");
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new Error("Set a valid NASQ_INITIAL_ADMIN_EMAIL in .env before the first seed.");
    }
    if (password.length < 12 || password.length > 128) {
      throw new Error("Set NASQ_INITIAL_ADMIN_PASSWORD in .env (12–128 characters) before the first seed.");
    }

    const existingEmail = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existingEmail) {
      throw new Error("The initial Admin email already belongs to another account. Choose a different email; no existing account was changed.");
    }
    initialAdminCredentials = { name, email, password };
  }

  const settings = await prisma.storeSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      storeName: "نَسَق",
      currencyCode: configuredCurrency,
      timeZone: configuredTimeZone,
      locale: "ar-EG",
    },
    // Preserve any settings that were already configured by the administrator.
    update: {},
  });

  const branch = await prisma.branch.upsert({
    where: { code: "MAIN" },
    create: { code: "MAIN", name: "الفرع الرئيسي", isPrimary: true, isActive: true },
    // Keep the canonical V1 branch usable even if an earlier seed left its flags stale.
    update: {
      name: "الفرع الرئيسي",
      isPrimary: true,
      isActive: true,
    },
  });
  if (!branch.isPrimary || !branch.isActive) {
    throw new Error("The MAIN branch could not be prepared as the active primary branch.");
  }

  const warehouse = await prisma.warehouse.upsert({
    where: { code: "MAIN" },
    create: {
      branchId: branch.id,
      code: "MAIN",
      name: "المخزن الرئيسي",
      isPrimary: true,
      isActive: true,
    },
    // Re-link and activate the canonical warehouse without changing unrelated records.
    update: {
      branchId: branch.id,
      name: "المخزن الرئيسي",
      isPrimary: true,
      isActive: true,
    },
  });
  if (warehouse.branchId !== branch.id || !warehouse.isPrimary || !warehouse.isActive) {
    throw new Error("The MAIN warehouse could not be prepared and linked to the active primary branch.");
  }

  const setupAuditExists = await prisma.auditLog.findFirst({
    where: { action: "INITIAL_BUSINESS_SETUP_CREATED", entityId: branch.id },
    select: { id: true },
  });
  if (!setupAuditExists) {
    await prisma.auditLog.create({
      data: {
        actorName: "النظام",
        action: "INITIAL_BUSINESS_SETUP_CREATED",
        entityType: "BUSINESS_SETUP",
        entityId: branch.id,
        summary: "إنشاء الإعدادات الأولية والفرع والمخزن الأساسيين.",
        afterData: {
          storeSettingsId: settings.id,
          branchCode: branch.code,
          warehouseCode: warehouse.code,
        },
      },
    });
  }

  if (existingAdmin) {
    console.info(`Initial Admin already exists: ${existingAdmin.email}`);
    console.info("Existing account and password were left unchanged.");
  } else if (initialAdminCredentials) {
    const { name, email, password } = initialAdminCredentials;
    const created = await auth.api.signUpEmail({ body: { name, email, password } });
    try {
      await prisma.$transaction(async (tx) => {
        await tx.userRole.create({
          data: { userId: created.user.id, roleId: adminRole.id },
        });
        await tx.auditLog.create({
          data: {
            actorName: "النظام",
            action: "INITIAL_ADMIN_CREATED",
            entityType: "USER",
            entityId: created.user.id,
            summary: `إنشاء حساب المدير الأول ${name}.`,
            afterData: { email, role: "admin", isActive: true },
          },
        });
      });
    } catch (error) {
      await prisma.user.deleteMany({ where: { id: created.user.id } });
      throw error;
    }

    console.info(`Initial Admin created successfully: ${email}`);
    console.info("The password was hashed by Better Auth and was not written to the audit log.");
  }

  console.info("Initial business data is ready:");
  console.info(`- Store: ${settings.storeName}`);
  console.info(`- Currency: ${settings.currencyCode ?? "not configured yet"}`);
  console.info(`- Time zone: ${settings.timeZone ?? "not configured yet"}`);
  console.info(`- Primary branch: ${branch.name}`);
  console.info(`- Primary warehouse: ${warehouse.name}`);
}

try {
  await main();
} catch (error) {
  console.error("Initial data setup failed.");
  console.error(error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

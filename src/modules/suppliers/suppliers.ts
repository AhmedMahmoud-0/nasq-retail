import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { CreateSupplierInput, UpdateSupplierInput } from "./validation";

export interface SupplierFinancialSummary {
  invoiceCount: number;
  paymentCount: number;
  totalInvoices: string;
  totalPaid: string;
  balance: string;
}

export interface SupplierListItem {
  id: string;
  code: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  financials: SupplierFinancialSummary;
}

function supplierError(message: string, code: string, statusCode: number): never {
  throw new AppError(message, { code, statusCode });
}

function emptyFinancials(): SupplierFinancialSummary {
  return {
    invoiceCount: 0,
    paymentCount: 0,
    totalInvoices: "0.00",
    totalPaid: "0.00",
    balance: "0.00",
  };
}

function toFinancialSummary(
  rows: Array<{ entryType: "INVOICE" | "PAYMENT"; amount: Prisma.Decimal; _count: { _all: number } }>,
): SupplierFinancialSummary {
  let totalInvoices = new Prisma.Decimal(0);
  let totalPaid = new Prisma.Decimal(0);
  let invoiceCount = 0;
  let paymentCount = 0;

  for (const row of rows) {
    if (row.entryType === "INVOICE") {
      totalInvoices = totalInvoices.plus(row.amount);
      invoiceCount += row._count._all;
    } else {
      totalPaid = totalPaid.plus(row.amount);
      paymentCount += row._count._all;
    }
  }

  return {
    invoiceCount,
    paymentCount,
    totalInvoices: totalInvoices.toFixed(2),
    totalPaid: totalPaid.toFixed(2),
    balance: totalInvoices.minus(totalPaid).toFixed(2),
  };
}

async function getFinancialSummaries(supplierIds: string[]) {
  const summaries = new Map<string, SupplierFinancialSummary>();
  if (supplierIds.length === 0) return summaries;

  const grouped = await getPrismaClient().supplierLedgerEntry.groupBy({
    by: ["supplierId", "entryType"],
    where: { supplierId: { in: supplierIds } },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const groupedBySupplier = new Map<string, Array<{ entryType: "INVOICE" | "PAYMENT"; amount: Prisma.Decimal; _count: { _all: number } }>>();

  for (const row of grouped) {
    const rows = groupedBySupplier.get(row.supplierId) ?? [];
    rows.push({
      entryType: row.entryType,
      amount: row._sum.amount ?? new Prisma.Decimal(0),
      _count: { _all: row._count._all },
    });
    groupedBySupplier.set(row.supplierId, rows);
  }

  for (const supplierId of supplierIds) {
    summaries.set(supplierId, toFinancialSummary(groupedBySupplier.get(supplierId) ?? []));
  }
  return summaries;
}

function toSupplierListItem(
  supplier: {
    id: string;
    code: string;
    name: string;
    contactPerson: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  financials: SupplierFinancialSummary,
): SupplierListItem {
  return {
    ...supplier,
    createdAt: supplier.createdAt.toISOString(),
    updatedAt: supplier.updatedAt.toISOString(),
    financials,
  };
}

async function writeSupplierAudit(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  action: string,
  supplierId: string,
  summary: string,
  beforeData: Prisma.InputJsonValue | null,
  afterData: Prisma.InputJsonValue,
) {
  const actor = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { name: true, email: true },
  });

  await tx.auditLog.create({
    data: {
      actorUserId,
      actorName: actor?.name ?? "مستخدم النظام",
      actorEmail: actor?.email ?? null,
      action,
      entityType: "SUPPLIER",
      entityId: supplierId,
      summary,
      beforeData: beforeData ?? undefined,
      afterData,
    },
  });
}

export async function listSuppliers(options?: {
  search?: string;
  includeInactive?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const prisma = getPrismaClient();
  const search = options?.search?.trim().slice(0, 100) ?? "";
  const includeInactive = options?.includeInactive ?? true;
  const page = Math.max(1, Math.floor(options?.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(options?.pageSize ?? 100)));
  const where = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(search ? {
      OR: [
        { code: { contains: search, mode: "insensitive" as const } },
        { name: { contains: search, mode: "insensitive" as const } },
        { contactPerson: { contains: search, mode: "insensitive" as const } },
        { phone: { contains: search, mode: "insensitive" as const } },
        { email: { contains: search, mode: "insensitive" as const } },
      ],
    } : {}),
  };

  const [total, suppliers] = await prisma.$transaction([
    prisma.supplier.count({ where }),
    prisma.supplier.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, code: true, name: true, contactPerson: true, phone: true,
        email: true, address: true, notes: true, isActive: true, createdAt: true, updatedAt: true,
      },
    }),
  ]);

  const financials = await getFinancialSummaries(suppliers.map((supplier) => supplier.id));
  return {
    suppliers: suppliers.map((supplier) => toSupplierListItem(supplier, financials.get(supplier.id) ?? emptyFinancials())),
    page,
    pageSize,
    total,
  };
}

function translateUniqueConstraint(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    supplierError("كود المورد مستخدم بالفعل. اختر كودًا آخر.", "SUPPLIER_CODE_CONFLICT", 409);
  }
  throw error;
}

export async function createSupplier(input: CreateSupplierInput, actorUserId: string) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.create({
        data: input,
        select: { id: true, code: true, name: true },
      });
      await writeSupplierAudit(
        tx,
        actorUserId,
        "SUPPLIER_CREATED",
        supplier.id,
        `إضافة المورد ${supplier.name}.`,
        null,
        {
          code: input.code,
          name: input.name,
          contactPerson: input.contactPerson,
          phone: input.phone,
          email: input.email,
          address: input.address,
          notes: input.notes,
          isActive: input.isActive,
        },
      );
      return { id: supplier.id };
    });
  } catch (error) {
    return translateUniqueConstraint(error);
  }
}

export async function updateSupplier(supplierId: string, input: UpdateSupplierInput, actorUserId: string) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.supplier.findUnique({ where: { id: supplierId } });
      if (!current) supplierError("المورد المطلوب غير موجود.", "SUPPLIER_NOT_FOUND", 404);

      const updated = await tx.supplier.update({
        where: { id: supplierId },
        data: input,
        select: { id: true, code: true, name: true, isActive: true },
      });
      const beforeData = {
        code: current.code,
        name: current.name,
        contactPerson: current.contactPerson,
        phone: current.phone,
        email: current.email,
        address: current.address,
        notes: current.notes,
        isActive: current.isActive,
      };
      const afterData = {
        code: updated.code,
        name: updated.name,
        ...input,
        isActive: updated.isActive,
      };
      const action = current.isActive !== updated.isActive
        ? updated.isActive ? "SUPPLIER_ACTIVATED" : "SUPPLIER_DEACTIVATED"
        : "SUPPLIER_UPDATED";
      await writeSupplierAudit(
        tx,
        actorUserId,
        action,
        supplierId,
        `تحديث بيانات المورد ${updated.name}.`,
        beforeData,
        afterData as Prisma.InputJsonValue,
      );
      return { id: updated.id };
    });
  } catch (error) {
    return translateUniqueConstraint(error);
  }
}

export async function getSupplierDetails(supplierId: string) {
  const supplier = await getPrismaClient().supplier.findUnique({
    where: { id: supplierId },
    select: {
      id: true, code: true, name: true, contactPerson: true, phone: true,
      email: true, address: true, notes: true, isActive: true,
      createdAt: true, updatedAt: true,
      ledgerEntries: {
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        take: 200,
        select: {
          id: true, entryType: true, amount: true, reference: true,
          note: true, occurredAt: true, createdAt: true,
        },
      },
      _count: { select: { ledgerEntries: true } },
    },
  });
  if (!supplier) supplierError("المورد المطلوب غير موجود.", "SUPPLIER_NOT_FOUND", 404);

  const financials = (await getFinancialSummaries([supplierId])).get(supplierId) ?? emptyFinancials();
  return {
    supplier: {
      id: supplier.id,
      code: supplier.code,
      name: supplier.name,
      contactPerson: supplier.contactPerson,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      notes: supplier.notes,
      isActive: supplier.isActive,
      createdAt: supplier.createdAt.toISOString(),
      updatedAt: supplier.updatedAt.toISOString(),
      financials,
    },
    ledgerEntries: supplier.ledgerEntries.map((entry) => ({
      id: entry.id,
      entryType: entry.entryType,
      amount: entry.amount.toFixed(2),
      reference: entry.reference,
      note: entry.note,
      occurredAt: entry.occurredAt.toISOString(),
      createdAt: entry.createdAt.toISOString(),
    })),
    ledgerEntryCount: supplier._count.ledgerEntries,
    ledgerEntriesTruncated: supplier._count.ledgerEntries > supplier.ledgerEntries.length,
  };
}

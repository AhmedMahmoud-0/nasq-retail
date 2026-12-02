import "server-only";
import type { Prisma } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { CreateCategoryInput, UpdateCategoryInput } from "./validation";
import type { CategoryListItem } from "./types";

function categoryError(message: string, code = "CATEGORY_VALIDATION_ERROR", statusCode = 400): never {
  throw new AppError(message, { code, statusCode });
}

function makeSlugBase(name: string): string {
  const normalized = name
    .normalize("NFKC")
    .toLocaleLowerCase("ar-EG")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
  return normalized || "category";
}

type CategorySlugReader = Pick<Prisma.TransactionClient, "category">;

async function createUniqueSlug(
  name: string,
  client: CategorySlugReader,
  excludeId?: string,
): Promise<string> {
  const base = makeSlugBase(name);
  let candidate = base;
  let suffix = 2;

  while (await client.category.findFirst({
    where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  })) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}

async function ensureValidParent(parentId: string | null, categoryId?: string) {
  if (parentId === null) return;
  if (parentId === categoryId) categoryError("لا يمكن أن يكون التصنيف أبًا لنفسه.");

  const parent = await getPrismaClient().category.findUnique({
    where: { id: parentId },
    select: { id: true, parentId: true, isActive: true },
  });

  if (!parent) categoryError("التصنيف الرئيسي المحدد غير موجود.", "CATEGORY_PARENT_NOT_FOUND", 404);
  if (parent.parentId !== null) {
    categoryError("لا يمكن إنشاء أكثر من مستويين للتصنيفات. اختر تصنيفًا رئيسيًا.");
  }
  if (!parent.isActive) categoryError("لا يمكن إضافة تصنيف فرعي تحت تصنيف رئيسي غير نشط.");
}

async function writeCategoryAudit(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  action: string,
  categoryId: string,
  summary: string,
  beforeData: Record<string, string | number | boolean | null> | null,
  afterData: Record<string, string | number | boolean | null> | null,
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
      entityType: "CATEGORY",
      entityId: categoryId,
      summary,
      beforeData: beforeData ?? undefined,
      afterData: afterData ?? undefined,
    },
  });
}


export async function listCategories(includeInactive = true): Promise<CategoryListItem[]> {
  const rows = await getPrismaClient().category.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      parentId: true,
      parent: { select: { name: true } },
      sortOrder: true,
      isActive: true,
      imageMimeType: true,
      imageUpdatedAt: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { children: true } },
    },
  });

  return rows.map((category) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    parentId: category.parentId,
    parentName: category.parent?.name ?? null,
    sortOrder: category.sortOrder,
    isActive: category.isActive,
    childCount: category._count.children,
    imageUrl: category.imageMimeType
      ? `/api/catalog/categories/${category.id}/image?v=${category.imageUpdatedAt?.getTime() ?? 0}`
      : null,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  }));
}

export async function createCategory(input: CreateCategoryInput, actorUserId: string) {
  await ensureValidParent(input.parentId);
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    // Recheck the parent inside the transaction to avoid accepting a parent
    // that was deactivated or moved after the first validation.
    if (input.parentId) {
      const parent = await tx.category.findUnique({
        where: { id: input.parentId },
        select: { parentId: true, isActive: true },
      });
      if (!parent || parent.parentId !== null || !parent.isActive) {
        categoryError("التصنيف الرئيسي المحدد لم يعد صالحًا.", "CATEGORY_PARENT_INVALID", 409);
      }
    }

    const slug = await createUniqueSlug(input.name, tx);
    const category = await tx.category.create({
      data: {
        name: input.name,
        slug,
        description: input.description,
        parentId: input.parentId,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
      select: { id: true, name: true, slug: true, description: true, parentId: true, sortOrder: true, isActive: true },
    });

    await writeCategoryAudit(
      tx,
      actorUserId,
      "CATEGORY_CREATED",
      category.id,
      `إنشاء التصنيف ${category.name}.`,
      null,
      {
        name: category.name,
        slug: category.slug,
        description: category.description,
        parentId: category.parentId,
        sortOrder: category.sortOrder,
        isActive: category.isActive,
      },
    );

    return { id: category.id };
  });
}

export async function updateCategory(
  categoryId: string,
  input: UpdateCategoryInput,
  actorUserId: string,
) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const current = await tx.category.findUnique({
      where: { id: categoryId },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        parentId: true,
        sortOrder: true,
        isActive: true,
        _count: { select: { children: true } },
        children: { where: { isActive: true }, select: { id: true } },
      },
    });
    if (!current) categoryError("التصنيف المطلوب غير موجود.", "CATEGORY_NOT_FOUND", 404);

    const nextParentId = input.parentId === undefined ? current.parentId : input.parentId;
    const nextIsActive = input.isActive === undefined ? current.isActive : input.isActive;

    if (nextParentId !== null) {
      if (nextParentId === categoryId) categoryError("لا يمكن أن يكون التصنيف أبًا لنفسه.");
      const parent = await tx.category.findUnique({
        where: { id: nextParentId },
        select: { parentId: true, isActive: true },
      });
      if (!parent) categoryError("التصنيف الرئيسي المحدد غير موجود.", "CATEGORY_PARENT_NOT_FOUND", 404);
      if (parent.parentId !== null) categoryError("لا يمكن إنشاء أكثر من مستويين للتصنيفات.");
      if (!parent.isActive) categoryError("لا يمكن ربط التصنيف بتصنيف رئيسي غير نشط.");
    }

    if (current._count.children > 0 && nextParentId !== null) {
      categoryError("لا يمكن تحويل تصنيف يحتوي على تصنيفات فرعية إلى تصنيف فرعي.");
    }
    if (!nextIsActive && current.children.length > 0) {
      categoryError("عطّل التصنيفات الفرعية النشطة أولًا قبل تعطيل التصنيف الرئيسي.");
    }

    const nextName = input.name ?? current.name;
    const nextSlug = nextName === current.name
      ? current.slug
      : await createUniqueSlug(nextName, tx, categoryId);

    const updated = await tx.category.update({
      where: { id: categoryId },
      data: {
        name: input.name,
        slug: input.name === undefined ? undefined : nextSlug,
        description: input.description,
        parentId: input.parentId,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
      select: { id: true, name: true, slug: true, description: true, parentId: true, sortOrder: true, isActive: true },
    });

    const beforeData = {
      name: current.name,
      slug: current.slug,
      description: current.description,
      parentId: current.parentId,
      sortOrder: current.sortOrder,
      isActive: current.isActive,
    };
    const afterData = {
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
      parentId: updated.parentId,
      sortOrder: updated.sortOrder,
      isActive: updated.isActive,
    };
    const action = current.isActive !== updated.isActive
      ? updated.isActive ? "CATEGORY_ACTIVATED" : "CATEGORY_DEACTIVATED"
      : "CATEGORY_UPDATED";

    await writeCategoryAudit(
      tx,
      actorUserId,
      action,
      categoryId,
      `تحديث التصنيف ${updated.name}.`,
      beforeData,
      afterData,
    );

    return { id: updated.id };
  });
}

export async function updateCategoryImage(
  categoryId: string,
  imageData: Uint8Array,
  imageMimeType: string,
  actorUserId: string,
) {
  // Prisma 7 Bytes fields require a Uint8Array backed by a concrete ArrayBuffer.
  // Copy the incoming bytes to avoid the broader ArrayBufferLike/SharedArrayBuffer type.
  const prismaImageData = new Uint8Array(new ArrayBuffer(imageData.byteLength));
  prismaImageData.set(imageData);

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const category = await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true, name: true, imageMimeType: true },
    });
    if (!category) categoryError("التصنيف المطلوب غير موجود.", "CATEGORY_NOT_FOUND", 404);

    const updated = await tx.category.update({
      where: { id: categoryId },
      data: { imageData: prismaImageData, imageMimeType, imageUpdatedAt: new Date() },
      select: { id: true, imageUpdatedAt: true },
    });
    await writeCategoryAudit(
      tx,
      actorUserId,
      "CATEGORY_IMAGE_UPLOADED",
      categoryId,
      `رفع صورة للتصنيف ${category.name}.`,
      { imageMimeType: category.imageMimeType },
      { imageMimeType, imageSizeBytes: imageData.byteLength },
    );
    return { id: updated.id, imageVersion: updated.imageUpdatedAt?.getTime() ?? Date.now() };
  });
}

export async function removeCategoryImage(categoryId: string, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const category = await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true, name: true, imageMimeType: true },
    });
    if (!category) categoryError("التصنيف المطلوب غير موجود.", "CATEGORY_NOT_FOUND", 404);
    if (!category.imageMimeType) return { id: categoryId, removed: false };

    await tx.category.update({
      where: { id: categoryId },
      data: { imageData: null, imageMimeType: null, imageUpdatedAt: null },
    });
    await writeCategoryAudit(
      tx,
      actorUserId,
      "CATEGORY_IMAGE_REMOVED",
      categoryId,
      `إزالة صورة التصنيف ${category.name}.`,
      { imageMimeType: category.imageMimeType },
      null,
    );
    return { id: categoryId, removed: true };
  });
}

export async function getCategoryImage(categoryId: string) {
  return getPrismaClient().category.findUnique({
    where: { id: categoryId },
    select: { imageData: true, imageMimeType: true },
  });
}

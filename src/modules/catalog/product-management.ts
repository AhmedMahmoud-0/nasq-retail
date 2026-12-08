import "server-only";
import { Prisma } from "../../generated/prisma/client";
import type { Prisma as PrismaTypes } from "../../generated/prisma/client";
import { AppError } from "@/server/errors/app-error";
import { getPrismaClient } from "@/server/db/prisma";
import type { CreateProductInput, UpdateProductInput } from "./product-validation";
import type { ProductListItem } from "./product-types";
import { buildProductsCsv, parseProductsCsv } from "./product-csv";
import {
  detectProductImageMimeType,
  PRODUCT_IMAGE_MAX_BYTES,
  PRODUCT_MAX_IMAGES,
  type ProductImageMimeType,
} from "./product-image-validation";

function productError(message: string, code = "PRODUCT_VALIDATION_ERROR", statusCode = 400): never {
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
  return normalized || "product";
}

type ProductSlugReader = Pick<PrismaTypes.TransactionClient, "product">;

async function createUniqueSlug(name: string, client: ProductSlugReader, excludeId?: string): Promise<string> {
  const base = makeSlugBase(name);
  let candidate = base;
  let suffix = 2;
  while (await client.product.findFirst({
    where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  })) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

async function ensureActiveCategory(categoryId: string) {
  const category = await getPrismaClient().category.findUnique({
    where: { id: categoryId },
    select: { id: true, isActive: true },
  });
  if (!category) productError("التصنيف المحدد غير موجود.", "PRODUCT_CATEGORY_NOT_FOUND", 404);
  if (!category.isActive) productError("لا يمكن ربط منتج جديد بتصنيف غير نشط.", "PRODUCT_CATEGORY_INACTIVE", 400);
}

async function writeProductAudit(
  tx: PrismaTypes.TransactionClient,
  actorUserId: string,
  action: string,
  productId: string,
  summary: string,
  beforeData: PrismaTypes.InputJsonValue | null,
  afterData: PrismaTypes.InputJsonValue | null,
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
      entityType: "PRODUCT",
      entityId: productId,
      summary,
      beforeData: beforeData ?? undefined,
      afterData: afterData ?? undefined,
    },
  });
}

const productSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  categoryId: true,
  category: { select: { name: true, slug: true, isActive: true } },
  basePrice: true,
  isActive: true,
  isPublished: true,
  createdAt: true,
  updatedAt: true,
  images: {
    orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }],
    select: { id: true, imageMimeType: true, sizeBytes: true, sortOrder: true, createdAt: true },
  },
} satisfies PrismaTypes.ProductSelect;

export async function listProducts(includeInactive = true): Promise<ProductListItem[]> {
  const rows = await getPrismaClient().product.findMany({
    where: includeInactive ? {} : { isActive: true, isPublished: true, category: { isActive: true } },
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
    select: productSelect,
  });

  return rows.map((product) => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    categorySlug: product.category.slug,
    categoryIsActive: product.category.isActive,
    basePrice: product.basePrice.toFixed(2),
    isActive: product.isActive,
    isPublished: product.isPublished,
    images: product.images.map((image) => ({
      id: image.id,
      mimeType: image.imageMimeType,
      sizeBytes: image.sizeBytes,
      sortOrder: image.sortOrder,
      imageUrl: `/api/admin/products/${product.id}/images/${image.id}`,
      createdAt: image.createdAt.toISOString(),
    })),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  }));
}

export async function exportProductsCsv(): Promise<string> {
  const products = await listProducts(true);
  return buildProductsCsv(products.map((product) => ({
    name: product.name,
    description: product.description,
    categorySlug: product.categorySlug,
    basePrice: product.basePrice,
    isActive: product.isActive,
    isPublished: product.isPublished,
  })));
}

export async function importProductsCsv(source: string, actorUserId: string) {
  const rows = parseProductsCsv(source);
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const categorySlugs = Array.from(new Set(rows.map((row) => row.categorySlug)));
    const categories = await tx.category.findMany({
      where: { slug: { in: categorySlugs } },
      select: { id: true, slug: true, isActive: true },
    });
    const categoriesBySlug = new Map(categories.map((category) => [category.slug, category]));
    const createdProductIds: string[] = [];
    const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true, email: true } });

    for (const row of rows) {
      const category = categoriesBySlug.get(row.categorySlug);
      if (!category) {
        productError(`السطر ${row.line}: التصنيف ${row.categorySlug} غير موجود.`, "PRODUCT_CSV_CATEGORY_NOT_FOUND", 400);
      }
      if (!category.isActive) {
        productError(`السطر ${row.line}: التصنيف ${row.categorySlug} غير نشط.`, "PRODUCT_CSV_CATEGORY_INACTIVE", 400);
      }
      if (!row.isActive && row.isPublished) {
        productError(`السطر ${row.line}: لا يمكن نشر منتج غير نشط.`, "PRODUCT_CSV_PUBLICATION_INVALID", 400);
      }

      const slug = await createUniqueSlug(row.name, tx);
      const product = await tx.product.create({
        data: {
          name: row.name,
          slug,
          description: row.description,
          categoryId: category.id,
          basePrice: new Prisma.Decimal(row.basePrice),
          isActive: row.isActive,
          isPublished: row.isPublished,
        },
        select: { id: true },
      });
      createdProductIds.push(product.id);
      await tx.auditLog.create({
        data: {
          actorUserId,
          actorName: actor?.name ?? "مستخدم النظام",
          actorEmail: actor?.email ?? null,
          action: "PRODUCT_IMPORTED",
          entityType: "PRODUCT",
          entityId: product.id,
          summary: `استيراد المنتج ${row.name} من ملف CSV.`,
          afterData: {
            name: row.name,
            slug,
            categoryId: category.id,
            categorySlug: category.slug,
            basePrice: row.basePrice,
            isActive: row.isActive,
            isPublished: row.isPublished,
            importLine: row.line,
          },
        },
      });
    }

    return { importedCount: createdProductIds.length, productIds: createdProductIds };
  }, { maxWait: 10_000, timeout: 60_000 });
}

export async function createProduct(input: CreateProductInput, actorUserId: string) {
  await ensureActiveCategory(input.categoryId);
  if (!input.isActive && input.isPublished) {
    productError("لا يمكن نشر منتج غير نشط.", "PRODUCT_PUBLICATION_REQUIRES_ACTIVE", 400);
  }
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const category = await tx.category.findUnique({
      where: { id: input.categoryId },
      select: { isActive: true },
    });
    if (!category?.isActive) {
      productError("التصنيف المحدد لم يعد نشطًا. حدّث الصفحة واختر تصنيفًا آخر.", "PRODUCT_CATEGORY_INACTIVE", 409);
    }

    const slug = await createUniqueSlug(input.name, tx);
    const product = await tx.product.create({
      data: {
        name: input.name,
        slug,
        description: input.description,
        categoryId: input.categoryId,
        basePrice: new Prisma.Decimal(input.basePrice),
        isActive: input.isActive,
        isPublished: input.isPublished,
      },
      select: { id: true, name: true, slug: true, description: true, categoryId: true, basePrice: true, isActive: true, isPublished: true },
    });

    await writeProductAudit(
      tx,
      actorUserId,
      "PRODUCT_CREATED",
      product.id,
      `إنشاء المنتج ${product.name}.`,
      null,
      {
        name: product.name,
        slug: product.slug,
        description: product.description,
        categoryId: product.categoryId,
        basePrice: product.basePrice.toFixed(2),
        isActive: product.isActive,
        isPublished: product.isPublished,
      },
    );
    return { id: product.id };
  });
}

export async function updateProduct(productId: string, input: UpdateProductInput, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const current = await tx.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        categoryId: true,
        basePrice: true,
        isActive: true,
        isPublished: true,
      },
    });
    if (!current) productError("المنتج المطلوب غير موجود.", "PRODUCT_NOT_FOUND", 404);

    const nextCategoryId = input.categoryId ?? current.categoryId;
    if (nextCategoryId !== current.categoryId || input.isPublished === true) {
      const category = await tx.category.findUnique({
        where: { id: nextCategoryId },
        select: { isActive: true },
      });
      if (!category) productError("التصنيف المحدد غير موجود.", "PRODUCT_CATEGORY_NOT_FOUND", 404);
      if (!category.isActive) {
        productError("لا يمكن نقل المنتج أو نشره داخل تصنيف غير نشط.", "PRODUCT_CATEGORY_INACTIVE", 400);
      }
    }

    const nextActive = input.isActive ?? current.isActive;
    const nextPublished = input.isPublished ?? (input.isActive === false ? false : current.isPublished);
    if (!nextActive && nextPublished) {
      productError("لا يمكن نشر منتج غير نشط.", "PRODUCT_PUBLICATION_REQUIRES_ACTIVE", 400);
    }

    const updated = await tx.product.update({
      where: { id: productId },
      data: {
        name: input.name,
        description: input.description,
        categoryId: input.categoryId,
        basePrice: input.basePrice === undefined ? undefined : new Prisma.Decimal(input.basePrice),
        isActive: input.isActive,
        isPublished: nextPublished,
      },
      select: { id: true, name: true, slug: true, description: true, categoryId: true, basePrice: true, isActive: true, isPublished: true },
    });

    const beforeData = {
      name: current.name,
      slug: current.slug,
      description: current.description,
      categoryId: current.categoryId,
      basePrice: current.basePrice.toFixed(2),
      isActive: current.isActive,
      isPublished: current.isPublished,
    };
    const afterData = {
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
      categoryId: updated.categoryId,
      basePrice: updated.basePrice.toFixed(2),
      isActive: updated.isActive,
      isPublished: updated.isPublished,
    };
    const action = current.isActive !== updated.isActive
      ? updated.isActive ? "PRODUCT_ACTIVATED" : "PRODUCT_DEACTIVATED"
      : current.isPublished !== updated.isPublished
        ? updated.isPublished ? "PRODUCT_PUBLISHED" : "PRODUCT_UNPUBLISHED"
        : "PRODUCT_UPDATED";

    await writeProductAudit(tx, actorUserId, action, productId, `تحديث المنتج ${updated.name}.`, beforeData, afterData);
    return { id: updated.id };
  });
}

function copyImageBytes(imageData: Uint8Array): Uint8Array<ArrayBuffer> {
  // Prisma Bytes requires an owned ArrayBuffer, not the broader ArrayBufferLike type.
  const result = new Uint8Array(new ArrayBuffer(imageData.byteLength));
  result.set(imageData);
  return result;
}

export async function addProductImage(
  productId: string,
  imageData: Uint8Array,
  imageMimeType: ProductImageMimeType,
  actorUserId: string,
) {
  if (imageData.byteLength < 1 || imageData.byteLength > PRODUCT_IMAGE_MAX_BYTES) {
    productError("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.", "PRODUCT_IMAGE_SIZE_INVALID", 400);
  }
  if (detectProductImageMimeType(imageData) !== imageMimeType) {
    productError("صيغة الصورة غير صحيحة أو غير مدعومة.", "PRODUCT_IMAGE_TYPE_INVALID", 400);
  }

  const prisma = getPrismaClient();
  const imageBytes = copyImageBytes(imageData);
  return prisma.$transaction(async (tx) => {
    // Serialize uploads for this product so simultaneous requests cannot exceed the five-image cap.
    await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, _count: { select: { images: true } } },
    });
    if (!product) productError("المنتج المطلوب غير موجود.", "PRODUCT_NOT_FOUND", 404);
    if (product._count.images >= PRODUCT_MAX_IMAGES) {
      productError(`يمكن إضافة ${PRODUCT_MAX_IMAGES} صور كحد أقصى لكل منتج.`, "PRODUCT_IMAGE_LIMIT_REACHED", 400);
    }
    const occupiedOrders = await tx.productImage.findMany({ where: { productId }, select: { sortOrder: true } });
    const occupied = new Set(occupiedOrders.map((item) => item.sortOrder));
    const sortOrder = Array.from({ length: PRODUCT_MAX_IMAGES }, (_, index) => index).find((index) => !occupied.has(index));
    if (sortOrder === undefined) {
      productError(`يمكن إضافة ${PRODUCT_MAX_IMAGES} صور كحد أقصى لكل منتج.`, "PRODUCT_IMAGE_LIMIT_REACHED", 400);
    }

    const image = await tx.productImage.create({
      data: {
        productId,
        imageData: imageBytes,
        imageMimeType,
        sizeBytes: imageData.byteLength,
        sortOrder,
      },
      select: { id: true, createdAt: true },
    });
    await writeProductAudit(
      tx,
      actorUserId,
      "PRODUCT_IMAGE_UPLOADED",
      productId,
      `إضافة صورة للمنتج ${product.name}.`,
      null,
      { imageId: image.id, imageMimeType, imageSizeBytes: imageData.byteLength },
    );
    return { id: image.id, imageVersion: image.createdAt.getTime() };
  });
}

export async function removeProductImage(productId: string, imageId: string, actorUserId: string) {
  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const image = await tx.productImage.findFirst({
      where: { id: imageId, productId },
      select: { id: true, imageMimeType: true, product: { select: { name: true } } },
    });
    if (!image) productError("صورة المنتج المطلوبة غير موجودة.", "PRODUCT_IMAGE_NOT_FOUND", 404);

    await tx.productImage.delete({ where: { id: image.id } });
    await writeProductAudit(
      tx,
      actorUserId,
      "PRODUCT_IMAGE_REMOVED",
      productId,
      `إزالة صورة من المنتج ${image.product.name}.`,
      { imageId: image.id, imageMimeType: image.imageMimeType },
      null,
    );
    return { id: image.id, removed: true };
  });
}

export async function getProductImage(productId: string, imageId: string, allowUnpublished = false) {
  return getPrismaClient().productImage.findFirst({
    where: {
      id: imageId,
      productId,
      ...(allowUnpublished ? {} : { product: { isActive: true, isPublished: true, category: { isActive: true } } }),
    },
    select: { imageData: true, imageMimeType: true, createdAt: true },
  });
}

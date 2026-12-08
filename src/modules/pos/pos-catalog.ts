import "server-only";
import { getPrismaClient } from "@/server/db/prisma";
import { listCategories } from "@/modules/catalog/category-management";
import { calculateAvailableQuantity } from "@/modules/inventory/inventory-calculations";
import { findPrimaryWarehouse } from "@/modules/inventory/inventory-management";
import type { PosCatalogData, PosCatalogProduct, PosCatalogVariant } from "./pos-catalog-types";
import type { PosCatalogQuery } from "./pos-catalog-validation";

export const POS_CATALOG_PAGE_SIZE = 60;

function decimalQuantity(value: { toFixed: (digits: number) => string } | null | undefined): string {
  return (value ?? 0).toFixed(3);
}

export async function getPosCatalog(query: PosCatalogQuery): Promise<PosCatalogData> {
  const prisma = getPrismaClient();
  const warehouse = await findPrimaryWarehouse(prisma);
  const search = query.barcode ?? query.search;

  const [rows, categories, settings] = await Promise.all([
    prisma.product.findMany({
      where: {
        isActive: true,
        category: { isActive: true },
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { variants: { some: { isActive: true, sku: { contains: search, mode: "insensitive" } } } },
                { variants: { some: { isActive: true, barcode: { contains: search, mode: "insensitive" } } } },
              ],
            }
          : {}),
        ...(query.barcode ? { variants: { some: { isActive: true, barcode: query.barcode } } } : {}),
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * POS_CATALOG_PAGE_SIZE,
      take: POS_CATALOG_PAGE_SIZE + 1,
      select: {
        id: true,
        name: true,
        categoryId: true,
        basePrice: true,
        category: { select: { name: true } },
        images: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          take: 1,
          select: { id: true },
        },
        variants: {
          where: { isActive: true },
          orderBy: [{ sku: "asc" }],
          select: {
            id: true,
            sku: true,
            barcode: true,
            priceOverride: true,
            inventoryBalances: {
              where: { warehouseId: warehouse.id },
              take: 1,
              select: { onHand: true, reserved: true },
            },
            attributeValues: {
              orderBy: { attributeId: "asc" },
              select: {
                attributeValue: {
                  select: {
                    value: true,
                    attribute: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
    listCategories(false),
    prisma.storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);

  const hasMore = rows.length > POS_CATALOG_PAGE_SIZE;
  const products: PosCatalogProduct[] = rows.slice(0, POS_CATALOG_PAGE_SIZE).map((product) => ({
    id: product.id,
    name: product.name,
    categoryId: product.categoryId,
    categoryName: product.category.name,
    basePrice: product.basePrice.toFixed(2),
    imageUrl: product.images[0]
      ? `/api/pos/catalog/products/${product.id}/images/${product.images[0].id}`
      : null,
    variants: product.variants.map((variant): PosCatalogVariant => {
      const balance = variant.inventoryBalances[0];
      const onHand = decimalQuantity(balance?.onHand);
      const reserved = decimalQuantity(balance?.reserved);
      const available = calculateAvailableQuantity(onHand, reserved);
      return {
        id: variant.id,
        sku: variant.sku,
        barcode: variant.barcode,
        effectivePrice: (variant.priceOverride ?? product.basePrice).toFixed(2),
        attributes: variant.attributeValues.map((link) => ({
          name: link.attributeValue.attribute.name,
          value: link.attributeValue.value,
        })),
        onHand,
        reserved,
        available,
        isAvailable: Number(available) > 0,
      };
    }),
  }));

  let barcodeMatch: PosCatalogData["barcodeMatch"] = null;
  if (query.barcode) {
    for (const product of products) {
      const variant = product.variants.find((item) => item.barcode === query.barcode);
      if (variant) {
        barcodeMatch = {
          productId: product.id,
          productName: product.name,
          variantId: variant.id,
          sku: variant.sku,
          barcode: query.barcode,
          effectivePrice: variant.effectivePrice,
          attributes: variant.attributes,
          available: variant.available,
          isAvailable: variant.isAvailable,
        };
        break;
      }
    }
  }

  return {
    warehouse: {
      id: warehouse.id,
      code: warehouse.code,
      name: warehouse.name,
      branchName: warehouse.branch.name,
    },
    currencyCode: settings?.currencyCode ?? "EGP",
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      parentId: category.parentId,
    })),
    products,
    barcodeMatch,
    page: query.page,
    pageSize: POS_CATALOG_PAGE_SIZE,
    hasMore,
  };
}

export async function getPosProductImage(productId: string, imageId: string) {
  return getPrismaClient().productImage.findFirst({
    where: {
      id: imageId,
      productId,
      product: { isActive: true, category: { isActive: true } },
    },
    select: { imageData: true, imageMimeType: true },
  });
}

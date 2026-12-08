import "server-only";
import { getPrismaClient } from "@/server/db/prisma";

const STORE_PRODUCT_LIMIT = 500;
const DEFAULT_PAGE_SIZE = 24;
const BEST_SELLER_WINDOW_DAYS = 90;

type AttributeValue = {
  attributeId: string;
  attribute: { id: string; name: string; key: string };
  value: string;
};

export interface StorefrontVariant {
  id: string;
  sku: string;
  price: string;
  availableQuantity: number;
  attributes: Array<{
    attributeId: string;
    name: string;
    key: string;
    value: string;
  }>;
}

export interface StorefrontProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  basePrice: string;
  price: string;
  maximumPrice: string;
  availableQuantity: number;
  isAvailable: boolean;
  images: Array<{ id: string; url: string; mimeType: string; sortOrder: number }>;
  variants: StorefrontVariant[];
  createdAt: string;
  soldQuantity: number;
}

export interface StorefrontCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  productCount: number;
  children: Array<{
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
    productCount: number;
  }>;
}

export interface StorefrontAttributeFilter {
  id: string;
  name: string;
  key: string;
  values: string[];
}

export interface StorefrontCatalogFilters {
  query?: string;
  categorySlug?: string;
  size?: string;
  color?: string;
  minimumPrice?: string;
  maximumPrice?: string;
  availableOnly?: boolean;
  sort?: "newest" | "best-selling" | "price-asc" | "price-desc";
  page?: number;
}

export interface StorefrontCatalogResult {
  products: StorefrontProduct[];
  categories: StorefrontCategory[];
  sizeOptions: string[];
  colorOptions: string[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  filters: Required<Pick<StorefrontCatalogFilters, "sort">> & StorefrontCatalogFilters;
  currencyCode: string;
}

export interface StorefrontHomeData {
  categories: StorefrontCategory[];
  latestProducts: StorefrontProduct[];
  bestSellingProducts: StorefrontProduct[];
  currencyCode: string;
}

export interface StorefrontProductPageData {
  product: StorefrontProduct;
  relatedProducts: StorefrontProduct[];
  categories: StorefrontCategory[];
  currencyCode: string;
}

function getCurrencyCode(value: string | null | undefined): string {
  const candidate = value?.trim().toUpperCase();
  return candidate && /^[A-Z]{3}$/.test(candidate) ? candidate : "EGP";
}

export function isSizeAttribute(key: string, name: string): boolean {
  const normalizedKey = key.normalize("NFKC").toLocaleLowerCase("ar-EG");
  const normalizedName = name.normalize("NFKC").toLocaleLowerCase("ar-EG");
  return ["size", "sizes", "apparel-size"].includes(normalizedKey)
    || normalizedName.includes("مقاس")
    || normalizedName.includes("حجم")
    || normalizedKey.includes("size");
}

export function isColorAttribute(key: string, name: string): boolean {
  const normalizedKey = key.normalize("NFKC").toLocaleLowerCase("ar-EG");
  const normalizedName = name.normalize("NFKC").toLocaleLowerCase("ar-EG");
  return ["color", "colour", "colors", "colours"].includes(normalizedKey)
    || normalizedName.includes("لون")
    || normalizedKey.includes("color")
    || normalizedKey.includes("colour");
}

function getAvailableQuantity(balances: Array<{ onHand: { toNumber(): number }; reserved: { toNumber(): number } }>): number {
  return balances.reduce((total, balance) => {
    const available = balance.onHand.toNumber() - balance.reserved.toNumber();
    return total + Math.max(0, available);
  }, 0);
}

async function getPublicProducts(): Promise<StorefrontProduct[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.product.findMany({
    where: {
      isActive: true,
      isPublished: true,
      category: { isActive: true },
    },
    orderBy: [{ createdAt: "desc" }, { name: "asc" }],
    take: STORE_PRODUCT_LIMIT,
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      categoryId: true,
      basePrice: true,
      createdAt: true,
      category: { select: { name: true, slug: true } },
      images: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, imageMimeType: true, sortOrder: true },
      },
      variants: {
        where: { isActive: true },
        orderBy: [{ createdAt: "asc" }, { sku: "asc" }],
        select: {
          id: true,
          sku: true,
          priceOverride: true,
          attributeValues: {
            where: { attributeValue: { isActive: true } },
            orderBy: { attributeId: "asc" },
            select: {
              attributeId: true,
              attributeValue: {
                select: {
                  value: true,
                  attribute: { select: { id: true, name: true, key: true } },
                },
              },
            },
          },
          inventoryBalances: {
            where: { warehouse: { isActive: true, branch: { isActive: true } } },
            select: { onHand: true, reserved: true },
          },
        },
      },
    },
  });

  const variantProductIds = new Map(
    rows.flatMap((product) => product.variants.map((variant) => [variant.id, product.id] as const)),
  );
  const salesSince = new Date();
  salesSince.setDate(salesSince.getDate() - BEST_SELLER_WINDOW_DAYS);
  const soldQuantities = await prisma.posSaleItem.groupBy({
    by: ["variantId"],
    where: {
      sale: { status: "COMPLETED", soldAt: { gte: salesSince } },
      variantId: { in: Array.from(variantProductIds.keys()) },
    },
    _sum: { quantity: true },
  });
  const salesByProduct = new Map<string, number>();
  for (const soldQuantity of soldQuantities) {
    const productId = variantProductIds.get(soldQuantity.variantId);
    const quantity = soldQuantity._sum.quantity?.toNumber() ?? 0;
    if (productId) salesByProduct.set(productId, (salesByProduct.get(productId) ?? 0) + quantity);
  }

  return rows.map((product) => {
    const basePrice = Number(product.basePrice.toFixed(2));
    const mappedVariants: StorefrontVariant[] = product.variants.map((variant) => {
      const attributes: AttributeValue[] = variant.attributeValues.map((link) => ({
        attributeId: link.attributeId,
        attribute: link.attributeValue.attribute,
        value: link.attributeValue.value,
      }));
      const price = variant.priceOverride?.toFixed(2) ?? product.basePrice.toFixed(2);
      return {
        id: variant.id,
        sku: variant.sku,
        price,
        availableQuantity: getAvailableQuantity(variant.inventoryBalances),
        attributes: attributes.map((item) => ({
          attributeId: item.attributeId,
          name: item.attribute.name,
          key: item.attribute.key,
          value: item.value,
        })),
      };
    });
    const variantPrices = mappedVariants.map((variant) => Number(variant.price));
    const price = variantPrices.length > 0 ? Math.min(...variantPrices) : basePrice;
    const maximumPrice = variantPrices.length > 0 ? Math.max(...variantPrices) : basePrice;
    const availableQuantity = mappedVariants.reduce((total, variant) => total + variant.availableQuantity, 0);

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      categoryId: product.categoryId,
      categoryName: product.category.name,
      categorySlug: product.category.slug,
      basePrice: product.basePrice.toFixed(2),
      price: price.toFixed(2),
      maximumPrice: maximumPrice.toFixed(2),
      availableQuantity,
      isAvailable: availableQuantity > 0,
      images: product.images.map((image) => ({
        id: image.id,
        url: `/api/catalog/products/${product.id}/images/${image.id}`,
        mimeType: image.imageMimeType,
        sortOrder: image.sortOrder,
      })),
      variants: mappedVariants,
      createdAt: product.createdAt.toISOString(),
      soldQuantity: salesByProduct.get(product.id) ?? 0,
    };
  });
}

export async function getStorefrontCategories(): Promise<StorefrontCategory[]> {
  const rows = await getPrismaClient().category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      imageMimeType: true,
      imageUpdatedAt: true,
      _count: { select: { products: { where: { isActive: true, isPublished: true } } } },
      children: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          slug: true,
          imageMimeType: true,
          imageUpdatedAt: true,
          _count: { select: { products: { where: { isActive: true, isPublished: true } } } },
        },
      },
    },
  });

  return rows.map((category) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    imageUrl: category.imageMimeType
      ? `/api/catalog/categories/${category.id}/image?v=${category.imageUpdatedAt?.getTime() ?? 0}`
      : null,
    productCount: category._count.products + category.children.reduce((total, child) => total + child._count.products, 0),
    children: category.children.map((child) => ({
      id: child.id,
      name: child.name,
      slug: child.slug,
      imageUrl: child.imageMimeType
        ? `/api/catalog/categories/${child.id}/image?v=${child.imageUpdatedAt?.getTime() ?? 0}`
        : null,
      productCount: child._count.products,
    })),
  })).filter((category) => category.productCount > 0 || category.children.length > 0);
}

async function getStoreCurrencyCode(): Promise<string> {
  const settings = await getPrismaClient().storeSettings.findUnique({
    where: { id: "default" },
    select: { currencyCode: true },
  });
  return getCurrencyCode(settings?.currencyCode);
}

function getAttributeOptions(products: StorefrontProduct[], predicate: (key: string, name: string) => boolean): string[] {
  const values = new Set<string>();
  for (const product of products) {
    for (const variant of product.variants) {
      for (const attribute of variant.attributes) {
        if (predicate(attribute.key, attribute.name)) values.add(attribute.value);
      }
    }
  }
  return Array.from(values).sort((a, b) => a.localeCompare(b, "ar"));
}

function matchesSelectedAttributes(product: StorefrontProduct, size: string, color: string): boolean {
  if (!size && !color) return true;
  return product.variants.some((variant) => {
    const hasSize = !size || variant.attributes.some((attribute) =>
      isSizeAttribute(attribute.key, attribute.name) && attribute.value === size);
    const hasColor = !color || variant.attributes.some((attribute) =>
      isColorAttribute(attribute.key, attribute.name) && attribute.value === color);
    return hasSize && hasColor;
  });
}

export async function getStorefrontHome(): Promise<StorefrontHomeData> {
  const [products, categories, currencyCode] = await Promise.all([
    getPublicProducts(),
    getStorefrontCategories(),
    getStoreCurrencyCode(),
  ]);
  return {
    categories,
    latestProducts: products.slice(0, 8),
    bestSellingProducts: products
      .filter((product) => product.soldQuantity > 0)
      .sort((a, b) => b.soldQuantity - a.soldQuantity)
      .slice(0, 8),
    currencyCode,
  };
}

export async function getStorefrontCatalog(filters: StorefrontCatalogFilters = {}): Promise<StorefrontCatalogResult> {
  const [allProducts, categories, currencyCode] = await Promise.all([
    getPublicProducts(),
    getStorefrontCategories(),
    getStoreCurrencyCode(),
  ]);
  const query = filters.query?.trim().toLocaleLowerCase("ar-EG") ?? "";
  const size = filters.size?.trim() ?? "";
  const color = filters.color?.trim() ?? "";
  const minimumPrice = filters.minimumPrice ? Number(filters.minimumPrice) : null;
  const maximumPrice = filters.maximumPrice ? Number(filters.maximumPrice) : null;
  const validMinimum = minimumPrice !== null && Number.isFinite(minimumPrice) ? Math.max(0, minimumPrice) : null;
  const validMaximum = maximumPrice !== null && Number.isFinite(maximumPrice) ? Math.max(0, maximumPrice) : null;
  const category = filters.categorySlug ? categories.find((item) => item.slug === filters.categorySlug) : null;
  const childSlugs = new Set(category?.children.map((child) => child.slug) ?? []);
  const sort = filters.sort ?? "newest";

  const filtered = allProducts.filter((product) => {
    const matchesQuery = !query || [product.name, product.description ?? "", product.categoryName,
      ...product.variants.map((variant) => variant.sku)]
      .some((value) => value.toLocaleLowerCase("ar-EG").includes(query));
    const matchesCategory = !filters.categorySlug || product.categorySlug === filters.categorySlug || childSlugs.has(product.categorySlug);
    const matchesAttributes = matchesSelectedAttributes(product, size, color);
    const matchesMinimum = validMinimum === null || Number(product.maximumPrice) >= validMinimum;
    const matchesMaximum = validMaximum === null || Number(product.price) <= validMaximum;
    const matchesAvailability = !filters.availableOnly || product.isAvailable;
    return matchesQuery && matchesCategory && matchesAttributes && matchesMinimum && matchesMaximum && matchesAvailability;
  });

  if (sort === "best-selling") filtered.sort((a, b) => b.soldQuantity - a.soldQuantity || b.createdAt.localeCompare(a.createdAt));
  else if (sort === "price-asc") filtered.sort((a, b) => Number(a.price) - Number(b.price));
  else if (sort === "price-desc") filtered.sort((a, b) => Number(b.price) - Number(a.price));
  else filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const totalCount = filtered.length;
  const pageSize = DEFAULT_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = Math.min(Math.max(1, Math.floor(filters.page ?? 1) || 1), totalPages);
  const offset = (page - 1) * pageSize;

  return {
    products: filtered.slice(offset, offset + pageSize),
    categories,
    sizeOptions: getAttributeOptions(allProducts, isSizeAttribute),
    colorOptions: getAttributeOptions(allProducts, isColorAttribute),
    totalCount,
    page,
    pageSize,
    totalPages,
    filters: {
      ...filters,
      sort,
      query,
      size,
      color,
      minimumPrice: filters.minimumPrice ?? "",
      maximumPrice: filters.maximumPrice ?? "",
      availableOnly: Boolean(filters.availableOnly),
      page,
    },
    currencyCode,
  };
}

export async function getStorefrontProductPage(slug: string): Promise<StorefrontProductPageData | null> {
  const [products, categories, currencyCode] = await Promise.all([
    getPublicProducts(),
    getStorefrontCategories(),
    getStoreCurrencyCode(),
  ]);
  const product = products.find((item) => item.slug === slug);
  if (!product) return null;
  const relatedProducts = products
    .filter((item) => item.categoryId === product.categoryId && item.id !== product.id)
    .slice(0, 4);
  return { product, relatedProducts, categories, currencyCode };
}


import type { Metadata } from "next";
import { getStorefrontCatalog, type StorefrontCatalogFilters } from "@/modules/storefront/storefront";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { StorefrontCatalogView } from "@/components/storefront/storefront-catalog-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "المتجر", description: "تصفح المنتجات الرجالية المتاحة في متجر نَسَق." };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function toFilters(searchParams: Record<string, string | string[] | undefined>): StorefrontCatalogFilters {
  const sort = first(searchParams.sort);
  return {
    query: first(searchParams.q),
    categorySlug: first(searchParams.categorySlug),
    size: first(searchParams.size),
    color: first(searchParams.color),
    minimumPrice: first(searchParams.min),
    maximumPrice: first(searchParams.max),
    availableOnly: ["1", "true"].includes(first(searchParams.available) ?? ""),
    sort: sort === "best-selling" || sort === "price-asc" || sort === "price-desc" ? sort : "newest",
    page: Number(first(searchParams.page) ?? 1),
  };
}

export default async function ShopPage({ searchParams }: { searchParams: SearchParams }) {
  const filters = toFilters(await searchParams);
  const catalog = await getStorefrontCatalog(filters);
  return (
    <StorefrontLayout categories={catalog.categories}>
      <StorefrontCatalogView catalog={catalog} title="كل المنتجات" description="اكتشف المجموعة الرجالية واختر المنتجات حسب المقاس واللون والسعر والتوفر." actionPath="/shop" />
    </StorefrontLayout>
  );
}

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getStorefrontCatalog } from "@/modules/storefront/storefront";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { StorefrontCatalogView } from "@/components/storefront/storefront-catalog-view";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const catalog = await getStorefrontCatalog({ categorySlug: slug });
  const category = catalog.categories.find((item) => item.slug === slug)
    ?? catalog.categories.flatMap((item) => item.children).find((item) => item.slug === slug);
  return { title: category?.name ?? "التصنيف", description: category?.name ? `تصفح منتجات ${category.name} من نَسَق.` : "تصفح تصنيفات متجر نَسَق." };
}

export default async function StorefrontCategoryPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: SearchParams;
}) {
  const [{ slug }, rawSearch] = await Promise.all([params, searchParams]);
  const categoryData = await getStorefrontCatalog({ categorySlug: slug });
  const category = categoryData.categories.find((item) => item.slug === slug)
    ?? categoryData.categories.flatMap((item) => item.children).find((item) => item.slug === slug);
  if (!category) notFound();

  const sort = first(rawSearch.sort);
  const catalog = await getStorefrontCatalog({
    categorySlug: slug,
    query: first(rawSearch.q),
    size: first(rawSearch.size),
    color: first(rawSearch.color),
    minimumPrice: first(rawSearch.min),
    maximumPrice: first(rawSearch.max),
    availableOnly: ["1", "true"].includes(first(rawSearch.available) ?? ""),
    sort: sort === "best-selling" || sort === "price-asc" || sort === "price-desc" ? sort : "newest",
    page: Number(first(rawSearch.page) ?? 1),
  });

  return (
    <StorefrontLayout categories={catalog.categories}>
      <StorefrontCatalogView catalog={catalog} title={category.name} description={categoryData.categories.find((item) => item.slug === slug)?.description ?? undefined} actionPath={`/shop/category/${slug}`} lockedCategory={slug} />
    </StorefrontLayout>
  );
}

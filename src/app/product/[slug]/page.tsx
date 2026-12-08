import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { StorefrontProductDetails } from "@/components/storefront/storefront-product-details";
import { getStorefrontProductPage } from "@/modules/storefront/storefront";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStorefrontProductPage(slug);
  if (!data) return { title: "المنتج غير موجود" };
  return {
    title: data.product.name,
    description: data.product.description ?? `تصفح تفاصيل ${data.product.name} من مجموعة نَسَق.`,
    openGraph: {
      title: data.product.name,
      description: data.product.description ?? `تصفح تفاصيل ${data.product.name} من مجموعة نَسَق.`,
      images: data.product.images[0] ? [data.product.images[0].url] : undefined,
    },
  };
}

export default async function StorefrontProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getStorefrontProductPage(slug);
  if (!data) notFound();

  return (
    <StorefrontLayout categories={data.categories}>
      <main className="mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
        <StorefrontProductDetails product={data.product} relatedProducts={data.relatedProducts} currencyCode={data.currencyCode} />
      </main>
    </StorefrontLayout>
  );
}

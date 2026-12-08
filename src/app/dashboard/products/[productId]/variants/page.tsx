import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { ProductVariantsManagement } from "@/components/catalog/product-variants-management";
import { listAttributes, getProductVariantManagement } from "@/modules/catalog/variant-management";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "متغيرات المنتج | نَسَق",
  robots: { index: false, follow: false },
};

type PageProps = { params: Promise<{ productId: string }> };

export default async function ProductVariantsPage({ params }: PageProps) {
  await requirePagePermission("catalog.manage");
  const { productId } = await params;
  const [management, attributes] = await Promise.all([
    getProductVariantManagement(productId),
    listAttributes(),
  ]);
  if (!management) notFound();

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / الكتالوج / المنتجات"
        title={`متغيرات: ${management.product.name}`}
        description="إدارة الألوان والمقاسات والخصائص، وتوليد التركيبات المتاحة مع SKU فريد لكل متغير."
        actions={(
          <Link href="/dashboard/products" className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold text-[#514a43] transition hover:bg-[#f6f3ee]">
            العودة إلى المنتجات
          </Link>
        )}
      />
      <ProductVariantsManagement initialData={management} initialAttributes={attributes} />
    </div>
  );
}

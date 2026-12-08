import type { Metadata } from "next";
import { ProductsManagement } from "@/components/catalog/products-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { listCategories } from "@/modules/catalog/category-management";
import { listProducts } from "@/modules/catalog/product-management";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "المنتجات | نَسَق",
  robots: { index: false, follow: false },
};

export default async function ProductsPage() {
  await requirePagePermission("catalog.manage");
  const [products, categories] = await Promise.all([listProducts(true), listCategories(true)]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / الكتالوج"
        title="المنتجات"
        description="إدارة بيانات المنتجات الأساسية وأسعارها وصورها وتصنيفاتها، والتحكم في تفعيلها ونشرها دون حذف سجلاتها."
      />
      <ProductsManagement initialProducts={products} categories={categories.map(({ id, name, slug, isActive }) => ({ id, name, slug, isActive }))} />
    </div>
  );
}

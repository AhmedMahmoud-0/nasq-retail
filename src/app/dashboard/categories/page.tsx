import type { Metadata } from "next";
import { CategoriesManagement } from "@/components/catalog/categories-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { listCategories } from "@/modules/catalog/category-management";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "التصنيفات | نَسَق",
  robots: { index: false, follow: false },
};

export default async function CategoriesPage() {
  await requirePagePermission("catalog.manage");
  const categories = await listCategories(true);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / الكتالوج"
        title="التصنيفات"
        description="إنشاء التصنيفات الرئيسية والفرعية، ورفع صورها، وترتيبها والتحكم في تفعيلها."
      />
      <CategoriesManagement initialCategories={categories} />
    </div>
  );
}

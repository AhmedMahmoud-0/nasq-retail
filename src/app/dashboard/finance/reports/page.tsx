import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { FinancialReportsManagement } from "@/components/finance/financial-reports-management";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "التقارير المالية | نَسَق",
  robots: { index: false, follow: false },
};

export default async function FinancialReportsPage() {
  await requirePagePermission("finance.view");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة المالية / التقارير"
        title="التقارير المالية"
        description="مراجعة الأرصدة والحركات والنتائج المالية، مع إمكانية الانتقال إلى تفاصيل الحسابات ومطابقة التقارير مع سجلاتها المصدرية."
      />
      <FinancialReportsManagement />
    </div>
  );
}

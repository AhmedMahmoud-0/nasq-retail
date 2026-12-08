import type { Metadata } from "next";
import { ChartOfAccountsManagement } from "@/components/finance/chart-of-accounts-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { getChartOfAccountsSetup } from "@/modules/accounting/chart-of-accounts";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "دليل الحسابات | نَسَق",
  robots: { index: false, follow: false },
};

export default async function ChartOfAccountsPage() {
  const session = await requirePagePermission("finance.view");
  const [setup, access] = await Promise.all([
    getChartOfAccountsSetup(),
    getUserAccessProfile(session.user.id),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة المالية / التأسيس"
        title="دليل الحسابات"
        description="إدارة هيكل الحسابات وتصنيفاتها، وربط حسابات النظام الأساسية، وتجهيز الأرصدة الافتتاحية قبل اعتمادها."
      />
      <ChartOfAccountsManagement
        initialSetup={setup}
        canManage={access?.permissions.has("finance.manage") ?? false}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { CashAccountsManagement } from "@/components/finance/cash-accounts-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { getCashManagementSetup } from "@/modules/accounting/cash-management";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "الخزينة والبنوك | نَسَق", robots: { index: false, follow: false } };
export default async function CashAccountsPage() {
  const session = await requirePagePermission("finance.view");
  const [setup, access] = await Promise.all([getCashManagementSetup(), getUserAccessProfile(session.user.id)]);
  return <div className="space-y-6">
    <DashboardPageHeader eyebrow="الإدارة المالية / النقدية" title="الخزينة والبنوك" description="إدارة حسابات النقدية والبنوك وطرق الدفع ومراجعة الأرصدة الدفترية المستخرجة من القيود المرحلة." />
    <CashAccountsManagement initialSetup={setup} canManage={access?.permissions.has("finance.manage") ?? false} />
  </div>;
}

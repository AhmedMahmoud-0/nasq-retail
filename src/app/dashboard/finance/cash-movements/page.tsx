import type { Metadata } from "next";
import { CashMovementsManagement } from "@/components/finance/cash-movements-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { getCashManagementSetup } from "@/modules/accounting/cash-management";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "المقبوضات والمدفوعات | نَسَق", robots: { index: false, follow: false } };
export default async function CashMovementsPage() {
  const session = await requirePagePermission("finance.view");
  const [setup, access] = await Promise.all([getCashManagementSetup(), getUserAccessProfile(session.user.id)]);
  return <div className="space-y-6">
    <DashboardPageHeader eyebrow="الإدارة المالية / حركة الأموال" title="المقبوضات والمدفوعات" description="تسجيل حركة الأموال وربطها بحساب خزينة أو بنك وطريقة دفع وحساب مقابل، مع ترحيل القيد المزدوج تلقائيًا." />
    <CashMovementsManagement initialSetup={setup} canManage={access?.permissions.has("finance.manage") ?? false} />
  </div>;
}

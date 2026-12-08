import type { Metadata } from "next";
import { ExpensesManagement } from "@/components/finance/expenses-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { getPaymentOptions } from "@/modules/accounting/cash-management";
import { getExpenseManagementSetup } from "@/modules/accounting/expenses";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "المصروفات | نَسَق", robots: { index: false, follow: false } };

export default async function ExpensesPage() {
  const session = await requirePagePermission("finance.view");
  const [setup, paymentOptions, access] = await Promise.all([
    getExpenseManagementSetup(),
    getPaymentOptions(),
    getUserAccessProfile(session.user.id),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة المالية / المصروفات"
        title="المصروفات"
        description="إدارة تصنيفات المصروفات التشغيلية، وتسجيل المصروفات النقدية والبنكية مع المرفقات وترحيل الأثر المحاسبي تلقائيًا."
      />
      <ExpensesManagement
        initialSetup={setup}
        initialCashAccounts={paymentOptions.cashAccounts}
        paymentMethods={paymentOptions.paymentMethods}
        canManage={access?.permissions.has("finance.manage") ?? false}
      />
    </div>
  );
}

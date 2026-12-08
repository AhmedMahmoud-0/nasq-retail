import type { Metadata } from "next";
import Link from "next/link";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { PosSalesHistory } from "@/components/pos/pos-sales-history";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "سجل مبيعات POS | نَسَق",
  robots: { index: false, follow: false },
};

export default async function PosSalesHistoryPage() {
  const session = await requirePagePermission("pos.sales.view");
  const access = await getUserAccessProfile(session.user.id);
  const canViewAllCashiers = access?.roleKeys.includes("admin") ?? false;

  return (
    <div className="space-y-6" dir="rtl">
      <DashboardPageHeader
        eyebrow="نقطة البيع / المبيعات"
        title="سجل مبيعات POS"
        description="استعراض عمليات البيع المسجلة والبحث فيها، ومراجعة تفاصيل الأصناف والتحصيل والوردية المرتبطة بكل عملية."
        actions={(
          <Link href="/dashboard/pos" className="inline-flex min-h-10 items-center justify-center rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#403b35] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2">
            العودة إلى نقطة البيع
          </Link>
        )}
      />
      <PosSalesHistory canViewAllCashiers={canViewAllCashiers} />
    </div>
  );
}

import type { Metadata } from "next";
import { JournalEntriesManagement } from "@/components/finance/journal-entries-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { getJournalEntrySetup } from "@/modules/accounting/journal-entries";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "القيود اليومية | نَسَق",
  robots: { index: false, follow: false },
};

export default async function JournalEntriesPage() {
  const session = await requirePagePermission("finance.view");
  const [setup, access] = await Promise.all([
    getJournalEntrySetup(),
    getUserAccessProfile(session.user.id),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة المالية / المحاسبة"
        title="القيود اليومية"
        description="إنشاء مسودات القيود وترحيلها بعد التحقق من توازن المدين والدائن، ومراجعة القيود الآلية والعكسية."
      />
      <JournalEntriesManagement
        initialSetup={setup}
        canManage={access?.permissions.has("finance.manage") ?? false}
      />
    </div>
  );
}

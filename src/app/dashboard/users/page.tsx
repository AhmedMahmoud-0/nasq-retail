import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { UsersManagement } from "@/components/users/users-management";
import { userHasPermission } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "إدارة المستخدمين | نَسَق",
  robots: { index: false, follow: false },
};

export default async function UsersPage() {
  const session = await requirePagePermission("users.view");
  const canManage = await userHasPermission(session.user.id, "users.manage");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / المستخدمون"
        title="المستخدمون"
        description="إدارة حسابات النظام وتعيين الأدوار والتحكم في حالة الحساب."
      />
      <UsersManagement canManage={canManage} currentUserId={session.user.id} />
    </div>
  );
}

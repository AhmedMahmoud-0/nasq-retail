import type { Metadata } from "next";
import { SuppliersManagement } from "@/components/suppliers/suppliers-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { listSuppliers } from "@/modules/suppliers/suppliers";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "الموردون | نَسَق",
  robots: { index: false, follow: false },
};

export default async function SuppliersPage() {
  const session = await requirePagePermission("suppliers.view");
  const [data, access] = await Promise.all([
    listSuppliers({ includeInactive: true, pageSize: 100 }),
    getUserAccessProfile(session.user.id),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / التوريد"
        title="الموردون"
        description="إدارة بيانات الموردين وحالاتهم، ومراجعة سجل الفواتير والمدفوعات والرصيد المستحق لكل مورد."
      />
      <SuppliersManagement
        initialSuppliers={data.suppliers}
        canManage={access?.permissions.has("suppliers.manage") ?? false}
      />
    </div>
  );
}

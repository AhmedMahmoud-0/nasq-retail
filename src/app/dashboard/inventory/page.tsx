import type { Metadata } from "next";
import { WarehouseInventory } from "@/components/inventory/warehouse-inventory";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { listPrimaryWarehouseInventory } from "@/modules/inventory/inventory-management";
import { listPrimaryWarehouseStockMovements } from "@/modules/inventory/stock-movements";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "المخزون | نَسَق",
  robots: { index: false, follow: false },
};

export default async function InventoryPage() {
  const session = await requirePagePermission("inventory.view");
  const [inventory, movements, access] = await Promise.all([
    listPrimaryWarehouseInventory(),
    listPrimaryWarehouseStockMovements(),
    getUserAccessProfile(session.user.id),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / المخزون"
        title="المخزون"
        description="متابعة أرصدة المتغيرات وحدود المخزون، وتسجيل الاستلام والصرف والتسويات ومراجعة سجل الحركات."
      />
      <WarehouseInventory
        initialData={inventory}
        initialMovements={movements}
        canManage={access?.permissions.has("inventory.manage") ?? false}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { PurchasingManagement } from "@/components/purchasing/purchasing-management";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { listPurchaseInvoices, listPurchasingVariants } from "@/modules/purchasing/purchasing";
import { listSuppliers } from "@/modules/suppliers/suppliers";
import { getBusinessSettings } from "@/modules/settings/business-settings";
import { getPaymentOptions } from "@/modules/accounting/cash-management";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "المشتريات | نَسَق",
  robots: { index: false, follow: false },
};

export default async function PurchasingPage() {
  const session = await requirePagePermission("purchasing.view");
  const [invoices, supplierData, variants, access, settings, paymentOptions] = await Promise.all([
    listPurchaseInvoices(),
    listSuppliers({ includeInactive: false, page: 1, pageSize: 200 }),
    listPurchasingVariants(),
    getUserAccessProfile(session.user.id),
    getBusinessSettings(),
    getPaymentOptions(),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / التوريد"
        title="المشتريات"
        description="إدارة فواتير الموردين وبنودها، واعتماد الالتزامات المالية، وتسجيل الدفعات والاستلام الفعلي للمخزون."
      />
      <PurchasingManagement
        initialInvoices={invoices}
        suppliers={supplierData.suppliers.map(({ id, code, name }) => ({ id, code, name }))}
        variants={variants}
        currencyCode={settings.settings?.currencyCode ?? null}
        cashAccounts={paymentOptions.cashAccounts}
        paymentMethods={paymentOptions.paymentMethods}
        canManage={access?.permissions.has("purchasing.manage") ?? false}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { BusinessSettingsForm } from "@/components/settings/business-settings-form";
import { StorefrontCheckoutSettings } from "@/components/settings/storefront-checkout-settings";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { getBusinessSettings } from "@/modules/settings/business-settings";
import { listStorefrontPaymentOptions, listStorefrontShippingOptions } from "@/modules/storefront/checkout";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "إعدادات النشاط | نَسَق",
  robots: { index: false, follow: false },
};

export default async function BusinessSettingsPage() {
  await requirePagePermission("settings.manage");
  const [data, shippingOptions, paymentOptions] = await Promise.all([
    getBusinessSettings(),
    listStorefrontShippingOptions(true),
    listStorefrontPaymentOptions(),
  ]);
  const settings = data.settings ?? {
    storeName: "نَسَق",
    currencyCode: null,
    timeZone: null,
    locale: "ar-EG",
  };
  const branch = data.primaryBranch
    ? {
        name: data.primaryBranch.name,
        code: data.primaryBranch.code,
        warehouse: data.primaryBranch.warehouses[0] ?? null,
      }
    : null;

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / الإعدادات"
        title="إعدادات النشاط"
        description="إدارة اسم المتجر والعملة والمنطقة الزمنية، ومراجعة الفرع والمخزن الأساسيين."
      />
      <BusinessSettingsForm initialSettings={settings} primaryBranch={branch} />
      <StorefrontCheckoutSettings initialShippingOptions={shippingOptions} initialPaymentOptions={paymentOptions} />
    </div>
  );
}

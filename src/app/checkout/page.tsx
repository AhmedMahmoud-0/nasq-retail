import type { Metadata } from "next";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { StorefrontCheckoutView } from "@/components/storefront/storefront-checkout-view";
import { getStorefrontCategories } from "@/modules/storefront/storefront";
import { getStorefrontCheckoutIdentity, getStorefrontCheckoutOptions } from "@/modules/storefront/checkout";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { getCurrentSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "إتمام الطلب",
  description: "أدخل بيانات التوصيل واختر الشحن وطريقة الدفع لإتمام طلبك من نَسَق.",
};

export default async function StorefrontCheckoutPage() {
  const [categories, options, session] = await Promise.all([
    getStorefrontCategories(),
    getStorefrontCheckoutOptions(),
    getCurrentSession(),
  ]);
  let customer = null;
  if (session) {
    const access = await getUserAccessProfile(session.user.id);
    if (access?.roleKeys.includes("customer") && access.permissions.has("profile.view.own")) {
      customer = await getStorefrontCheckoutIdentity(session.user.id);
    }
  }
  return (
    <StorefrontLayout categories={categories}>
      <StorefrontCheckoutView options={options} customer={customer} />
    </StorefrontLayout>
  );
}

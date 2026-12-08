import type { Metadata } from "next";
import { GuestOrderTracking } from "@/components/orders/guest-order-tracking";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { getStorefrontCategories } from "@/modules/storefront/storefront";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تتبع الطلب | نَسَق", robots: { index: false, follow: false } };

export default async function TrackOrderPage() {
  const categories = await getStorefrontCategories();
  return (
    <StorefrontLayout categories={categories}>
      <main className="mx-auto w-full max-w-[1000px] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <GuestOrderTracking />
      </main>
    </StorefrontLayout>
  );
}

import type { Metadata } from "next";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { StorefrontCartView } from "@/components/storefront/storefront-cart-view";
import { getStorefrontCategories } from "@/modules/storefront/storefront";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "سلة التسوق",
  description: "راجع اختياراتك والكميات والأسعار قبل إتمام الشراء من نَسَق.",
};

export default async function StorefrontCartPage() {
  const categories = await getStorefrontCategories();
  return (
    <StorefrontLayout categories={categories}>
      <StorefrontCartView />
    </StorefrontLayout>
  );
}

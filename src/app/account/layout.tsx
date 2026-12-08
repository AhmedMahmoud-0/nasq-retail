import type { ReactNode } from "react";
import { CustomerAccountShell } from "@/components/customers/customer-account-shell";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { getStorefrontCategories } from "@/modules/storefront/storefront";
import { requirePagePermission } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function CustomerAccountLayout({ children }: { children: ReactNode }) {
  const session = await requirePagePermission("profile.view.own");
  const categories = await getStorefrontCategories();
  return (
    <StorefrontLayout categories={categories}>
      <CustomerAccountShell name={session.user.name}>{children}</CustomerAccountShell>
    </StorefrontLayout>
  );
}

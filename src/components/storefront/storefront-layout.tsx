import type { ReactNode } from "react";
import type { StorefrontCategory } from "@/modules/storefront/storefront";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { getCurrentSession } from "@/server/auth/session";
import { CustomerFavoriteAccessProvider } from "@/components/customers/customer-favorite-access";
import { StorefrontFooter } from "./storefront-footer";
import { StorefrontHeader } from "./storefront-header";
import { StorefrontCartProvider } from "./storefront-cart-provider";

export async function StorefrontLayout({ categories, children }: { categories: StorefrontCategory[]; children: ReactNode }) {
  const session = await getCurrentSession();
  const access = session ? await getUserAccessProfile(session.user.id) : null;
  const viewer = {
    signedIn: Boolean(session),
    isCustomer: access?.roleKeys.includes("customer") ?? false,
    isCashier: access?.roleKeys.includes("cashier") ?? false,
    canManageFavorites: access?.permissions.has("profile.view.own") ?? false,
  };

  return (
    <CustomerFavoriteAccessProvider canManageFavorites={viewer.canManageFavorites}>
      <StorefrontCartProvider isCustomer={viewer.isCustomer}>
        <div className="min-h-screen bg-[#f6f3ee] text-[#292724]">
          <StorefrontHeader categories={categories} viewer={viewer} />
          {children}
          <StorefrontFooter />
        </div>
      </StorefrontCartProvider>
    </CustomerFavoriteAccessProvider>
  );
}

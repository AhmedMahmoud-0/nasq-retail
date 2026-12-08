import type { Metadata } from "next";
import { CustomerFavoritesList } from "@/components/customers/customer-favorites-list";
import { listCustomerFavorites } from "@/modules/customers/customer-account";
import { getPrismaClient } from "@/server/db/prisma";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "المفضلة" };
export default async function CustomerFavoritesPage() {
  const session = await requirePagePermission("profile.view.own");
  const [favorites, settings] = await Promise.all([
    listCustomerFavorites(session.user.id),
    getPrismaClient().storeSettings.findUnique({ where: { id: "default" }, select: { currencyCode: true } }),
  ]);
  return <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-7"><div className="mb-5"><h2 className="text-lg font-bold">المنتجات المفضلة</h2><p className="mt-1 text-sm text-[#75695d]">احتفظ بالمنتجات التي ترغب في الرجوع إليها.</p></div><CustomerFavoritesList initialFavorites={favorites} currencyCode={settings?.currencyCode ?? "EGP"} /></section>;
}

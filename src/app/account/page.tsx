import Link from "next/link";
import { getCustomerAccount } from "@/modules/customers/customer-account";
import { requirePagePermission } from "@/server/auth/session";

export const metadata = { title: "حسابي" };
export default async function CustomerAccountPage() {
  const session = await requirePagePermission("profile.view.own");
  const account = await getCustomerAccount(session.user.id);
  type AccountTileHref =
    | "/account/profile"
    | "/account/addresses"
    | "/account/favorites"
    | "/account/settings"
    | "/account/orders";
  const tiles: Array<{ href: AccountTileHref; title: string; value: string; hint: string }> = [
    { href: "/account/profile", title: "بياناتي الشخصية", value: account.phone || "أكمل رقم الهاتف", hint: "الاسم والبريد والهاتف" },
    { href: "/account/addresses", title: "عناوين التوصيل", value: account.addressCount.toLocaleString("ar-EG"), hint: "إضافة وتعديل العناوين" },
    { href: "/account/favorites", title: "المنتجات المفضلة", value: account.favoriteCount.toLocaleString("ar-EG"), hint: "المنتجات التي حفظتها" },
    { href: "/account/orders", title: "طلباتي", value: account.orderCount.toLocaleString("ar-EG"), hint: "تفاصيل الطلبات ومتابعة حالتها" },
    { href: "/account/settings", title: "إعدادات الحساب", value: "الأمان", hint: "إدارة كلمة المرور" },
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((tile) => <Link key={tile.href} href={tile.href} className="rounded-2xl border border-[#e8e1d8] bg-white p-5 transition hover:border-[#b6a38f]"><h2 className="font-bold">{tile.title}</h2><p className="mt-3 text-lg font-semibold text-[#292724]">{tile.value}</p><p className="mt-1 text-xs text-[#75695d]">{tile.hint}</p></Link>)}
      </div>
      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold">طلباتك</h2><p className="mt-2 text-sm leading-7 text-[#75695d]">راجع الطلبات السابقة وتابع آخر تحديث لحالة كل طلب.</p></div>
          <Link href="/account/orders" className="inline-flex min-h-10 items-center rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white">عرض طلباتي</Link>
        </div>
      </section>
    </div>
  );
}

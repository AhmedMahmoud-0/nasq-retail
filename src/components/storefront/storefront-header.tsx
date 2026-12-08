import Image from "next/image";
import Link from "next/link";
import type { StorefrontCategory } from "@/modules/storefront/storefront";
import { StorefrontCartLink } from "./storefront-cart-link";
type StorefrontHeaderProps = {
  categories: StorefrontCategory[];
  viewer: { signedIn: boolean; isCustomer: boolean; isCashier: boolean; canManageFavorites: boolean };
};

export function StorefrontHeader({ categories, viewer }: StorefrontHeaderProps) {
  const navigationCategories = categories.slice(0, 5);
  const accountHref = !viewer.signedIn ? "/login" : viewer.isCustomer ? "/account" : viewer.isCashier ? "/dashboard/pos" : "/dashboard";
  const accountLabel = !viewer.signedIn ? "تسجيل الدخول" : viewer.isCustomer ? "حسابي" : viewer.isCashier ? "نقطة البيع" : "الإدارة";

  return (
    <header className="sticky top-0 z-40 border-b border-[#e8e1d8] bg-[#f6f3ee]/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <details className="relative xl:hidden">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-[10px] border border-[#e8e1d8] bg-white text-[#292724] [&::-webkit-details-marker]:hidden" aria-label="فتح القائمة">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </summary>
            <nav className="absolute right-0 top-12 flex min-w-56 flex-col gap-1 rounded-xl border border-[#e8e1d8] bg-white p-2 shadow-xl" aria-label="قائمة المتجر">
              <Link className="rounded-lg px-3 py-2.5 text-sm hover:bg-[#f6f3ee]" href="/">الرئيسية</Link>
              <Link className="rounded-lg px-3 py-2.5 text-sm hover:bg-[#f6f3ee]" href="/shop">كل المنتجات</Link>
              {navigationCategories.map((category) => (
                <Link key={category.id} className="rounded-lg px-3 py-2.5 text-sm hover:bg-[#f6f3ee]" href={`/shop/category/${category.slug}`}>
                  {category.name}
                </Link>
              ))}
            </nav>
          </details>
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="نَسَق - الرئيسية">
            <Image src="/brand-mark.svg" alt="" width={38} height={38} priority />
            <span className="text-[21px] font-bold tracking-tight text-[#292724] sm:text-2xl">نَسَق</span>
          </Link>
        </div>

        <nav className="hidden items-center gap-4 text-sm font-medium text-[#75695d] xl:flex" aria-label="التنقل الرئيسي">
          <Link href="/" className="transition hover:text-[#292724]">الرئيسية</Link>
          <Link href="/shop" className="transition hover:text-[#292724]">كل المنتجات</Link>
          {navigationCategories.map((category) => (
            <Link key={category.id} href={`/shop/category/${category.slug}`} className="transition hover:text-[#292724]">
              {category.name}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <form action="/shop" method="get" className="hidden w-48 items-center gap-2 rounded-[10px] border border-[#e8e1d8] bg-white px-3 lg:flex xl:w-64">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#75695d" strokeWidth="1.7" aria-hidden="true">
              <circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" />
            </svg>
            <input name="q" type="search" placeholder="ابحث عن قطعة..." className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#a69a8d]" aria-label="ابحث في المنتجات" />
          </form>
          <Link href={accountHref} className="inline-flex h-10 items-center rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-xs font-semibold text-[#75695d] transition hover:border-[#b6a38f] hover:text-[#292724]">
            {accountLabel}
          </Link>
          <Link href={viewer.canManageFavorites ? "/account/favorites" : viewer.signedIn ? accountHref : "/login?next=%2Faccount%2Ffavorites"} aria-label="المفضلة" title="المنتجات المفضلة" className="grid size-10 place-items-center rounded-[10px] border border-[#e8e1d8] bg-white text-[#75695d] transition hover:text-[#292724]">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20.8 8.6c0 5.1-8.8 10.1-8.8 10.1S3.2 13.7 3.2 8.6A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.8 2.2Z" />
            </svg>
          </Link>
          <StorefrontCartLink />
        </div>
      </div>
      <form action="/shop" method="get" className="mx-auto flex w-full min-w-0 max-w-[1440px] items-center gap-2 px-4 pb-3 sm:px-6 lg:hidden">
        <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-[#e8e1d8] bg-white px-3">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#75695d" strokeWidth="1.7" aria-hidden="true">
            <circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" />
          </svg>
          <input name="q" type="search" placeholder="ابحث عن قميص أو بنطال..." className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#a69a8d]" aria-label="ابحث في المنتجات" />
        </div>
        <button type="submit" className="h-10 shrink-0 rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white">بحث</button>
      </form>
    </header>
  );
}

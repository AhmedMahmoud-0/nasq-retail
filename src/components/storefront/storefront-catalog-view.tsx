import Link from "next/link";
import type { Route } from "next";
import type { StorefrontCatalogResult } from "@/modules/storefront/storefront";
import { StorefrontProductGrid } from "./storefront-product-card";

type Props = {
  catalog: StorefrontCatalogResult;
  title: string;
  description?: string | null;
  actionPath: string;
  lockedCategory?: string;
};

function buildPageHref(path: string, catalog: StorefrontCatalogResult, page: number): Route {
  const params = new URLSearchParams();
  const { query, size, color, minimumPrice, maximumPrice, availableOnly, sort } = catalog.filters;
  if (query) params.set("q", query);
  if (size) params.set("size", size);
  if (color) params.set("color", color);
  if (minimumPrice) params.set("min", minimumPrice);
  if (maximumPrice) params.set("max", maximumPrice);
  if (availableOnly) params.set("available", "1");
  if (sort !== "newest") params.set("sort", sort);
  params.set("page", String(page));
  return `${path}?${params.toString()}` as Route;
}

function FilterFields({ catalog, lockedCategory }: { catalog: StorefrontCatalogResult; lockedCategory?: string }) {
  return (
    <>
      {lockedCategory ? <input type="hidden" name="categorySlug" value={lockedCategory} /> : null}
      <label className="block text-sm font-medium">
        البحث
        <input type="search" name="q" defaultValue={catalog.filters.query} placeholder="ابحث عن منتج..." className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none transition focus:border-[#b6a38f]" />
      </label>
      {!lockedCategory ? (
        <label className="block text-sm font-medium">
          التصنيف
          <select name="categorySlug" defaultValue="" className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#b6a38f]">
            <option value="">كل التصنيفات</option>
            {catalog.categories.map((category) => (
              <optgroup key={category.id} label={category.name}>
                <option value={category.slug}>{category.name}</option>
                {category.children.map((child) => <option key={child.id} value={child.slug}>{child.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      ) : null}
      <label className="block text-sm font-medium">
        المقاس
        <select aria-label="المقاس" name="size" defaultValue={catalog.filters.size} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#b6a38f]">
          <option value="">كل المقاسات</option>
          {catalog.sizeOptions.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">
        اللون
        <select aria-label="اللون" name="color" defaultValue={catalog.filters.color} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#b6a38f]">
          <option value="">كل الألوان</option>
          {catalog.colorOptions.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm font-medium">
          أقل سعر
          <input aria-label="أقل سعر" type="number" name="min" min="0" step="0.01" defaultValue={catalog.filters.minimumPrice} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#b6a38f]" />
        </label>
        <label className="block text-sm font-medium">
          أعلى سعر
          <input aria-label="أعلى سعر" type="number" name="max" min="0" step="0.01" defaultValue={catalog.filters.maximumPrice} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#b6a38f]" />
        </label>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-3 text-sm">
        <input type="checkbox" name="available" value="1" defaultChecked={catalog.filters.availableOnly} className="size-4 accent-[#292724]" />
        المتاح فقط
      </label>
      <label className="block text-sm font-medium">
        الترتيب
        <select name="sort" defaultValue={catalog.filters.sort} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#b6a38f]">
          <option value="newest">الأحدث</option>
          <option value="best-selling">الأكثر مبيعًا في الفروع</option>
          <option value="price-asc">السعر: من الأقل للأعلى</option>
          <option value="price-desc">السعر: من الأعلى للأقل</option>
        </select>
      </label>
      <div className="flex gap-2">
        <button type="submit" className="h-11 flex-1 rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white">تطبيق التصفية</button>
        <Link href={lockedCategory ? `/shop/category/${lockedCategory}` : "/shop"} className="inline-flex h-11 items-center justify-center rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm font-semibold">مسح</Link>
      </div>
    </>
  );
}

export function StorefrontCatalogView({ catalog, title, description, actionPath, lockedCategory }: Props) {
  const showingFrom = catalog.totalCount === 0 ? 0 : (catalog.page - 1) * catalog.pageSize + 1;
  const showingTo = Math.min(catalog.page * catalog.pageSize, catalog.totalCount);

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <nav className="mb-5 flex items-center gap-2 text-xs text-[#75695d]" aria-label="مسار التنقل">
        <Link href="/" className="hover:text-[#292724]">الرئيسية</Link><span>/</span>
        {lockedCategory ? <><Link href="/shop" className="hover:text-[#292724]">المتجر</Link><span>/</span><span>{title}</span></> : <span>المتجر</span>}
      </nav>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-[#e8e1d8] pb-6">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#75695d]">مجموعة نَسَق</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{title}</h1>
          {description ? <p className="mt-2 max-w-2xl text-sm leading-7 text-[#75695d]">{description}</p> : null}
        </div>
        <p className="text-sm text-[#75695d]">{catalog.totalCount.toLocaleString("ar-EG")} منتج</p>
      </div>

      <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <form action={actionPath} method="get" className="sticky top-28 space-y-5 rounded-xl border border-[#e8e1d8] bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="font-bold">تصفية المنتجات</h2><span className="text-xs text-[#75695d]">الفلاتر</span></div>
            <FilterFields catalog={catalog} lockedCategory={lockedCategory} />
          </form>
        </aside>

        <section className="min-w-0">
          <details className="mb-5 rounded-xl border border-[#e8e1d8] bg-white lg:hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <span>تصفية وترتيب المنتجات</span><span className="text-[#75695d]">+</span>
            </summary>
            <form action={actionPath} method="get" className="grid gap-4 border-t border-[#e8e1d8] p-4 sm:grid-cols-2">
              <FilterFields catalog={catalog} lockedCategory={lockedCategory} />
            </form>
          </details>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#75695d]">
            <p>عرض {showingFrom.toLocaleString("ar-EG")}–{showingTo.toLocaleString("ar-EG")} من {catalog.totalCount.toLocaleString("ar-EG")}</p>
            <span>الأسعار بعملة المتجر المحددة في الإعدادات</span>
          </div>
          <StorefrontProductGrid products={catalog.products} currencyCode={catalog.currencyCode} emptyMessage="جرّب تغيير الفلاتر أو البحث بكلمات أخرى." />

          {catalog.totalPages > 1 ? (
            <nav className="mt-10 flex items-center justify-center gap-2" aria-label="صفحات المنتجات">
              {catalog.page > 1 ? <Link href={buildPageHref(actionPath, catalog, catalog.page - 1)} className="inline-flex h-10 items-center rounded-[10px] border border-[#e8e1d8] bg-white px-4 text-sm font-semibold">السابق</Link> : null}
              <span className="px-3 text-sm text-[#75695d]">صفحة {catalog.page.toLocaleString("ar-EG")} من {catalog.totalPages.toLocaleString("ar-EG")}</span>
              {catalog.page < catalog.totalPages ? <Link href={buildPageHref(actionPath, catalog, catalog.page + 1)} className="inline-flex h-10 items-center rounded-[10px] border border-[#e8e1d8] bg-white px-4 text-sm font-semibold">التالي</Link> : null}
            </nav>
          ) : null}
        </section>
      </div>
    </main>
  );
}

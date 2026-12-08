import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getStorefrontHome } from "@/modules/storefront/storefront";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { StorefrontProductGrid } from "@/components/storefront/storefront-product-card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "نَسَق | ملابس رجالية",
  description: "اكتشف مجموعة نَسَق من الملابس الرجالية وتصفح المنتجات والتصنيفات المتاحة.",
};

export default async function HomePage() {
  const data = await getStorefrontHome();
  const heroProduct = data.latestProducts.find((product) => product.images.length > 0) ?? data.latestProducts[0];

  return (
    <StorefrontLayout categories={data.categories}>
      <main>
        <section className="mx-auto grid w-full max-w-[1440px] gap-7 px-4 pb-9 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-12 lg:px-8 lg:pb-16 lg:pt-12">
          <div className="order-2 py-2 lg:order-1">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#d9cbbd] bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#75695d]">
              <span className="size-1.5 rounded-full bg-[#b6a38f]" />
              أناقة رجالية بتفاصيل متناسقة
            </p>
            <h1 className="mt-5 max-w-2xl text-3xl font-bold leading-[1.55] tracking-tight sm:text-4xl lg:text-[46px]">
              اختياراتك اليومية، <span className="text-[#8a7968]">بأسلوب نَسَق.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-8 text-[#75695d] sm:text-base">
              اكتشف قطعًا رجالية متنوعة، واختر ما يناسبك من المقاسات والألوان المتاحة.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/shop" className="inline-flex h-12 items-center justify-center rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white transition hover:bg-[#413d38]">
                تسوق الآن
                <span className="mr-2" aria-hidden="true">←</span>
              </Link>
              {data.categories[0] ? (
                <Link href={`/shop/category/${data.categories[0].slug}`} className="inline-flex h-12 items-center justify-center rounded-[10px] border border-[#d6c9bb] bg-white/70 px-6 text-sm font-semibold text-[#292724] transition hover:bg-white">
                  تصفح التصنيفات
                </Link>
              ) : null}
            </div>
            <div className="mt-8 grid max-w-md grid-cols-3 gap-3 border-t border-[#e8e1d8] pt-5">
              <div><p className="text-lg font-bold">01</p><p className="mt-1 text-xs text-[#75695d]">اختيارات رجالية</p></div>
              <div><p className="text-lg font-bold">02</p><p className="mt-1 text-xs text-[#75695d]">متغيرات واضحة</p></div>
              <div><p className="text-lg font-bold">03</p><p className="mt-1 text-xs text-[#75695d]">توفر محدث</p></div>
            </div>
          </div>

          <div className="relative order-1 min-w-0 lg:order-2">
            <div className="relative aspect-[5/4] overflow-hidden rounded-2xl border border-[#e8e1d8] bg-[#eae3da] sm:aspect-[1.2/1] lg:aspect-[1.13/1]">
              {heroProduct?.images[0] ? (
                <Image src={heroProduct.images[0].url} alt={heroProduct.name} fill priority sizes="(max-width: 1023px) 100vw, 54vw" unoptimized className="object-cover" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(135deg,#eee8df,#ded3c6)]">
                  <div className="relative flex size-52 items-center justify-center rounded-full border border-[#cabaab] bg-[#f6f3ee]/50 sm:size-64">
                    <span className="text-8xl font-bold text-[#b6a38f] sm:text-9xl" aria-hidden="true">نَ</span>
                    <span className="absolute bottom-5 text-xs font-medium tracking-[0.22em] text-[#75695d]">مجموعة نَسَق</span>
                  </div>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#292724]/65 to-transparent px-5 pb-5 pt-16 text-white sm:px-7 sm:pb-7">
                <p className="text-xs text-white/80">مجموعة نَسَق</p>
                <p className="mt-1 text-lg font-bold sm:text-xl">{heroProduct?.name ?? "اكتشف المجموعة"}</p>
                <Link href={heroProduct ? `/product/${heroProduct.slug}` : "/shop"} className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-white underline underline-offset-4">
                  اكتشف التفاصيل <span aria-hidden="true">←</span>
                </Link>
              </div>
            </div>
            <div className="absolute -bottom-3 -left-2 -z-10 h-2/3 w-2/3 rounded-2xl border border-[#d9cbbd] sm:-bottom-4 sm:-left-4" aria-hidden="true" />
          </div>
        </section>

        <section id="categories" className="border-y border-[#e8e1d8] bg-white/65">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div><p className="text-xs font-semibold tracking-wide text-[#75695d]">تسوق حسب احتياجك</p><h2 className="mt-2 text-xl font-bold sm:text-2xl">التصنيفات</h2></div>
              <Link href="/shop" className="text-sm font-semibold text-[#75695d] hover:text-[#292724]">كل المنتجات ←</Link>
            </div>
            {data.categories.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {data.categories.map((category) => (
                  <Link key={category.id} href={`/shop/category/${category.slug}`} className="group min-w-0">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[#e8e1d8] bg-[#eee8df]">
                      {category.imageUrl ? (
                        <Image src={category.imageUrl} alt={category.name} fill sizes="(max-width: 767px) 48vw, (max-width: 1023px) 31vw, 20vw" unoptimized className="object-cover transition duration-500 group-hover:scale-[1.04]" />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(135deg,#eee8df,#e5ddd2)]">
                          <span className="text-4xl font-bold text-[#b6a38f]" aria-hidden="true">نَ</span>
                        </div>
                      )}
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#292724]/70 to-transparent px-3 pb-3 pt-9 text-white">
                        <span className="block text-sm font-semibold">{category.name}</span>
                        <span className="mt-1 block text-[11px] text-white/80">{category.productCount.toLocaleString("ar-EG")} منتج</span>
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#cbbcac] px-5 py-9 text-center">
                <p className="text-sm font-semibold">التصنيفات ستظهر هنا</p>
                <p className="mt-2 text-sm leading-7 text-[#75695d]">أضف تصنيفات مفعّلة واربط بها المنتجات المنشورة من لوحة الإدارة.</p>
              </div>
            )}
          </div>
        </section>

        <section id="new-arrivals" className="mx-auto w-full max-w-[1440px] px-4 py-11 sm:px-6 sm:py-14 lg:px-8">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div><p className="text-xs font-semibold tracking-wide text-[#75695d]">أحدث ما وصل</p><h2 className="mt-2 text-xl font-bold sm:text-2xl">وصل حديثًا</h2></div>
            <Link href="/shop?sort=newest" className="text-sm font-semibold text-[#75695d] hover:text-[#292724]">عرض الكل ←</Link>
          </div>
          <StorefrontProductGrid products={data.latestProducts} currencyCode={data.currencyCode} emptyMessage="ستظهر المنتجات هنا بعد تفعيل نشرها من لوحة الإدارة وإضافة صورها ومتغيراتها." />
        </section>

        {data.bestSellingProducts.length > 0 ? (
          <section className="bg-[#e8e1d8]/65">
            <div className="mx-auto w-full max-w-[1440px] px-4 py-11 sm:px-6 sm:py-14 lg:px-8">
              <div className="mb-6 flex items-end justify-between gap-4">
                <div><p className="text-xs font-semibold tracking-wide text-[#75695d]">الأكثر طلبًا</p><h2 className="mt-2 text-xl font-bold sm:text-2xl">الأكثر مبيعًا في الفروع</h2><p className="mt-2 text-xs text-[#75695d]">حسب مبيعات نقاط البيع خلال آخر 90 يومًا.</p></div>
                <Link href="/shop?sort=best-selling" className="text-sm font-semibold text-[#75695d] hover:text-[#292724]">عرض الكل ←</Link>
              </div>
              <StorefrontProductGrid products={data.bestSellingProducts} currencyCode={data.currencyCode} />
            </div>
          </section>
        ) : null}

        <section className="mx-auto w-full max-w-[1440px] px-4 py-11 sm:px-6 sm:py-14 lg:px-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#e8e1d8] bg-white p-5">
              <span className="text-lg font-bold text-[#b6a38f]">01</span><h2 className="mt-3 text-base font-bold">اختيارات واضحة</h2><p className="mt-2 text-sm leading-7 text-[#75695d]">تفاصيل المنتج ومتغيراته وسعر كل اختيار في مكان واحد.</p>
            </div>
            <div className="rounded-xl border border-[#e8e1d8] bg-white p-5">
              <span className="text-lg font-bold text-[#b6a38f]">02</span><h2 className="mt-3 text-base font-bold">تصفح أسهل</h2><p className="mt-2 text-sm leading-7 text-[#75695d]">ابحث وصفِّ المنتجات حسب المقاس واللون والسعر والتوفر.</p>
            </div>
            <div className="rounded-xl border border-[#e8e1d8] bg-white p-5">
              <span className="text-lg font-bold text-[#b6a38f]">03</span><h2 className="mt-3 text-base font-bold">مخزون مترابط</h2><p className="mt-2 text-sm leading-7 text-[#75695d]">حالة التوفر تُقرأ من أرصدة المخازن النشطة في النظام.</p>
            </div>
          </div>
        </section>
      </main>
    </StorefrontLayout>
  );
}

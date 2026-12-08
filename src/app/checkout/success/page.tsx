import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/components/storefront/storefront-layout";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { getStorefrontCategories } from "@/modules/storefront/storefront";
import { getStorefrontOrderConfirmation } from "@/modules/storefront/checkout";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تم استلام طلبك", robots: { index: false, follow: false } };

type PageProps = { searchParams: Promise<{ token?: string }> };

export default async function StorefrontCheckoutSuccessPage({ searchParams }: PageProps) {
  const { token } = await searchParams;
  if (!token || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) notFound();
  const [categories, order] = await Promise.all([
    getStorefrontCategories(),
    getStorefrontOrderConfirmation(token),
  ]);
  if (!order) notFound();

  return (
    <StorefrontLayout categories={categories}>
      <main className="mx-auto w-full max-w-[920px] px-4 py-10 sm:px-6 sm:py-14">
        <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-8">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-[#eaf1eb] text-[#2f6b4f]" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
          </div>
          <p className="mt-5 text-center text-sm font-semibold text-[#75695d]">تم استلام طلبك بنجاح</p>
          <h1 className="mt-2 text-center text-2xl font-bold text-[#292724]">شكرًا لثقتك في نَسَق</h1>
          <p className="mt-3 text-center text-sm leading-7 text-[#75695d]">احتفظ برقم الطلب لمتابعة حالته. سيظهر الطلب في حسابك بعد تسجيل الدخول إذا كنت قد أتممت الشراء بحسابك.</p>

          <div className="mt-7 grid gap-3 rounded-xl bg-[#f6f3ee] p-4 sm:grid-cols-3">
            <div><p className="text-xs text-[#75695d]">رقم الطلب</p><p className="mt-1 font-bold" dir="ltr">{order.number}</p></div>
            <div><p className="text-xs text-[#75695d]">تاريخ الطلب</p><p className="mt-1 font-semibold">{new Date(order.createdAt).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}</p></div>
            <div><p className="text-xs text-[#75695d]">الإجمالي</p><p className="mt-1 font-bold">{formatStorefrontCurrency(order.total, order.currencyCode)}</p></div>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <section>
              <h2 className="font-bold">عنوان التوصيل</h2>
              <p className="mt-2 text-sm leading-7 text-[#75695d]">{order.customerName} — {order.phone}<br />{order.address.governorate}، {order.address.city}{order.address.district ? `، ${order.address.district}` : ""}<br />{order.address.streetAddress}{order.address.buildingNumber ? `، عقار ${order.address.buildingNumber}` : ""}{order.address.floor ? `، الدور ${order.address.floor}` : ""}{order.address.apartment ? `، شقة ${order.address.apartment}` : ""}{order.address.landmark ? `، ${order.address.landmark}` : ""}</p>
            </section>
            <section>
              <h2 className="font-bold">الشحن والدفع</h2>
              <p className="mt-2 text-sm leading-7 text-[#75695d]">{order.shipping.name}: {formatStorefrontCurrency(order.shipping.fee, order.currencyCode)}<br />{order.payment.name}<br />حالة الدفع: لم يتم التحصيل بعد</p>
            </section>
          </div>

          <section className="mt-7 border-t border-[#e8e1d8] pt-5">
            <h2 className="font-bold">ملخص المنتجات</h2>
            <div className="mt-3 divide-y divide-[#eee8e0]">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0"><p className="font-semibold">{item.productName}</p><p className="mt-1 text-xs text-[#75695d]">{Array.isArray(item.attributes) ? item.attributes.map((attribute) => typeof attribute === "object" && attribute && "value" in attribute ? String(attribute.value) : "").filter(Boolean).join(" / ") : ""} · الكمية {item.quantity}</p></div>
                  <strong className="shrink-0">{formatStorefrontCurrency(item.total, order.currencyCode)}</strong>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2 border-t border-[#e8e1d8] pt-4 text-sm">
              <div className="flex justify-between"><span className="text-[#75695d]">مجموع المنتجات</span><strong>{formatStorefrontCurrency(order.subtotal, order.currencyCode)}</strong></div>
              <div className="flex justify-between"><span className="text-[#75695d]">الخصومات</span><strong>{formatStorefrontCurrency(order.discountTotal, order.currencyCode)}</strong></div>
              <div className="flex justify-between"><span className="text-[#75695d]">الشحن</span><strong>{formatStorefrontCurrency(order.shipping.fee, order.currencyCode)}</strong></div>
              <div className="flex justify-between border-t border-[#e8e1d8] pt-3 text-base"><strong>الإجمالي النهائي</strong><strong>{formatStorefrontCurrency(order.total, order.currencyCode)}</strong></div>
            </div>
          </section>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/shop" className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white">مواصلة التسوق</Link>
            {order.isAccountOrder ? (
              <Link href="/account/orders" className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#e8e1d8] px-6 text-sm font-semibold text-[#75695d]">متابعة طلباتي</Link>
            ) : (
              <Link href="/track-order" className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#e8e1d8] px-6 text-sm font-semibold text-[#75695d]">تتبع حالة الطلب</Link>
            )}
          </div>
        </section>
      </main>
    </StorefrontLayout>
  );
}

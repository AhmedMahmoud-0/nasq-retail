import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { OrderPaymentLabel, OrderStatusLabel } from "@/components/orders/storefront-order-presentation";
import { listCustomerStorefrontOrders } from "@/modules/storefront/order-management";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "طلباتي | نَسَق", robots: { index: false, follow: false } };

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CustomerOrdersPage({ searchParams }: PageProps) {
  const session = await requirePagePermission("orders.view.own");
  const values = await searchParams;
  const requestedPage = typeof values.page === "string" ? Number(values.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1;
  const pageSize = 20;
  const result = await listCustomerStorefrontOrders(session.user.id, page, pageSize);
  const pageHref = (nextPage: number) => `/account/orders?page=${nextPage}` as Route;
  return (
    <div className="space-y-5" dir="rtl">
      <header><p className="text-xs font-semibold text-[#75695d]">حساب العميل</p><h1 className="mt-2 text-2xl font-bold">طلباتي</h1><p className="mt-2 text-sm leading-7 text-[#75695d]">الطلبات المسجلة على حسابك وتحديثات حالتها.</p></header>
      {result.orders.length ? (
        <div className="space-y-3">
          {result.orders.map((order) => (
            <article key={order.id} className="rounded-2xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs text-[#75695d]">رقم الطلب</p><Link href={`/account/orders/${order.id}` as Route} className="mt-1 inline-block font-bold underline decoration-[#d6c9bb] underline-offset-4">{order.number}</Link><p className="mt-1 text-xs text-[#8a7969]">{new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })}</p></div>
                <OrderStatusLabel status={order.status} />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#eee8e0] pt-3">
                <div><p className="text-xs text-[#75695d]">الإجمالي</p><p className="mt-1 font-bold">{formatStorefrontCurrency(order.total, order.currencyCode)}</p></div>
                <div><p className="text-xs text-[#75695d]">حالة الدفع</p><div className="mt-1"><OrderPaymentLabel status={order.paymentStatus} /></div></div>
                <Link href={`/account/orders/${order.id}` as Route} className="inline-flex min-h-10 items-center rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold text-[#75695d]">تفاصيل الطلب</Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="rounded-2xl border border-[#e8e1d8] bg-white p-8 text-center">
          <h2 className="font-bold">لا توجد طلبات حتى الآن</h2><p className="mt-2 text-sm leading-7 text-[#75695d]">عندما تؤكد طلبًا من المتجر سيظهر هنا ويمكنك متابعة حالته.</p><Link href="/shop" className="mt-5 inline-flex min-h-11 items-center rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white">تصفح المتجر</Link>
        </section>
      )}
      {result.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e8e1d8] bg-white px-4 py-3">
          <p className="text-xs text-[#75695d]">الصفحة {result.page.toLocaleString("ar-EG")} من {result.totalPages.toLocaleString("ar-EG")}</p>
          <div className="flex gap-2">
            {result.page > 1 ? <Link href={pageHref(result.page - 1)} className="inline-flex min-h-10 items-center rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold">السابق</Link> : null}
            {result.page < result.totalPages ? <Link href={pageHref(result.page + 1)} className="inline-flex min-h-10 items-center rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold">التالي</Link> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

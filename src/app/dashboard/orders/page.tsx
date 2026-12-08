import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { OrderStatusLabel, OrderPaymentLabel } from "@/components/orders/storefront-order-presentation";
import { listAdminStorefrontOrders } from "@/modules/storefront/order-management";
import { STOREFRONT_ORDER_STATUS_LABELS, STOREFRONT_ORDER_STATUSES, STOREFRONT_PAYMENT_STATUS_LABELS, parseStorefrontOrderListQuery } from "@/modules/storefront/order-management-validation";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "الطلبات الإلكترونية | نَسَق", robots: { index: false, follow: false } };

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function toSearchParams(values: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "string" && value) params.set(key, value);
    else if (Array.isArray(value) && value[0]) params.set(key, value[0]);
  }
  return params;
}

export default async function StorefrontOrdersAdminPage({ searchParams }: PageProps) {
  await requirePagePermission("orders.view");
  const query = parseStorefrontOrderListQuery(toSearchParams(await searchParams));
  const result = await listAdminStorefrontOrders(query);
  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.status) params.set("status", query.status);
    if (query.paymentStatus) params.set("paymentStatus", query.paymentStatus);
    if (query.from) params.set("from", query.from.toISOString().slice(0, 10));
    if (query.to) params.set("to", query.to.toISOString().slice(0, 10));
    params.set("page", String(page));
    return `/dashboard/orders?${params.toString()}` as Route;
  };

  return (
    <div className="space-y-6" dir="rtl">
      <DashboardPageHeader eyebrow="المبيعات / المتجر الإلكتروني" title="الطلبات الإلكترونية" description="متابعة الطلبات التي وصلت من المتجر، ومراجعة بيانات التوصيل والأصناف وتحديث مراحل التنفيذ مع سجل زمني موثق." />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STOREFRONT_ORDER_STATUSES.slice(0, 4).map((status) => (
          <div key={status} className="rounded-xl border border-[#e8e1d8] bg-white p-4">
            <p className="text-xs text-[#75695d]">{STOREFRONT_ORDER_STATUS_LABELS[status]}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#292724]">{(result.statusCounts[status] ?? 0).toLocaleString("ar-EG")}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
        <form method="get" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_repeat(4,minmax(130px,1fr))_auto]">
          <label className="text-xs font-semibold text-[#75695d]">بحث برقم الطلب أو العميل أو الهاتف
            <input name="q" defaultValue={query.q} maxLength={100} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]" placeholder="WEB-00000001 أو اسم العميل" />
          </label>
          <label className="text-xs font-semibold text-[#75695d]">حالة الطلب
            <select name="status" defaultValue={query.status ?? ""} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]">
              <option value="">كل الحالات</option>
              {STOREFRONT_ORDER_STATUSES.map((status) => <option key={status} value={status}>{STOREFRONT_ORDER_STATUS_LABELS[status]}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#75695d]">حالة الدفع
            <select name="paymentStatus" defaultValue={query.paymentStatus ?? ""} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]">
              <option value="">كل حالات الدفع</option>
              {Object.entries(STOREFRONT_PAYMENT_STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#75695d]">من تاريخ
            <input type="date" name="from" defaultValue={query.from?.toISOString().slice(0, 10) ?? ""} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]" />
          </label>
          <label className="text-xs font-semibold text-[#75695d]">إلى تاريخ
            <input type="date" name="to" defaultValue={query.to?.toISOString().slice(0, 10) ?? ""} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]" />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white">تطبيق</button>
            <Link href="/dashboard/orders" className="inline-flex h-11 items-center justify-center rounded-[10px] border border-[#e8e1d8] px-3 text-sm font-semibold text-[#75695d]">مسح</Link>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#e8e1d8] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e1d8] px-4 py-4 sm:px-5">
          <div><h2 className="font-bold">قائمة الطلبات</h2><p className="mt-1 text-xs text-[#75695d]">{result.total.toLocaleString("ar-EG")} طلب مطابق للفلاتر</p></div>
          <span className="rounded-full bg-[#f6f3ee] px-3 py-1 text-xs text-[#75695d]">الصفحة {result.page.toLocaleString("ar-EG")} من {result.totalPages.toLocaleString("ar-EG")}</span>
        </div>
        {result.orders.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-right text-sm">
              <thead className="bg-[#f6f3ee] text-xs text-[#75695d]"><tr>
                <th className="px-5 py-3">الطلب</th><th className="px-5 py-3">العميل</th><th className="px-5 py-3">العنوان</th><th className="px-5 py-3">الأصناف</th><th className="px-5 py-3">الإجمالي</th><th className="px-5 py-3">الدفع</th><th className="px-5 py-3">الحالة</th><th className="px-5 py-3">تاريخ الطلب</th>
              </tr></thead>
              <tbody className="divide-y divide-[#eee8e0]">
                {result.orders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#fcfbf9]">
                    <td className="px-5 py-4"><Link href={`/dashboard/orders/${order.id}` as Route} className="font-bold text-[#292724] underline decoration-[#d6c9bb] underline-offset-4">{order.number}</Link></td>
                    <td className="px-5 py-4"><p className="font-semibold">{order.customerName}</p><p dir="ltr" className="mt-1 text-left text-xs text-[#75695d]">{order.phone}</p></td>
                    <td className="px-5 py-4 text-xs text-[#75695d]">{order.governorate}، {order.city}</td>
                    <td className="px-5 py-4">{order.lineCount.toLocaleString("ar-EG")}</td>
                    <td className="whitespace-nowrap px-5 py-4 font-bold">{formatStorefrontCurrency(order.total, order.currencyCode)}</td>
                    <td className="px-5 py-4"><OrderPaymentLabel status={order.paymentStatus} /></td>
                    <td className="px-5 py-4"><OrderStatusLabel status={order.status} /></td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-[#75695d]">{new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="p-8 text-center"><p className="font-semibold">لا توجد طلبات مطابقة</p><p className="mt-2 text-sm text-[#75695d]">غيّر البحث أو الفلاتر لعرض نتائج أخرى.</p></div>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8e1d8] px-4 py-4 sm:px-5">
          <p className="text-xs text-[#75695d]">عرض {result.orders.length.toLocaleString("ar-EG")} من {result.total.toLocaleString("ar-EG")}</p>
          <div className="flex gap-2">
            {result.page > 1 ? <Link href={pageHref(result.page - 1)} className="inline-flex h-10 items-center rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold">السابق</Link> : null}
            {result.page < result.totalPages ? <Link href={pageHref(result.page + 1)} className="inline-flex h-10 items-center rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold">التالي</Link> : null}
          </div>
        </div>
      </section>
    </div>
  );
}

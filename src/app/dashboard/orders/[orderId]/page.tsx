import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { StorefrontOrderAdminActions } from "@/components/orders/storefront-order-admin-actions";
import { OrderPaymentLabel, OrderStatusLabel, StorefrontOrderItems, StorefrontOrderTimeline } from "@/components/orders/storefront-order-presentation";
import { getAdminStorefrontOrder } from "@/modules/storefront/order-management";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { requirePagePermission } from "@/server/auth/session";
import { userHasPermission } from "@/modules/users/authorization";

export const metadata: Metadata = { title: "تفاصيل الطلب | نَسَق", robots: { index: false, follow: false } };

type PageProps = { params: Promise<{ orderId: string }> };

export default async function StorefrontOrderAdminDetailPage({ params }: PageProps) {
  const session = await requirePagePermission("orders.view");
  const canManage = await userHasPermission(session.user.id, "orders.manage");
  const { orderId } = await params;
  const order = await getAdminStorefrontOrder(orderId);
  if (!order) notFound();

  return (
    <div className="space-y-6" dir="rtl">
      <DashboardPageHeader eyebrow="الطلبات الإلكترونية / التفاصيل" title={`طلب ${order.number}`} description="مراجعة بيانات العميل والعنوان والأصناف وسجل الحالة، مع تطبيق الانتقال التالي المسموح به." actions={<Link href="/dashboard/orders" className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-[#e8e1d8] bg-white px-4 text-sm font-semibold text-[#75695d]">العودة للطلبات</Link>} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs text-[#75695d]">حالة الطلب</p><div className="mt-2"><OrderStatusLabel status={order.status} /></div></div><div className="text-left"><p className="text-xs text-[#75695d]">تاريخ الاستلام</p><p className="mt-1 text-sm font-semibold">{new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })}</p></div></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">الإجمالي</p><p className="mt-1 font-bold">{formatStorefrontCurrency(order.total, order.currencyCode)}</p></div><div className="rounded-xl bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">طريقة الدفع</p><p className="mt-1 text-sm font-semibold">{order.payment.name}</p></div><div className="rounded-xl bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">حالة التحصيل</p><p className="mt-1"><OrderPaymentLabel status={order.paymentStatus} /></p></div></div>
          </section>
          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold">الأصناف</h2>
            <div className="mt-3"><StorefrontOrderItems items={order.items} currencyCode={order.currencyCode} /></div>
            <div className="mt-4 space-y-2 border-t border-[#e8e1d8] pt-4 text-sm"><div className="flex justify-between"><span className="text-[#75695d]">مجموع المنتجات</span><strong>{formatStorefrontCurrency(order.subtotal, order.currencyCode)}</strong></div><div className="flex justify-between"><span className="text-[#75695d]">الخصومات</span><strong>{formatStorefrontCurrency(order.discountTotal, order.currencyCode)}</strong></div><div className="flex justify-between"><span className="text-[#75695d]">الشحن · {order.shipping.name}</span><strong>{formatStorefrontCurrency(order.shipping.fee, order.currencyCode)}</strong></div><div className="flex justify-between border-t border-[#e8e1d8] pt-3 text-base"><strong>الإجمالي النهائي</strong><strong>{formatStorefrontCurrency(order.total, order.currencyCode)}</strong></div></div>
          </section>
          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold">سجل متابعة الطلب</h2>
            <div className="mt-5"><StorefrontOrderTimeline events={order.timeline} /></div>
          </section>
        </div>
        <aside className="space-y-5">
          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5">
            <h2 className="font-bold">بيانات العميل</h2>
            <p className="mt-3 font-semibold">{order.customer.name}</p>
            <p dir="ltr" className="mt-1 text-left text-sm text-[#75695d]">{order.customer.phone}</p>
            {order.customer.email ? <p dir="ltr" className="mt-1 break-all text-left text-sm text-[#75695d]">{order.customer.email}</p> : null}
            <p className="mt-3 text-xs text-[#8a7969]">{order.userId ? "عميل مسجل" : "طلب زائر"}</p>
          </section>
          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5">
            <h2 className="font-bold">عنوان التوصيل</h2>
            <p className="mt-3 text-sm leading-7 text-[#75695d]">{order.address.governorate}، {order.address.city}{order.address.district ? `، ${order.address.district}` : ""}<br />{order.address.streetAddress}{order.address.buildingNumber ? `، عقار ${order.address.buildingNumber}` : ""}{order.address.floor ? `، الدور ${order.address.floor}` : ""}{order.address.apartment ? `، شقة ${order.address.apartment}` : ""}{order.address.landmark ? `، ${order.address.landmark}` : ""}</p>
            {order.address.deliveryNotes ? <p className="mt-2 rounded-lg bg-[#f6f3ee] p-3 text-xs leading-6 text-[#75695d]">ملاحظات التوصيل: {order.address.deliveryNotes}</p> : null}
          </section>
          {canManage ? (
            <StorefrontOrderAdminActions key={order.status} orderId={order.id} currentStatus={order.status} allowedNextStatuses={order.allowedNextStatuses} />
          ) : (
            <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 text-sm leading-7 text-[#75695d]">
              لديك صلاحية عرض الطلب، لكن لا تملك صلاحية تغيير حالته.
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

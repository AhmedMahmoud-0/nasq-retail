import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderPaymentLabel, OrderStatusLabel, StorefrontOrderItems, StorefrontOrderTimeline } from "@/components/orders/storefront-order-presentation";
import { getCustomerStorefrontOrder } from "@/modules/storefront/order-management";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = { title: "تفاصيل الطلب | نَسَق", robots: { index: false, follow: false } };
type PageProps = { params: Promise<{ orderId: string }> };

export default async function CustomerOrderDetailPage({ params }: PageProps) {
  const session = await requirePagePermission("orders.view.own");
  const { orderId } = await params;
  const order = await getCustomerStorefrontOrder(session.user.id, orderId);
  if (!order) notFound();
  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold text-[#75695d]">طلباتي</p><h1 className="mt-2 text-2xl font-bold">طلب {order.number}</h1></div><Link href="/account/orders" className="inline-flex min-h-10 items-center rounded-[10px] border border-[#e8e1d8] bg-white px-4 text-sm font-semibold text-[#75695d]">كل الطلبات</Link></div>
      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><OrderStatusLabel status={order.status} /><p className="text-xs text-[#75695d]">{new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })}</p></div><p className="mt-3 text-sm text-[#75695d]">حالة الدفع: <OrderPaymentLabel status={order.paymentStatus} /></p></section>
      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5"><h2 className="font-bold">الأصناف</h2><div className="mt-3"><StorefrontOrderItems items={order.items} currencyCode={order.currencyCode} /></div><div className="mt-4 space-y-2 border-t border-[#e8e1d8] pt-4 text-sm"><div className="flex justify-between"><span className="text-[#75695d]">مجموع المنتجات</span><strong>{formatStorefrontCurrency(order.subtotal, order.currencyCode)}</strong></div><div className="flex justify-between"><span className="text-[#75695d]">الخصومات</span><strong>{formatStorefrontCurrency(order.discountTotal, order.currencyCode)}</strong></div><div className="flex justify-between"><span className="text-[#75695d]">الشحن</span><strong>{formatStorefrontCurrency(order.shipping.fee, order.currencyCode)}</strong></div><div className="flex justify-between border-t border-[#e8e1d8] pt-3 text-base"><strong>الإجمالي</strong><strong>{formatStorefrontCurrency(order.total, order.currencyCode)}</strong></div></div></section>
      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5"><h2 className="font-bold">عنوان التوصيل</h2><p className="mt-3 text-sm leading-7 text-[#75695d]">{order.address.governorate}، {order.address.city}{order.address.district ? `، ${order.address.district}` : ""}<br />{order.address.streetAddress}{order.address.buildingNumber ? `، عقار ${order.address.buildingNumber}` : ""}{order.address.floor ? `، الدور ${order.address.floor}` : ""}{order.address.apartment ? `، شقة ${order.address.apartment}` : ""}{order.address.landmark ? `، ${order.address.landmark}` : ""}</p></section>
      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5"><h2 className="font-bold">سجل متابعة الطلب</h2><div className="mt-5"><StorefrontOrderTimeline events={order.timeline} /></div></section>
    </div>
  );
}

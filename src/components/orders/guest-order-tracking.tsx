"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { OrderPaymentLabel, OrderStatusLabel, StorefrontOrderItems, StorefrontOrderTimeline } from "@/components/orders/storefront-order-presentation";
import type { StorefrontOrderStatus } from "@/modules/storefront/order-management-validation";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";

type TrackingOrder = {
  number: string;
  status: StorefrontOrderStatus;
  paymentStatus: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  customerName: string;
  phoneLastFour: string;
  address: { governorate: string; city: string; district: string | null; streetAddress: string; buildingNumber: string | null; floor: string | null; apartment: string | null; landmark: string | null; deliveryNotes: string | null };
  shipping: { name: string; fee: string };
  payment: { code: string; name: string; status: "PENDING" | "PAID" | "FAILED" | "REFUNDED" };
  currencyCode: string;
  subtotal: string;
  discountTotal: string;
  total: string;
  createdAt: string;
  items: Array<{ id: string; productName: string; sku: string; attributes: unknown; quantity: number; unitPrice: string; discountAmount: string; total: string }>;
  timeline: Array<{ id: string; fromStatus: StorefrontOrderStatus | null; status: StorefrontOrderStatus; publicNote: string | null; actorName: string; createdAt: string }>;
};

const fieldClass = "mt-2 h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#75695d]";

export function GuestOrderTracking() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackingOrder | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setOrder(null);
    try {
      const response = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, phone }),
      });
      const payload = await response.json() as { data?: { order?: TrackingOrder }; error?: { message?: string } };
      if (!response.ok || !payload.data?.order) throw new Error(payload.error?.message || "تعذر العثور على الطلب. راجع البيانات وحاول مرة أخرى.");
      setOrder(payload.data.order);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "حدث خطأ أثناء محاولة تتبع الطلب.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-7">
        <h1 className="text-2xl font-bold text-[#292724] sm:text-3xl">تتبع طلبك</h1>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-[#75695d]">أدخل رقم الطلب ورقم الهاتف المرتبط به لعرض حالة الطلب وتحديثاته. إذا كان الطلب مرتبطًا بحسابك، يمكنك متابعته من صفحة طلباتي بعد تسجيل الدخول.</p>
        <form onSubmit={(event) => void submit(event)} className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">رقم الطلب
            <input required value={orderNumber} onChange={(event) => setOrderNumber(event.target.value.toUpperCase())} placeholder="WEB-00000001" className={fieldClass} dir="ltr" autoComplete="off" />
          </label>
          <label className="text-sm font-semibold">رقم الهاتف المستخدم في الطلب
            <input required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01xxxxxxxxx" className={fieldClass} dir="ltr" autoComplete="tel" inputMode="tel" />
          </label>
          {error ? <p role="alert" className="rounded-xl bg-[#fbf2f0] px-4 py-3 text-sm leading-6 text-[#9a4b46] sm:col-span-2">{error}</p> : null}
          <div className="sm:col-span-2"><button type="submit" disabled={submitting} className="inline-flex min-h-11 w-full items-center justify-center rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white transition hover:bg-[#403b35] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">{submitting ? "جارٍ التحقق..." : "عرض حالة الطلب"}</button></div>
        </form>
      </section>

      {order ? (
        <section className="space-y-5 rounded-2xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-[#75695d]">نتيجة التتبع</p><h2 className="mt-1 text-xl font-bold">طلب {order.number}</h2><p className="mt-1 text-xs text-[#8a7969]">{new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })}</p></div><OrderStatusLabel status={order.status} /></div>
          <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">الإجمالي</p><p className="mt-1 font-bold">{formatStorefrontCurrency(order.total, order.currencyCode)}</p></div><div className="rounded-xl bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">الدفع</p><p className="mt-1 text-sm font-semibold">{order.payment.name}</p><div className="mt-1"><OrderPaymentLabel status={order.paymentStatus} /></div></div><div className="rounded-xl bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">رقم الهاتف</p><p className="mt-1 font-semibold" dir="ltr">•••• {order.phoneLastFour}</p></div></div>
          <section><h3 className="font-bold">سجل الحالة</h3><div className="mt-4"><StorefrontOrderTimeline events={order.timeline} /></div></section>
          <section><h3 className="font-bold">عنوان التوصيل</h3><p className="mt-2 text-sm leading-7 text-[#75695d]">{order.address.governorate}، {order.address.city}{order.address.district ? `، ${order.address.district}` : ""}<br />{order.address.streetAddress}{order.address.buildingNumber ? `، عقار ${order.address.buildingNumber}` : ""}{order.address.floor ? `، الدور ${order.address.floor}` : ""}{order.address.apartment ? `، شقة ${order.address.apartment}` : ""}{order.address.landmark ? `، ${order.address.landmark}` : ""}</p></section>
          <section><h3 className="font-bold">المنتجات</h3><div className="mt-3"><StorefrontOrderItems items={order.items} currencyCode={order.currencyCode} /></div><div className="mt-3 flex justify-between border-t border-[#e8e1d8] pt-3 text-sm"><strong>الإجمالي شامل الشحن</strong><strong>{formatStorefrontCurrency(order.total, order.currencyCode)}</strong></div></section>
          <div className="flex flex-wrap gap-3"><Link href="/shop" className="inline-flex min-h-10 items-center rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white">مواصلة التسوق</Link><Link href="/login" className="inline-flex min-h-10 items-center rounded-[10px] border border-[#e8e1d8] px-5 text-sm font-semibold text-[#75695d]">تسجيل الدخول</Link></div>
        </section>
      ) : null}
    </div>
  );
}

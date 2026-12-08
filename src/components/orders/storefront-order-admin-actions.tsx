"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { STOREFRONT_ORDER_STATUS_LABELS, type StorefrontOrderStatus } from "@/modules/storefront/order-management-validation";

export function StorefrontOrderAdminActions({
  orderId,
  currentStatus,
  allowedNextStatuses,
}: {
  orderId: string;
  currentStatus: StorefrontOrderStatus;
  allowedNextStatuses: StorefrontOrderStatus[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<StorefrontOrderStatus | "">(allowedNextStatuses[0] ?? "");
  const [publicNote, setPublicNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit() {
    if (!status || submitting) return;
    if (status === "CANCELLED" && !window.confirm("تأكيد إلغاء الطلب وتحرير الكميات المحجوزة؟ لا يمكن التراجع عن الإلغاء.")) return;
    if (status === "DELIVERED" && !window.confirm("تأكيد تسليم الطلب؟ سيتم صرف الكميات من المخزون وتسجيل حركة صرف مرة واحدة.")) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, publicNote }),
      });
      const payload = await response.json() as { data?: { order?: unknown }; error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message || "تعذر تحديث حالة الطلب.");
      setNotice("تم تحديث حالة الطلب وحفظها في سجل المتابعة.");
      setPublicNote("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "حدث خطأ غير متوقع أثناء تحديث الطلب.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-6">
      <h2 className="text-lg font-bold">تحديث حالة الطلب</h2>
      {allowedNextStatuses.length ? (
        <>
          <label className="mt-4 block text-sm font-semibold">الحالة التالية
            <select value={status} onChange={(event) => setStatus(event.target.value as StorefrontOrderStatus)} className="mt-2 h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#75695d]">
              {allowedNextStatuses.map((value) => <option key={value} value={value}>{STOREFRONT_ORDER_STATUS_LABELS[value]}</option>)}
            </select>
          </label>
          <label className="mt-3 block text-sm font-semibold">رسالة تظهر للعميل في سجل المتابعة (اختياري)
            <textarea value={publicNote} onChange={(event) => setPublicNote(event.target.value)} maxLength={500} rows={3} className="mt-2 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-2.5 text-sm leading-6 outline-none focus:border-[#75695d]" placeholder="اكتب توضيحًا مختصرًا للعميل..." />
          </label>
          {error ? <p role="alert" className="mt-3 rounded-lg bg-[#fbf2f0] px-3 py-2 text-sm leading-6 text-[#9a4b46]">{error}</p> : null}
          {notice ? <p role="status" className="mt-3 rounded-lg bg-[#eaf1eb] px-3 py-2 text-sm leading-6 text-[#2f6b4f]">{notice}</p> : null}
          <button type="button" onClick={() => void submit()} disabled={!status || submitting} className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white transition hover:bg-[#403b35] disabled:cursor-not-allowed disabled:opacity-50">
            {submitting ? "جارٍ حفظ التحديث..." : "حفظ الحالة الجديدة"}
          </button>
        </>
      ) : (
        <p className="mt-3 rounded-xl bg-[#f6f3ee] p-4 text-sm leading-7 text-[#75695d]">
          لا توجد انتقالات أخرى متاحة لهذا الطلب. الحالة الحالية: {STOREFRONT_ORDER_STATUS_LABELS[currentStatus]}.
        </p>
      )}
      <p className="mt-3 text-xs leading-6 text-[#8a7969]">التسليم يستهلك الحجوزات ويسجل حركة صرف مخزني. الإلغاء يحرر الحجوزات. لا يتم تسجيل التحصيل المالي تلقائيًا عند تغيير الحالة.</p>
    </section>
  );
}

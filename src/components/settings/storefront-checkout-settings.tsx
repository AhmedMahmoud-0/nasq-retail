"use client";

import { useState, type FormEvent } from "react";

type ShippingOption = {
  id: string;
  name: string;
  description: string | null;
  fee: string;
  coveredGovernorates: string[];
  isActive: boolean;
};

type PaymentOption = { code: string; name: string; description: string | null; isActive: boolean };

const fieldClass = "mt-2 min-h-10 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-2 text-sm text-[#292724] outline-none focus:border-[#75695d]";

function splitGovernorates(value: string) {
  return value.split(/[،,\n]/).map((item) => item.trim()).filter(Boolean);
}

export function StorefrontCheckoutSettings({
  initialShippingOptions,
  initialPaymentOptions,
}: {
  initialShippingOptions: ShippingOption[];
  initialPaymentOptions: PaymentOption[];
}) {
  const [options, setOptions] = useState(initialShippingOptions);
  const [paymentOptions, setPaymentOptions] = useState(initialPaymentOptions);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [fee, setFee] = useState("");
  const [governorates, setGovernorates] = useState("");
  const [savingNew, setSavingNew] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const [shippingResponse, paymentResponse] = await Promise.all([
      fetch("/api/admin/storefront/shipping-options", { cache: "no-store" }),
      fetch("/api/admin/storefront/payment-options", { cache: "no-store" }),
    ]);
    const [shippingPayload, paymentPayload] = await Promise.all([shippingResponse.json(), paymentResponse.json()]);
    if (!shippingResponse.ok) throw new Error(shippingPayload.error?.message ?? "تعذر تحديث خيارات الشحن.");
    if (!paymentResponse.ok) throw new Error(paymentPayload.error?.message ?? "تعذر تحديث طرق الدفع.");
    setOptions(shippingPayload.data.options);
    setPaymentOptions(paymentPayload.data.options);
  }

  async function createOption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingNew(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/storefront/shipping-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, fee, coveredGovernorates: splitGovernorates(governorates), isActive: true }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر إضافة خيار الشحن.");
      setName(""); setDescription(""); setFee(""); setGovernorates("");
      await refresh();
      setMessage("تمت إضافة خيار الشحن.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع.");
    } finally {
      setSavingNew(false);
    }
  }

  function updateLocal(id: string, patch: Partial<ShippingOption>) {
    setOptions((current) => current.map((option) => option.id === id ? { ...option, ...patch } : option));
  }

  async function saveOption(option: ShippingOption) {
    setSavingId(option.id);
    setMessage(""); setError("");
    try {
      const response = await fetch(`/api/admin/storefront/shipping-options/${option.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: option.name,
          description: option.description ?? "",
          fee: option.fee,
          coveredGovernorates: option.coveredGovernorates,
          isActive: option.isActive,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حفظ خيار الشحن.");
      await refresh();
      setMessage("تم حفظ خيار الشحن.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع.");
    } finally {
      setSavingId(null);
    }
  }

  async function deleteOption(option: ShippingOption) {
    if (!window.confirm(`حذف خيار الشحن «${option.name}»؟`)) return;
    setSavingId(option.id);
    setMessage(""); setError("");
    try {
      const response = await fetch(`/api/admin/storefront/shipping-options/${option.id}`, { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حذف خيار الشحن.");
      await refresh();
      setMessage(payload.data.deleted ? "تم حذف خيار الشحن." : "تم تعطيل خيار الشحن لأنه مرتبط بطلبات سابقة.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع.");
    } finally {
      setSavingId(null);
    }
  }

  async function toggleCashOnDelivery(isActive: boolean) {
    setMessage(""); setError("");
    try {
      const response = await fetch("/api/admin/storefront/payment-options", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: "CASH_ON_DELIVERY", isActive }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث طريقة الدفع.");
      setPaymentOptions((current) => current.map((option) => option.code === "CASH_ON_DELIVERY" ? { ...option, isActive } : option));
      setMessage(isActive ? "تم تفعيل الدفع عند الاستلام." : "تم تعطيل الدفع عند الاستلام.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع.");
    }
  }

  const cod = paymentOptions.find((option) => option.code === "CASH_ON_DELIVERY");

  return (
    <section className="space-y-5 rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-6">
      <div>
        <h2 className="text-base font-bold text-[#292724]">الشحن والدفع للمتجر الإلكتروني</h2>
        <p className="mt-1 text-sm leading-6 text-[#75695d]">تظهر للعملاء خيارات الشحن النشطة التي تغطي محافظتهم فقط. اترك المحافظات فارغة لتطبيق الخيار على جميع المحافظات.</p>
      </div>
      {message ? <p role="status" className="rounded-[10px] bg-[#2f6b4f]/10 px-4 py-3 text-sm text-[#2f6b4f]">{message}</p> : null}
      {error ? <p role="alert" className="rounded-[10px] bg-[#a33a32]/10 px-4 py-3 text-sm text-[#a33a32]">{error}</p> : null}

      <div className="rounded-xl border border-[#eee8e0] bg-[#fdfcfb] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[#292724]">طرق الدفع المتاحة</h3>
            <p className="mt-1 text-xs leading-5 text-[#75695d]">طريقة الإطلاق الحالية هي الدفع عند الاستلام. الدفع الإلكتروني غير متاح قبل ربط مزود معتمد.</p>
          </div>
          {cod ? (
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#292724]">
              <input type="checkbox" checked={cod.isActive} onChange={(event) => void toggleCashOnDelivery(event.target.checked)} className="size-4 accent-[#75695d]" />
              {cod.name}
            </label>
          ) : <p className="text-xs text-[#9a4b46]">لم يتم تهيئة طريقة الدفع عند الاستلام. راجع ترحيل قاعدة البيانات.</p>}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="font-semibold text-[#292724]">خيارات الشحن الحالية</h3>
        {options.length ? options.map((option) => (
          <div key={option.id} className="rounded-xl border border-[#e8e1d8] p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">اسم الشحن
                <input value={option.name} onChange={(event) => updateLocal(option.id, { name: event.target.value })} maxLength={100} className={fieldClass} />
              </label>
              <label className="text-sm font-semibold">التكلفة
                <input type="number" min="0" step="0.01" value={option.fee} onChange={(event) => updateLocal(option.id, { fee: event.target.value })} dir="ltr" className={`${fieldClass} text-left`} />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">الوصف
                <input value={option.description ?? ""} onChange={(event) => updateLocal(option.id, { description: event.target.value })} maxLength={240} className={fieldClass} />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">المحافظات التي يغطيها الخيار
                <textarea value={option.coveredGovernorates.join("، ")} onChange={(event) => updateLocal(option.id, { coveredGovernorates: splitGovernorates(event.target.value) })} rows={2} className={fieldClass} placeholder="اتركه فارغًا لجميع المحافظات" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#eee8e0] pt-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#75695d]"><input type="checkbox" checked={option.isActive} onChange={(event) => updateLocal(option.id, { isActive: event.target.checked })} className="size-4 accent-[#75695d]" /> نشط للمتجر</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => void deleteOption(option)} disabled={savingId === option.id} className="min-h-9 rounded-lg border border-[#ead7d3] px-3 text-xs font-semibold text-[#9a4b46] disabled:opacity-50">حذف</button>
                <button type="button" onClick={() => void saveOption(option)} disabled={savingId === option.id} className="min-h-9 rounded-lg bg-[#292724] px-4 text-xs font-semibold text-white disabled:opacity-50">{savingId === option.id ? "جارٍ الحفظ..." : "حفظ"}</button>
              </div>
            </div>
          </div>
        )) : <p className="rounded-lg bg-[#f6f3ee] px-4 py-3 text-sm leading-6 text-[#75695d]">لم تتم إضافة خيارات شحن بعد. أضف خيارًا وحدد تكلفته والمحافظات التي يغطيها حتى يستطيع العملاء إتمام الطلب.</p>}
      </div>

      <form onSubmit={(event) => void createOption(event)} className="rounded-xl border border-dashed border-[#cfc2b5] bg-[#fdfcfb] p-4">
        <h3 className="font-semibold text-[#292724]">إضافة خيار شحن</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">اسم الخيار
            <input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} placeholder="مثال: شحن عادي" />
          </label>
          <label className="text-sm font-semibold">التكلفة
            <input required type="number" min="0" step="0.01" value={fee} onChange={(event) => setFee(event.target.value)} className={`${fieldClass} text-left`} dir="ltr" placeholder="0.00" />
          </label>
          <label className="text-sm font-semibold sm:col-span-2">الوصف
            <input maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} className={fieldClass} placeholder="مدة التوصيل أو ملاحظات اختيارية" />
          </label>
          <label className="text-sm font-semibold sm:col-span-2">المحافظات
            <textarea rows={2} value={governorates} onChange={(event) => setGovernorates(event.target.value)} className={fieldClass} placeholder="القاهرة، الجيزة، القليوبية - اتركه فارغًا لجميع المحافظات" />
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <button type="submit" disabled={savingNew} className="min-h-10 rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white disabled:opacity-50">{savingNew ? "جارٍ الإضافة..." : "إضافة خيار الشحن"}</button>
        </div>
      </form>
    </section>
  );
}

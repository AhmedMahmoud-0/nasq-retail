"use client";

import { useState, type FormEvent } from "react";

interface BusinessSettingsFormProps {
  initialSettings: {
    storeName: string;
    currencyCode: string | null;
    timeZone: string | null;
    locale: string;
  };
  primaryBranch: {
    name: string;
    code: string;
    warehouse: { name: string; code: string } | null;
  } | null;
}

const fieldClass = "mt-2 min-h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-2.5 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30";

export function BusinessSettingsForm({ initialSettings, primaryBranch }: BusinessSettingsFormProps) {
  const [storeName, setStoreName] = useState(initialSettings.storeName);
  const [currencyCode, setCurrencyCode] = useState(initialSettings.currencyCode ?? "");
  const [timeZone, setTimeZone] = useState(initialSettings.timeZone ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeName, currencyCode, timeZone }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حفظ إعدادات النشاط.");
      setStoreName(payload.data.settings.storeName);
      setCurrencyCode(payload.data.settings.currencyCode ?? "");
      setTimeZone(payload.data.settings.timeZone ?? "");
      setMessage("تم حفظ الإعدادات وتسجيل التغيير في سجل التدقيق.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "حدث خطأ غير متوقع.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={save} className="rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-[#292724]">بيانات المتجر</h2>
          <p className="mt-1 text-sm leading-6 text-[#75695d]">تُستخدم هذه القيم كأساس لعرض العملة وتفسير التواريخ والأوقات في وحدات النظام.</p>
        </div>

        {message ? <p role="status" className="mb-4 rounded-[10px] bg-[#2f6b4f]/10 px-4 py-3 text-sm text-[#2f6b4f]">{message}</p> : null}
        {error ? <p role="alert" className="mb-4 rounded-[10px] bg-[#a33a32]/10 px-4 py-3 text-sm text-[#a33a32]">{error}</p> : null}

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-semibold text-[#292724] md:col-span-2">
            اسم المتجر
            <input required minLength={2} maxLength={100} value={storeName} onChange={(event) => setStoreName(event.target.value)} className={fieldClass} />
          </label>
          <label className="block text-sm font-semibold text-[#292724]">
            العملة الأساسية
            <input required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value.toUpperCase())} placeholder="EGP" dir="ltr" className={`${fieldClass} text-left`} />
            <span className="mt-1 block text-xs font-normal text-[#75695d]">رمز العملة المكون من 3 أحرف وفق ISO 4217.</span>
          </label>
          <label className="block text-sm font-semibold text-[#292724]">
            المنطقة الزمنية
            <input required minLength={1} maxLength={100} value={timeZone} onChange={(event) => setTimeZone(event.target.value)} placeholder="Africa/Cairo" dir="ltr" className={`${fieldClass} text-left`} />
            <span className="mt-1 block text-xs font-normal text-[#75695d]">استخدم اسم منطقة IANA مثل Africa/Cairo أو UTC.</span>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e8e1d8] pt-5">
          <p className="text-xs leading-6 text-[#75695d]">تغيير الإعدادات يسجل القيمة السابقة والجديدة في سجل التدقيق.</p>
          <button type="submit" disabled={saving} className="min-h-11 rounded-[10px] bg-[#292724] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#45403a] disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? "جارٍ الحفظ..." : "حفظ الإعدادات"}
          </button>
        </div>
      </form>

      <section className="rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-[#292724]">الفرع والمخزن الأساسيان</h2>
          <p className="mt-1 text-sm leading-6 text-[#75695d]">تم إنشاء سجل واحد للفرع الرئيسي ومخزنه في التهيئة الأولية. توسيع إدارة الفروع والمخازن يأتي مع وحدة المخزون.</p>
        </div>
        {primaryBranch ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[10px] bg-[#f6f3ee] p-4">
              <p className="text-xs text-[#75695d]">الفرع الأساسي</p>
              <p className="mt-2 font-semibold text-[#292724]">{primaryBranch.name}</p>
              <p dir="ltr" className="mt-1 text-left text-xs text-[#75695d]">{primaryBranch.code}</p>
            </div>
            <div className="rounded-[10px] bg-[#f6f3ee] p-4">
              <p className="text-xs text-[#75695d]">المخزن الأساسي</p>
              <p className="mt-2 font-semibold text-[#292724]">{primaryBranch.warehouse?.name ?? "لم يتم إنشاء مخزن أساسي"}</p>
              {primaryBranch.warehouse ? <p dir="ltr" className="mt-1 text-left text-xs text-[#75695d]">{primaryBranch.warehouse.code}</p> : null}
            </div>
          </div>
        ) : (
          <p className="rounded-[10px] bg-[#8a5a16]/10 px-4 py-3 text-sm text-[#8a5a16]">لم يتم العثور على الفرع والمخزن الأساسيين. أعد تشغيل تهيئة البيانات الأولية.</p>
        )}
      </section>
    </div>
  );
}

"use client";

import { useState, type FormEvent } from "react";

type Address = {
  id: string; label: string; recipientName: string; phone: string; governorate: string; city: string;
  district: string | null; streetAddress: string; buildingNumber: string | null; floor: string | null;
  apartment: string | null; landmark: string | null; deliveryNotes: string | null; isDefault: boolean;
};
type AddressForm = {
  label: string; recipientName: string; phone: string; governorate: string; city: string; district: string;
  streetAddress: string; buildingNumber: string; floor: string; apartment: string; landmark: string;
  deliveryNotes: string; isDefault: boolean;
};
const blank: AddressForm = {
  label: "المنزل", recipientName: "", phone: "", governorate: "", city: "", district: "",
  streetAddress: "", buildingNumber: "", floor: "", apartment: "", landmark: "", deliveryNotes: "", isDefault: false,
};

export function CustomerAddressManager({ initialAddresses }: { initialAddresses: Address[] }) {
  const [addresses, setAddresses] = useState(initialAddresses);
  const [form, setForm] = useState<AddressForm>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const update = (key: keyof AddressForm, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

  function beginEdit(address: Address) {
    setEditingId(address.id);
    setForm({
      label: address.label, recipientName: address.recipientName, phone: address.phone,
      governorate: address.governorate, city: address.city, district: address.district ?? "",
      streetAddress: address.streetAddress, buildingNumber: address.buildingNumber ?? "",
      floor: address.floor ?? "", apartment: address.apartment ?? "", landmark: address.landmark ?? "",
      deliveryNotes: address.deliveryNotes ?? "", isDefault: address.isDefault,
    });
    setError(null); setStatus(null);
  }

  function resetForm() { setEditingId(null); setForm(blank); setError(null); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setIsSaving(true); setError(null); setStatus(null);
    try {
      const response = await fetch(editingId ? `/api/account/addresses/${encodeURIComponent(editingId)}` : "/api/account/addresses", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "تعذر حفظ العنوان.");
      const saved = result.data.address as Address;
      setAddresses((current) => editingId ? current.map((item) => item.id === saved.id ? saved : saved.isDefault ? { ...item, isDefault: false } : item) : [saved, ...current.map((item) => saved.isDefault ? { ...item, isDefault: false } : item)]);
      setStatus(editingId ? "تم تحديث العنوان." : "تمت إضافة العنوان.");
      resetForm();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر حفظ العنوان."); }
    finally { setIsSaving(false); }
  }

  async function remove(id: string) {
    if (!window.confirm("هل تريد حذف هذا العنوان؟")) return;
    setError(null); setStatus(null);
    try {
      const response = await fetch(`/api/account/addresses/${encodeURIComponent(id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "تعذر حذف العنوان.");
      setAddresses((current) => {
        const remaining = current.filter((item) => item.id !== id);
        if (!remaining.some((item) => item.isDefault) && remaining[0]) remaining[0] = { ...remaining[0], isDefault: true };
        return remaining;
      });
      setStatus("تم حذف العنوان.");
      if (editingId === id) resetForm();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر حذف العنوان."); }
  }

  const textFields: Array<{ key: keyof AddressForm; label: string; required?: boolean; wide?: boolean; maxLength: number; inputMode?: "tel" }> = [
    { key: "label", label: "اسم العنوان", required: true, maxLength: 40 },
    { key: "recipientName", label: "اسم المستلم", required: true, maxLength: 100 },
    { key: "phone", label: "رقم الهاتف", required: true, maxLength: 24, inputMode: "tel" },
    { key: "governorate", label: "المحافظة", required: true, maxLength: 60 },
    { key: "city", label: "المدينة", required: true, maxLength: 80 },
    { key: "district", label: "المنطقة", maxLength: 80 },
    { key: "streetAddress", label: "الشارع والعنوان بالتفصيل", required: true, wide: true, maxLength: 200 },
    { key: "buildingNumber", label: "رقم المبنى", maxLength: 30 },
    { key: "floor", label: "الدور", maxLength: 30 },
    { key: "apartment", label: "الشقة", maxLength: 30 },
    { key: "landmark", label: "علامة مميزة", wide: true, maxLength: 160 },
    { key: "deliveryNotes", label: "ملاحظات التوصيل", wide: true, maxLength: 500 },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold">عناوين التوصيل</h2><p className="mt-1 text-sm text-[#75695d]">احفظ عناوينك لاستخدامها عند إتمام الطلب.</p></div>
          <span className="text-xs text-[#75695d]">{addresses.length.toLocaleString("ar-EG")} عنوان</span>
        </div>
        <div className="mt-5 grid gap-3">
          {addresses.length ? addresses.map((address) => (
            <article key={address.id} className="rounded-xl border border-[#e8e1d8] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{address.label}</h3>{address.isDefault ? <span className="rounded-full bg-[#f6f3ee] px-2.5 py-1 text-[11px] font-semibold text-[#75695d]">العنوان الافتراضي</span> : null}</div>
                  <p className="mt-2 text-sm leading-7 text-[#75695d]">
                    <span className="block">{address.recipientName} · {address.phone}</span>
                    <span className="block">{address.governorate}، {address.city}{address.district ? `، ${address.district}` : ""}</span>
                    <span className="block">{address.streetAddress}</span>
                    {address.buildingNumber || address.floor || address.apartment ? (
                      <span className="block">
                        {[
                          address.buildingNumber ? `مبنى ${address.buildingNumber}` : null,
                          address.floor ? `الدور ${address.floor}` : null,
                          address.apartment ? `شقة ${address.apartment}` : null,
                        ].filter(Boolean).join("، ")}
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2"><button type="button" onClick={() => beginEdit(address)} className="rounded-lg border border-[#e8e1d8] px-3 py-2 text-xs font-semibold">تعديل</button><button type="button" onClick={() => void remove(address.id)} className="rounded-lg border border-[#ead2cf] px-3 py-2 text-xs font-semibold text-[#a33a32]">حذف</button></div>
              </div>
            </article>
          )) : <p className="rounded-xl border border-dashed border-[#d6c9bb] p-6 text-center text-sm text-[#75695d]">لم تضف عناوين بعد.</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-7">
        <h2 className="text-lg font-bold">{editingId ? "تعديل العنوان" : "إضافة عنوان جديد"}</h2>
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          {textFields.map((field) => (
            <label key={field.key} className={`grid gap-2 text-sm font-medium ${field.wide ? "sm:col-span-2" : ""}`}>{field.label}
              <input required={field.required} maxLength={field.maxLength} inputMode={field.inputMode} type={field.inputMode === "tel" ? "tel" : "text"} value={String(form[field.key])} onChange={(event) => update(field.key, event.target.value)} className="h-11 min-w-0 rounded-[10px] border border-[#e8e1d8] px-3 outline-none focus:border-[#b6a38f]" />
            </label>
          ))}
          <label className="flex items-center gap-3 text-sm sm:col-span-2"><input type="checkbox" checked={form.isDefault} disabled={Boolean(editingId && addresses.find((address) => address.id === editingId)?.isDefault)} onChange={(event) => update("isDefault", event.target.checked)} className="size-4 accent-[#292724] disabled:opacity-60" />تعيين هذا العنوان كعنوان افتراضي{editingId && addresses.find((address) => address.id === editingId)?.isDefault ? <span className="text-xs font-normal text-[#75695d]">(لتغيير العنوان الافتراضي، عدّل عنوانًا آخر وحدده كافتراضي)</span> : null}</label>
          {error ? <p role="alert" className="text-sm text-[#a33a32] sm:col-span-2">{error}</p> : null}
          {status ? <p role="status" className="text-sm text-[#2f6b4f] sm:col-span-2">{status}</p> : null}
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={isSaving} className="h-11 rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white disabled:opacity-60">{isSaving ? "جارٍ الحفظ..." : editingId ? "حفظ التعديلات" : "إضافة العنوان"}</button>{editingId ? <button type="button" onClick={resetForm} className="h-11 rounded-[10px] border border-[#e8e1d8] px-5 text-sm font-semibold">إلغاء التعديل</button> : null}</div>
        </form>
      </section>
    </div>
  );
}

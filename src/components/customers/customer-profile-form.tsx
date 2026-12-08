"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function CustomerProfileForm({ initialName, email, initialPhone }: { initialName: string; email: string; initialPhone: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setStatus(null);
    setError(null);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "تعذر حفظ البيانات.");
      setName(result.data.account.name);
      setPhone(result.data.account.phone);
      setStatus("تم حفظ بياناتك بنجاح.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر حفظ البيانات.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-7">
      <h2 className="text-lg font-bold text-[#292724]">البيانات الشخصية</h2>
      <form onSubmit={saveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium">الاسم بالكامل
          <input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="h-11 min-w-0 rounded-[10px] border border-[#e8e1d8] px-3 outline-none focus:border-[#b6a38f]" />
        </label>
        <label className="grid gap-2 text-sm font-medium">البريد الإلكتروني
          <input value={email} readOnly dir="ltr" className="h-11 min-w-0 rounded-[10px] border border-[#e8e1d8] bg-[#f6f3ee] px-3 text-left text-[#75695d]" />
        </label>
        <label className="grid gap-2 text-sm font-medium sm:col-span-2">رقم الهاتف
          <input required type="tel" maxLength={24} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01xxxxxxxxx" dir="ltr" className="h-11 min-w-0 rounded-[10px] border border-[#e8e1d8] px-3 text-left outline-none focus:border-[#b6a38f]" />
        </label>
        {status ? <p role="status" className="text-sm text-[#2f6b4f] sm:col-span-2">{status}</p> : null}
        {error ? <p role="alert" className="text-sm text-[#a33a32] sm:col-span-2">{error}</p> : null}
        <div className="sm:col-span-2"><button disabled={isSaving} className="h-11 rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white disabled:opacity-60">{isSaving ? "جارٍ الحفظ..." : "حفظ البيانات"}</button></div>
      </form>
    </section>
  );
}

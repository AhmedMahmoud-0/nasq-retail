"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { signUp } from "@/lib/auth-client";
import { mergeGuestFavorites } from "@/lib/guest-favorites";

export function RegisterForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    if (password !== confirmPassword) { setError("كلمتا المرور غير متطابقتين."); return; }
    if (password.length < 12) { setError("كلمة المرور يجب ألا تقل عن 12 حرفًا."); return; }
    const normalizedPhone = phone.replace(/[\s()-]/g, "");
    if (!/^\+?[0-9]{7,16}$/.test(normalizedPhone)) { setError("رقم الهاتف غير صحيح."); return; }
    setPending(true);
    try {
      const result = await signUp.email({ name: name.trim(), email: email.trim().toLowerCase(), password });
      if (result.error) {
        setError(result.error.status === 422 ? "هذا البريد الإلكتروني مسجل بالفعل. جرّب تسجيل الدخول." : "تعذر إنشاء الحساب. راجع البيانات وحاول مرة أخرى.");
        return;
      }
      await mergeGuestFavorites();
      const profileResponse = await fetch("/api/account/profile", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() }),
      });
      if (!profileResponse.ok) {
        window.location.assign("/account/profile");
        return;
      }
      window.location.assign("/account");
    } catch {
      setError("تعذر إنشاء الحساب حاليًا. حاول مرة أخرى.");
    } finally { setPending(false); }
  }

  const inputClass = "h-11 w-full min-w-0 rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none transition focus:border-[#b6a38f]";
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="grid gap-2 text-sm font-medium">الاسم بالكامل<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} /></label>
      <label className="grid gap-2 text-sm font-medium">البريد الإلكتروني<input required type="email" maxLength={254} autoComplete="email" inputMode="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} className={`${inputClass} text-left`} /></label>
      <label className="grid gap-2 text-sm font-medium">رقم الهاتف<input required type="tel" maxLength={24} autoComplete="tel" dir="ltr" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01xxxxxxxxx" className={`${inputClass} text-left`} /></label>
      <div className="grid gap-2 text-sm font-medium">
        <label htmlFor="customer-register-password">كلمة المرور</label>
        <input id="customer-register-password" required type="password" minLength={12} maxLength={128} autoComplete="new-password" aria-describedby="customer-register-password-hint" value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} />
        <p id="customer-register-password-hint" className="text-xs font-normal text-[#75695d]">12 حرفًا على الأقل.</p>
      </div>
      <div className="grid gap-2 text-sm font-medium">
        <label htmlFor="customer-register-password-confirm">تأكيد كلمة المرور</label>
        <input id="customer-register-password-confirm" required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass} />
      </div>
      {error ? <p role="alert" className="rounded-lg bg-[#a33a32]/10 px-3 py-2 text-sm leading-6 text-[#a33a32]">{error}</p> : null}
      <button disabled={pending} className="h-12 w-full rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white disabled:opacity-60">{pending ? "جارٍ إنشاء الحساب..." : "إنشاء حساب العميل"}</button>
      <p className="text-center text-sm text-[#75695d]">لديك حساب بالفعل؟ <Link href="/login" className="font-semibold text-[#292724] underline underline-offset-4">تسجيل الدخول</Link></p>
    </form>
  );
}

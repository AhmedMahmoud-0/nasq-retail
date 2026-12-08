"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { resetPassword } from "@/lib/auth-client";

export function ResetPasswordForm({ token }: { token: string | null }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null);
    if (!token) { setError("رابط إعادة التعيين غير صالح أو منتهي الصلاحية."); return; }
    if (password !== confirm) { setError("كلمتا المرور غير متطابقتين."); return; }
    setPending(true);
    try {
      const result = await resetPassword({ newPassword: password, token });
      if (result.error) throw new Error("الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.");
      setSuccess(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر تغيير كلمة المرور."); }
    finally { setPending(false); }
  }
  return success ? <div className="space-y-4 text-center"><p role="status" className="text-sm text-[#2f6b4f]">تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.</p><Link href="/login" className="inline-flex h-11 items-center rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white">تسجيل الدخول</Link></div> : (
    <form onSubmit={submit} className="space-y-4">
      {!token ? <p role="alert" className="text-sm text-[#a33a32]">رابط إعادة التعيين غير صالح أو منتهي الصلاحية.</p> : null}
      <label className="grid gap-2 text-sm font-medium">كلمة المرور الجديدة<input required minLength={12} maxLength={128} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-11 rounded-[10px] border border-[#e8e1d8] px-3" /></label>
      <label className="grid gap-2 text-sm font-medium">تأكيد كلمة المرور<input required minLength={12} maxLength={128} type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className="h-11 rounded-[10px] border border-[#e8e1d8] px-3" /></label>
      {error ? <p role="alert" className="text-sm text-[#a33a32]">{error}</p> : null}
      <button disabled={!token || pending} className="h-11 w-full rounded-[10px] bg-[#292724] text-sm font-semibold text-white disabled:opacity-50">{pending ? "جارٍ التحديث..." : "تعيين كلمة المرور"}</button>
    </form>
  );
}

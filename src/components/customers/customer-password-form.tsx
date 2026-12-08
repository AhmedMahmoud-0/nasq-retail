"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { changePassword } from "@/lib/auth-client";

export function CustomerPasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsChangingPassword(true);
    setPasswordStatus(null);
    setPasswordError(null);
    try {
      const result = await changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (result.error) throw new Error("تعذر تغيير كلمة المرور. تحقق من كلمة المرور الحالية.");
      setCurrentPassword("");
      setNewPassword("");
      setPasswordStatus("تم تغيير كلمة المرور وإنهاء الجلسات الأخرى.");
    } catch (cause) {
      setPasswordError(cause instanceof Error ? cause.message : "تعذر تغيير كلمة المرور.");
    } finally {
      setIsChangingPassword(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e8e1d8] bg-white p-5 sm:p-7">
      <h2 className="text-lg font-bold text-[#292724]">تغيير كلمة المرور</h2>
      <p className="mt-2 text-sm leading-7 text-[#75695d]">بعد تغيير كلمة المرور، سيتم إنهاء الجلسات الأخرى المفتوحة على حسابك.</p>
      <form onSubmit={savePassword} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium">كلمة المرور الحالية
          <input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="h-11 min-w-0 rounded-[10px] border border-[#e8e1d8] px-3" />
        </label>
        <label className="grid gap-2 text-sm font-medium">كلمة المرور الجديدة
          <input required minLength={12} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="h-11 min-w-0 rounded-[10px] border border-[#e8e1d8] px-3" />
          <span className="text-xs font-normal text-[#75695d]">12 حرفًا على الأقل.</span>
        </label>
        {passwordStatus ? <p role="status" className="text-sm text-[#2f6b4f] sm:col-span-2">{passwordStatus}</p> : null}
        {passwordError ? <p role="alert" className="text-sm text-[#a33a32] sm:col-span-2">{passwordError}</p> : null}
        <div className="sm:col-span-2"><button disabled={isChangingPassword} className="h-11 rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white disabled:opacity-60">{isChangingPassword ? "جارٍ التغيير..." : "تغيير كلمة المرور"}</button></div>
      </form>
      <p className="mt-5 border-t border-[#e8e1d8] pt-4 text-sm leading-7 text-[#75695d]">لا تتذكر كلمة المرور الحالية؟ <Link href="/forgot-password" className="font-semibold text-[#292724] underline underline-offset-4">استعادة كلمة المرور بالبريد الإلكتروني</Link></p>
    </section>
  );
}

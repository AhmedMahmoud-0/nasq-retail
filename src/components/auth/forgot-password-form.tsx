"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { requestPasswordReset } from "@/lib/auth-client";

export function ForgotPasswordForm({ enabled }: { enabled: boolean }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setMessage(null); setError(null);
    try {
      const result = await requestPasswordReset({ email: email.trim().toLowerCase(), redirectTo: `${window.location.origin}/reset-password` });
      if (result.error) throw new Error("تعذر إرسال رابط الاستعادة. تحقق من إعداد البريد أو حاول لاحقًا.");
      setMessage("إذا كان البريد مسجلًا، فسيصلك رابط إعادة تعيين كلمة المرور.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر إرسال الرابط."); }
    finally { setPending(false); }
  }
  return (
    <div>
      {enabled ? <form onSubmit={submit} className="space-y-4">
        <label className="grid gap-2 text-sm font-medium">البريد الإلكتروني<input required type="email" maxLength={254} dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} className="h-11 rounded-[10px] border border-[#e8e1d8] px-3 text-left outline-none focus:border-[#b6a38f]" /></label>
        {message ? <p role="status" className="text-sm leading-6 text-[#2f6b4f]">{message}</p> : null}
        {error ? <p role="alert" className="text-sm leading-6 text-[#a33a32]">{error}</p> : null}
        <button disabled={pending} className="h-11 w-full rounded-[10px] bg-[#292724] text-sm font-semibold text-white disabled:opacity-60">{pending ? "جارٍ الإرسال..." : "إرسال رابط الاستعادة"}</button>
      </form> : <p className="rounded-xl border border-[#e8e1d8] bg-[#f6f3ee] p-4 text-sm leading-7 text-[#75695d]">استعادة كلمة المرور غير مفعلة حتى الآن. يلزم إعداد بيانات مزود البريد الإلكتروني في ملف البيئة أولًا.</p>}
      <p className="mt-5 text-center text-sm"><Link href="/login" className="font-semibold underline underline-offset-4">العودة إلى تسجيل الدخول</Link></p>
    </div>
  );
}

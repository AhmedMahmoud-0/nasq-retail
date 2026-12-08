import Link from "next/link";
import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "استعادة كلمة المرور", robots: { index: false, follow: false } };
export default function ForgotPasswordPage() {
  const enabled = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim());
  return <main className="flex min-h-screen items-center justify-center bg-[#f6f3ee] px-4 py-10"><section className="w-full max-w-md rounded-2xl border border-[#e8e1d8] bg-white p-6 shadow-sm sm:p-8"><Link href="/login" className="text-sm font-semibold text-[#75695d]">← تسجيل الدخول</Link><h1 className="mt-6 text-2xl font-bold">استعادة كلمة المرور</h1><p className="mb-6 mt-2 text-sm leading-7 text-[#75695d]">أدخل البريد المرتبط بحسابك لإرسال رابط إعادة التعيين.</p><ForgotPasswordForm enabled={enabled} /></section></main>;
}

import Link from "next/link";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "تعيين كلمة مرور جديدة", robots: { index: false, follow: false } };
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <main className="flex min-h-screen items-center justify-center bg-[#f6f3ee] px-4 py-10"><section className="w-full max-w-md rounded-2xl border border-[#e8e1d8] bg-white p-6 shadow-sm sm:p-8"><Link href="/login" className="text-sm font-semibold text-[#75695d]">← تسجيل الدخول</Link><h1 className="mt-6 text-2xl font-bold">تعيين كلمة مرور جديدة</h1><p className="mb-6 mt-2 text-sm leading-7 text-[#75695d]">اختر كلمة مرور جديدة لا تقل عن 12 حرفًا.</p><ResetPasswordForm token={token ?? null} /></section></main>;
}

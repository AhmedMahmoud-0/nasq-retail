import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentSession } from "@/server/auth/session";
import { getUserAccessProfile } from "@/modules/users/authorization";

export const metadata: Metadata = { title: "إنشاء حساب العميل", robots: { index: false, follow: false } };
export default async function RegisterPage() {
  const session = await getCurrentSession();
  if (session) {
    const access = await getUserAccessProfile(session.user.id);
    redirect(access?.roleKeys.includes("admin") ? "/dashboard" : access?.roleKeys.includes("cashier") ? "/dashboard/pos" : access?.roleKeys.includes("customer") ? "/account" : "/dashboard");
  }
  return <main className="flex min-h-screen items-center justify-center bg-[#f6f3ee] px-4 py-10"><section className="w-full max-w-lg rounded-2xl border border-[#e8e1d8] bg-white p-6 shadow-sm sm:p-8"><Link href="/" className="text-sm font-semibold text-[#75695d]">← العودة إلى المتجر</Link><div className="mb-7 mt-5 text-center"><p className="text-sm font-medium text-[#75695d]">حساب العميل</p><h1 className="mt-2 text-3xl font-bold text-[#292724]">إنشاء حساب جديد</h1><p className="mt-3 text-sm leading-7 text-[#75695d]">أنشئ حسابك لإدارة بياناتك وعناوين التوصيل والمفضلة.</p></div><RegisterForm /></section></main>;
}

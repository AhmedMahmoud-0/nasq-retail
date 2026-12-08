import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/server/auth/session";
import { getUserAccessProfile } from "@/modules/users/authorization";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) {
    const access = await getUserAccessProfile(session.user.id);
    redirect(access?.roleKeys.includes("admin") ? "/dashboard" : access?.roleKeys.includes("cashier") ? "/dashboard/pos" : access?.roleKeys.includes("customer") ? "/account" : "/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f3ee] px-4 py-10">
      <section className="w-full max-w-md rounded-xl border border-[#e8e1d8] bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-8 text-center">
          <p className="text-sm font-medium text-[#75695d]">نظام إدارة متجر الملابس</p>
          <h1 className="mt-2 text-3xl font-bold text-[#292724]">نَسَق</h1>
          <p className="mt-3 text-sm leading-7 text-[#75695d]">تسجيل الدخول إلى حسابك في نَسَق</p>
        </div>
        <LoginForm />
      </section>
    </main>
  );
}

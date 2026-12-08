import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";

const items = [
  { href: "/account", label: "نظرة عامة" },
  { href: "/account/profile", label: "بياناتي" },
  { href: "/account/addresses", label: "عناويني" },
  { href: "/account/orders", label: "طلباتي" },
  { href: "/account/favorites", label: "المفضلة" },
  { href: "/account/settings", label: "إعدادات الحساب" },
] as const;

export function CustomerAccountShell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 rounded-2xl border border-[#e8e1d8] bg-white p-6 sm:p-8">
        <p className="text-sm font-medium text-[#75695d]">مساحة العميل</p>
        <h1 className="mt-2 text-2xl font-bold text-[#292724] sm:text-3xl">مرحبًا، {name}</h1>
        <p className="mt-2 text-sm leading-7 text-[#75695d]">إدارة بياناتك الشخصية وعناوين التوصيل والمنتجات المفضلة.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="قائمة حساب العميل" className="flex gap-2 overflow-x-auto rounded-xl border border-[#e8e1d8] bg-white p-2 lg:flex-col lg:overflow-visible lg:self-start">
          {items.map((item) => (
            <Link key={item.href} href={item.href} className="shrink-0 rounded-lg px-4 py-3 text-sm font-semibold text-[#75695d] transition hover:bg-[#f6f3ee] hover:text-[#292724]">
              {item.label}
            </Link>
          ))}
          <Link href="/shop" className="shrink-0 rounded-lg px-4 py-3 text-sm font-semibold text-[#75695d] transition hover:bg-[#f6f3ee] hover:text-[#292724]">العودة إلى المتجر</Link>
          <div className="px-3 py-2 lg:mt-2"><SignOutButton /></div>
        </nav>
        <section className="min-w-0">{children}</section>
      </div>
    </main>
  );
}

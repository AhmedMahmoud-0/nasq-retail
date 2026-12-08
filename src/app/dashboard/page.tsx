import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "لوحة التحكم | نَسَق",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const session = await requirePagePermission("dashboard.view");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="نظرة عامة"
        title={`مرحبًا، ${session.user.name}`}
        description="مساحة العمل المركزية لإدارة المتجر. تظهر الأقسام المتاحة لحسابك وفق الصلاحيات الممنوحة له."
      />

      <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
        <div className="grid gap-0 lg:grid-cols-[1fr_280px]">
          <div className="space-y-4 p-5 sm:p-7">
            <span className="inline-flex items-center rounded-full bg-[#2f6b4f]/10 px-3 py-1 text-xs font-semibold text-[#2f6b4f]">
              المخزون قيد التجهيز
            </span>
            <h2 className="text-xl font-bold text-[#292724] sm:text-2xl">مرحبًا بك في مساحة إدارة نَسَق</h2>
            <p className="max-w-2xl text-sm leading-8 text-[#75695d]">
              تم تجهيز الأساس التقني والمستخدمين والصلاحيات والكتالوج والمنتجات والمتغيرات. يجري الآن تأسيس قراءة أرصدة المخزون وربط الكميات المتاحة بالمخزن الرئيسي قبل تنفيذ سجل حركات المخزون.
            </p>
          </div>
          <div className="flex flex-col justify-center gap-3 border-t border-[#e8e1d8] bg-[#f6f3ee] p-5 sm:p-7 lg:border-r lg:border-t-0">
            <p className="text-xs font-semibold text-[#8a7969]">حسابك الحالي</p>
            <div>
              <p className="text-sm font-semibold text-[#292724]">{session.user.name}</p>
              <p dir="ltr" className="mt-1 break-all text-left text-xs text-[#75695d]">{session.user.email}</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#2f6b4f]">
              <span aria-hidden="true" className="size-2 rounded-full bg-[#2f6b4f]" />
              الجلسة نشطة
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-5">
          <p className="text-xs font-semibold text-[#8a7969]">التنقل والصلاحيات</p>
          <h2 className="mt-2 text-base font-bold text-[#292724]">الوصول حسب الدور</h2>
          <p className="mt-2 text-sm leading-7 text-[#75695d]">
            عناصر القائمة والصفحات المحمية تعتمد على صلاحيات الخادم، وليس على إخفاء الروابط وحده.
          </p>
        </article>
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-5">
          <p className="text-xs font-semibold text-[#8a7969]">المرحلة الحالية</p>
          <h2 className="mt-2 text-base font-bold text-[#292724]">المخزون والمشتريات</h2>
          <p className="mt-2 text-sm leading-7 text-[#75695d]">
            يتضمن التحديث الحالي عرض On-hand وReserved وAvailable لكل Variant، وتحديد الحد الأدنى للمخزون والتنبيه عند انخفاض الرصيد.
          </p>
        </article>
      </section>
    </div>
  );
}

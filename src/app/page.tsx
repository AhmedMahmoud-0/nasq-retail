import Link from "next/link";
import { InstallAppCTA } from "@/components/pwa/install-app-cta";

const foundationItems = [
  "تطبيق ويب واحد بثلاث واجهات مترابطة",
  "قاعدة PostgreSQL قابلة للاستضافة محليًا أو سحابيًا",
  "تقسيم برمجي قائم على الوحدات",
  "معالجة أخطاء وتسجيل أحداث موحدان",
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-5 py-10 sm:px-8 sm:py-16">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e8e1d8] pb-6">
        <div>
          <p className="text-sm font-medium text-[#75695d]">نظام إدارة متجر الملابس</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">نَسَق</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <InstallAppCTA />
          <span className="rounded-full border border-[#b6a38f] px-3 py-1.5 text-xs font-medium text-[#75695d]">
            المرحلة الأولى — التأسيس
          </span>
          <Link href="/login" className="rounded-[10px] bg-[#292724] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#413d38]">
            تسجيل الدخول
          </Link>
        </div>
      </header>

      <section className="grid flex-1 content-center gap-8 py-12 md:grid-cols-[1.2fr_0.8fr] md:items-center">
        <div className="space-y-5">
          <p className="text-sm font-semibold text-[#75695d]">مرحبًا بك في نَسَق</p>
          <h2 className="max-w-2xl text-3xl font-bold leading-relaxed sm:text-4xl">
            أساس تقني واحد لمتجر إلكتروني ونقطة بيع ونظام إدارة متكامل.
          </h2>
          <p className="max-w-2xl text-base leading-8 text-[#75695d]">
            هذه نقطة البداية التقنية للمشروع. ستُضاف وحدات العملاء والكاشير والإدارة والمخزون والمحاسبة تدريجيًا وفق خطة التنفيذ المعتمدة.
          </p>
        </div>

        <section className="rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-6" aria-labelledby="foundation-title">
          <h3 id="foundation-title" className="text-lg font-semibold">أساس المشروع</h3>
          <ul className="mt-4 space-y-3">
            {foundationItems.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm leading-7">
                <span className="mt-2 inline-block size-2 shrink-0 rounded-full bg-[#b6a38f]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </section>

      <footer className="border-t border-[#e8e1d8] pt-5 text-xs leading-6 text-[#75695d]">
        نسخة تأسيسية — لا تتضمن بعد وظائف البيع أو إدارة المخزون أو الحسابات.
      </footer>
    </main>
  );
}

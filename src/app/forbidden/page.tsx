import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f3ee] px-5 py-12">
      <section className="w-full max-w-lg rounded-xl border border-[#e8e1d8] bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-[#a33a32]">403 — غير مسموح</p>
        <h1 className="mt-3 text-2xl font-bold text-[#292724]">ليست لديك صلاحية للوصول إلى هذه الصفحة</h1>
        <p className="mt-3 text-sm leading-7 text-[#75695d]">حسابك مسجل، لكن الدور المخصص له لا يتضمن صلاحية الوصول المطلوبة.</p>
        <Link href="/" className="mt-6 inline-flex rounded-[10px] bg-[#292724] px-5 py-3 text-sm font-semibold text-white">العودة للرئيسية</Link>
      </section>
    </main>
  );
}

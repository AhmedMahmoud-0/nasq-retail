import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm text-[#75695d]">404</p>
      <h1 className="text-2xl font-bold">الصفحة غير موجودة</h1>
      <Link href="/" className="rounded-[10px] bg-[#292724] px-5 py-3 text-sm font-medium text-white">
        العودة للرئيسية
      </Link>
    </main>
  );
}

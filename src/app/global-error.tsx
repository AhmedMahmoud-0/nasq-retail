"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f6f3ee] px-6 text-center text-[#292724]">
          <h1 className="text-2xl font-bold">تعذر تحميل التطبيق</h1>
          <p className="text-sm text-[#75695d]">أعد المحاولة من فضلك.</p>
          <button type="button" onClick={reset} className="rounded-[10px] bg-[#292724] px-5 py-3 text-sm font-medium text-white">
            إعادة المحاولة
          </button>
        </main>
      </body>
    </html>
  );
}

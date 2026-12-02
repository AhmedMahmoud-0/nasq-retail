"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application boundary error", error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold">حدث خطأ غير متوقع</h1>
      <p className="max-w-md text-sm leading-7 text-[#75695d]">حاول إعادة تحميل الجزء الحالي. إذا استمرت المشكلة، أعد المحاولة لاحقًا.</p>
      <button type="button" onClick={reset} className="rounded-[10px] bg-[#292724] px-5 py-3 text-sm font-medium text-white">
        إعادة المحاولة
      </button>
    </main>
  );
}

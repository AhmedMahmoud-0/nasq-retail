"use client";

import { FeedbackState } from "@/components/ui/feedback-state";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-3xl py-10">
      <FeedbackState
        kind="error"
        title="تعذر تحميل هذه الصفحة"
        description="لم تكتمل عملية تحميل المحتوى. يمكنك إعادة المحاولة دون مغادرة مساحة الإدارة."
        action={(
          <button
            type="button"
            onClick={reset}
            className="rounded-[10px] bg-[#292724] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#413d38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2"
          >
            إعادة المحاولة
          </button>
        )}
      />
    </div>
  );
}

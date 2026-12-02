import { FeedbackState } from "@/components/ui/feedback-state";

export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-3xl py-10">
      <FeedbackState
        kind="loading"
        title="جارٍ تحميل مساحة الإدارة"
        description="يتم تجهيز الصفحة والبيانات المتاحة لحسابك."
      />
    </div>
  );
}

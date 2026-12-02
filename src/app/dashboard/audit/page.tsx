import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { FeedbackState } from "@/components/ui/feedback-state";
import { listAuditLogs } from "@/modules/audit/audit-log";
import { getBusinessSettings } from "@/modules/settings/business-settings";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "سجل التدقيق | نَسَق",
  robots: { index: false, follow: false },
};

const ACTION_LABELS: Record<string, string> = {
  INITIAL_BUSINESS_SETUP_CREATED: "تهيئة النشاط الأولية",
  INITIAL_ADMIN_CREATED: "إنشاء المدير الأول",
  USER_CREATED: "إنشاء مستخدم",
  USER_ROLE_CHANGED: "تغيير دور مستخدم",
  USER_STATUS_CHANGED: "تغيير حالة مستخدم",
  BUSINESS_SETTINGS_UPDATED: "تحديث إعدادات النشاط",
};

export default async function AuditPage() {
  await requirePagePermission("audit.view");
  const [{ logs, total }, settingsData] = await Promise.all([
    listAuditLogs(1, 50),
    getBusinessSettings(),
  ]);
  const timeZone = settingsData.settings?.timeZone ?? "UTC";

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / المراجعة"
        title="سجل التدقيق"
        description={`سجل زمني للعمليات الحساسة التي تمت داخل النظام، مع اسم المنفذ ونوع السجل والتوقيت وفق المنطقة الزمنية ${timeZone}.`}
      />

      <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8e1d8] px-5 py-4">
          <div>
            <h2 className="font-semibold text-[#292724]">آخر العمليات</h2>
            <p className="mt-1 text-xs text-[#75695d]">يعرض أحدث 50 عملية من أصل {total} سجل.</p>
          </div>
          <span className="rounded-full bg-[#f6f3ee] px-3 py-1 text-xs text-[#75695d]">قراءة فقط</span>
        </div>

        {logs.length === 0 ? (
          <div className="p-5"><FeedbackState kind="empty" title="لا توجد عمليات مسجلة بعد" description="ستظهر هنا تغييرات المستخدمين والإعدادات والعمليات الحساسة بعد تنفيذها." compact /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-sm">
              <thead className="bg-[#f6f3ee] text-xs text-[#75695d]">
                <tr>
                  <th scope="col" className="px-5 py-3">العملية</th>
                  <th scope="col" className="px-5 py-3">التفاصيل</th>
                  <th scope="col" className="px-5 py-3">المنفذ</th>
                  <th scope="col" className="px-5 py-3">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e8e1d8]">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#292724]">{ACTION_LABELS[log.action] ?? log.action}</p>
                      <p className="mt-1 text-xs text-[#75695d]">{log.entityType}{log.entityId ? ` · ${log.entityId.slice(0, 12)}` : ""}</p>
                    </td>
                    <td className="max-w-[360px] px-5 py-4 leading-6 text-[#62594f]">
                      <p>{log.summary}</p>
                      {log.beforeData || log.afterData ? (
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer font-semibold text-[#75695d]">عرض ما تغيّر</summary>
                          <pre dir="ltr" className="mt-2 max-w-full overflow-x-auto rounded-[8px] bg-[#f6f3ee] p-3 text-left text-[11px] leading-5 text-[#62594f]">
                            {JSON.stringify({ before: log.beforeData, after: log.afterData }, null, 2)}
                          </pre>
                        </details>
                      ) : null}
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-[#292724]">{log.actorName}</p>
                      {log.actorEmail ? <p dir="ltr" className="mt-1 text-left text-xs text-[#75695d]">{log.actorEmail}</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-[#75695d]">
                      {new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(log.createdAt))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="text-xs leading-6 text-[#75695d]">سجل التدقيق مخصص للمراجعة ولا يوفر حذفًا أو تعديلًا للسجلات من واجهة الإدارة.</p>
    </div>
  );
}

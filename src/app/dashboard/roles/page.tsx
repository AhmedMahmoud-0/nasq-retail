import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/layout/dashboard-page-header";
import { FeedbackState } from "@/components/ui/feedback-state";
import { PERMISSION_GROUP_LABELS } from "@/modules/users/permissions";
import { listRoleMatrix } from "@/modules/users/user-management";
import { requirePagePermission } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "الأدوار والصلاحيات | نَسَق",
  robots: { index: false, follow: false },
};

export default async function RolesPage() {
  await requirePagePermission("roles.view");
  const roles = await listRoleMatrix();
  const groups = [...new Set(roles.flatMap((role) => role.permissions.map((permission) => permission.group)))].sort();

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="الإدارة / التحكم في الوصول"
        title="الأدوار والصلاحيات"
        description="مصفوفة الصلاحيات الفعلية المعتمدة على الخادم للأدوار الأساسية."
      />

      {roles.length === 0 ? (
        <FeedbackState
          kind="empty"
          title="لا توجد أدوار متاحة"
          description="لم يتم العثور على الأدوار الأساسية في قاعدة البيانات. تحقق من تطبيق التهيئة الأولية."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {roles.map((role) => (
              <section key={role.key} className="rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-[#292724]">{role.name}</h2>
                <p className="mt-2 min-h-12 text-sm leading-6 text-[#75695d]">{role.description}</p>
                <div className="mt-4 flex items-center justify-between border-t border-[#e8e1d8] pt-3 text-xs text-[#75695d]">
                  <span>{role.userCount} مستخدم</span>
                  <span>{role.permissions.length} صلاحية</span>
                </div>
              </section>
            ))}
          </div>

          <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
            <div className="border-b border-[#e8e1d8] px-5 py-4">
              <h2 className="font-semibold text-[#292724]">مصفوفة الصلاحيات</h2>
              <p className="mt-1 text-xs text-[#75695d]">علامة الصح تعني أن الدور يمتلك الصلاحية على الخادم.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-right text-sm">
                <thead className="bg-[#f6f3ee] text-xs text-[#75695d]">
                  <tr>
                    <th scope="col" className="px-5 py-3">مجموعة الصلاحيات</th>
                    {roles.map((role) => <th scope="col" key={role.key} className="px-5 py-3">{role.name}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8e1d8]">
                  {groups.flatMap((group) => {
                    const items = [...new Map(
                      roles.flatMap((role) => role.permissions)
                        .filter((permission) => permission.group === group)
                        .map((permission) => [permission.key, permission]),
                    ).values()];

                    return [
                      <tr key={`group-${group}`}>
                        <th colSpan={roles.length + 1} className="bg-[#f6f3ee]/60 px-5 py-3 text-right font-semibold text-[#75695d]">
                          {PERMISSION_GROUP_LABELS[group] ?? group}
                        </th>
                      </tr>,
                      ...items.map((permission) => (
                        <tr key={permission.key}>
                          <th scope="row" className="px-5 py-3 font-normal">
                            <p className="font-medium text-[#292724]">{permission.name}</p>
                            <p dir="ltr" className="mt-1 text-left text-xs text-[#75695d]">{permission.key}</p>
                          </th>
                          {roles.map((role) => (
                            <td key={role.key} className="px-5 py-3 text-center">
                              {role.permissions.some((item) => item.key === permission.key)
                                ? <span aria-label="مسموح" className="font-bold text-[#2f6b4f]">✓</span>
                                : <span aria-label="غير مسموح" className="text-[#a33a32]">—</span>}
                            </td>
                          ))}
                        </tr>
                      )),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <p className="text-xs leading-6 text-[#75695d]">
            الأدوار الأساسية ثابتة في هذه المرحلة. توسيع وإضافة أدوار مخصصة يظل منفصلًا عن هذه الحزمة، مع الاحتفاظ ببنية البيانات القابلة للتوسع.
          </p>
        </>
      )}
    </div>
  );
}

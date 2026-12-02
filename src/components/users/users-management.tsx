"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FeedbackState } from "@/components/ui/feedback-state";

interface RoleOption { key: string; name: string }
interface ManagedUser {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  roles: RoleOption[];
}

export function UsersManagement({ canManage, currentUserId }: { canManage: boolean; currentUserId: string }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleKey, setRoleKey] = useState("cashier");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadData() {
    setError("");
    const [usersResponse, rolesResponse] = await Promise.all([
      fetch("/api/admin/users", { cache: "no-store" }),
      fetch("/api/admin/roles", { cache: "no-store" }),
    ]);
    const usersPayload = await usersResponse.json();
    const rolesPayload = await rolesResponse.json();
    if (!usersResponse.ok || !rolesResponse.ok) {
      throw new Error(usersPayload.error?.message ?? rolesPayload.error?.message ?? "تعذر تحميل بيانات المستخدمين.");
    }
    setUsers(usersPayload.data.users);
    setRoles(rolesPayload.data.roles.map((role: { key: string; name: string }) => ({ key: role.key, name: role.name })));
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [usersResponse, rolesResponse] = await Promise.all([
          fetch("/api/admin/users", { cache: "no-store" }),
          fetch("/api/admin/roles", { cache: "no-store" }),
        ]);
        const usersPayload = await usersResponse.json();
        const rolesPayload = await rolesResponse.json();
        if (!usersResponse.ok || !rolesResponse.ok) throw new Error("تعذر تحميل بيانات المستخدمين.");
        if (!cancelled) {
          setUsers(usersPayload.data.users);
          setRoles(rolesPayload.data.roles.map((role: { key: string; name: string }) => ({ key: role.key, name: role.name })));
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "حدث خطأ غير متوقع.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, roleKeys: [roleKey] }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر إنشاء المستخدم.");
      setName(""); setEmail(""); setPassword(""); setMessage("تم إنشاء الحساب وتعيين دوره.");
      await loadData();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "حدث خطأ غير متوقع.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(user: ManagedUser) {
    setError(""); setMessage("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}/status`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث حالة المستخدم.");
      await loadData();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "حدث خطأ غير متوقع.");
    }
  }

  async function changeRole(user: ManagedUser, nextRoleKey: string) {
    setError(""); setMessage("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}/roles`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleKeys: [nextRoleKey] }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث دور المستخدم.");
      await loadData();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "حدث خطأ غير متوقع.");
    }
  }

  return (
    <div className="space-y-6">
      {error ? <FeedbackState kind="error" title={error} compact /> : null}
      {message ? <p role="status" className="rounded-[10px] bg-[#2f6b4f]/10 px-4 py-3 text-sm text-[#2f6b4f]">{message}</p> : null}

      {canManage ? (
        <form onSubmit={createUser} className="grid gap-4 rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm md:grid-cols-2">
          <div className="md:col-span-2"><h2 className="text-lg font-semibold text-[#292724]">إضافة مستخدم</h2><p className="mt-1 text-sm text-[#75695d]">إنشاء حساب داخلي وتعيين دور أساسي له.</p></div>
          <label className="grid gap-2 text-sm font-medium text-[#292724]">الاسم<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="rounded-[10px] border border-[#e8e1d8] px-3 py-2.5 outline-none focus:border-[#75695d]" /></label>
          <label className="grid gap-2 text-sm font-medium text-[#292724]">البريد الإلكتروني<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} dir="ltr" className="rounded-[10px] border border-[#e8e1d8] px-3 py-2.5 text-left outline-none focus:border-[#75695d]" /></label>
          <label className="grid gap-2 text-sm font-medium text-[#292724]">كلمة المرور<input required minLength={12} maxLength={128} type="password" value={password} onChange={(event) => setPassword(event.target.value)} dir="ltr" className="rounded-[10px] border border-[#e8e1d8] px-3 py-2.5 text-left outline-none focus:border-[#75695d]" /><span className="text-xs font-normal text-[#75695d]">12 حرفًا على الأقل.</span></label>
          <label className="grid gap-2 text-sm font-medium text-[#292724]">الدور<select value={roleKey} onChange={(event) => setRoleKey(event.target.value)} className="rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-2.5 outline-none focus:border-[#75695d]">{roles.map((role) => <option key={role.key} value={role.key}>{role.name}</option>)}</select></label>
          <div className="md:col-span-2"><button disabled={saving} className="rounded-[10px] bg-[#292724] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving ? "جارٍ الإنشاء..." : "إنشاء الحساب"}</button></div>
        </form>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
        <div className="border-b border-[#e8e1d8] px-5 py-4"><h2 className="font-semibold text-[#292724]">حسابات المستخدمين</h2><p className="mt-1 text-xs text-[#75695d]">{users.length} حساب معروض</p></div>
        {loading ? <div className="p-4"><FeedbackState kind="loading" title="جارٍ تحميل المستخدمين" description="يتم جلب الحسابات والأدوار الحالية." compact /></div> : users.length === 0 ? <div className="p-4"><FeedbackState kind="empty" title="لا توجد حسابات حتى الآن" description="ستظهر الحسابات هنا بعد إنشاء أول مستخدم." compact /></div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-right text-sm"><thead className="bg-[#f6f3ee] text-xs text-[#75695d]"><tr><th className="px-5 py-3">المستخدم</th><th className="px-5 py-3">الأدوار</th><th className="px-5 py-3">الحالة</th>{canManage ? <th className="px-5 py-3">الإجراءات</th> : null}</tr></thead><tbody className="divide-y divide-[#e8e1d8]">{users.map((user) => <tr key={user.id}><td className="px-5 py-4"><p className="font-medium text-[#292724]">{user.name}</p><p dir="ltr" className="mt-1 text-left text-xs text-[#75695d]">{user.email}</p></td><td className="px-5 py-4">{user.roles.map((role) => role.name).join("، ") || "بدون دور"}</td><td className="px-5 py-4"><span className={user.isActive ? "text-[#2f6b4f]" : "text-[#a33a32]"}>{user.isActive ? "نشط" : "معطّل"}</span></td>{canManage ? <td className="px-5 py-4">{user.id === currentUserId ? <span className="text-xs text-[#75695d]">حسابك الحالي</span> : <div className="flex flex-wrap items-center gap-2"><select aria-label={`دور ${user.name}`} value={user.roles[0]?.key ?? ""} onChange={(event) => void changeRole(user, event.target.value)} className="rounded-[8px] border border-[#e8e1d8] bg-white px-2 py-1.5 text-xs"><option value="" disabled>اختر الدور</option>{roles.map((role) => <option key={role.key} value={role.key}>{role.name}</option>)}</select><button onClick={() => void changeStatus(user)} className="rounded-[8px] border border-[#e8e1d8] px-3 py-1.5 text-xs text-[#292724]">{user.isActive ? "تعطيل" : "تفعيل"}</button></div>}</td> : null}</tr>)}</tbody></table></div>
        )}
      </section>
    </div>
  );
}

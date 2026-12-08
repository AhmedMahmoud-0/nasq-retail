"use client";

import { useMemo, useState, type FormEvent } from "react";

type ChartAccount = { id: string; code: string; name: string; type: string; normalSide: string };
type CashAccount = {
  id: string; code: string; name: string; type: "CASH" | "BANK"; bankName: string | null;
  accountHolder: string | null; accountReference: string | null; isDefault: boolean; isActive: boolean;
  movementCount: number; chartAccount: { id: string; code: string; name: string; type: string }; balance: string;
};
type PaymentMethod = { id: string; code: string; name: string; requiresReference: boolean; isActive: boolean };
type Setup = { accounts: CashAccount[]; paymentMethods: PaymentMethod[]; chartAccounts: ChartAccount[]; currencyCode: string | null };
type Notice = { kind: "success" | "error"; message: string } | null;
const field = "mt-1 min-h-10 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d]";
const button = "min-h-10 rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";

export function CashAccountsManagement({ initialSetup, canManage }: { initialSetup: Setup; canManage: boolean }) {
  const [accounts, setAccounts] = useState(initialSetup.accounts);
  const [methods, setMethods] = useState(initialSetup.paymentMethods);
  const [currencyCode] = useState(initialSetup.currencyCode);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"CASH" | "BANK">("CASH");
  const [chartAccountId, setChartAccountId] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [accountReference, setAccountReference] = useState("");
  const [methodCode, setMethodCode] = useState("");
  const [methodName, setMethodName] = useState("");
  const [requiresReference, setRequiresReference] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const availableAccounts = useMemo(() => initialSetup.chartAccounts.filter((account) => account.type === "ASSET" && account.normalSide === "DEBIT" && !accounts.some((item) => item.chartAccount.id === account.id)), [initialSetup.chartAccounts, accounts]);

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!canManage || busy) return;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/cash-accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, name, type, chartAccountId, bankName: type === "BANK" ? bankName || null : null, accountHolder: accountHolder || null, accountReference: accountReference || null, isDefault: false }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر إنشاء الحساب.");
      const created = payload.data.account as CashAccount;
      setAccounts((current) => [...current, { ...created, bankName: type === "BANK" ? bankName || null : null, accountHolder: accountHolder || null, accountReference: accountReference || null, isActive: true, movementCount: 0, balance: "0.00" }]);
      setCode(""); setName(""); setChartAccountId(""); setBankName(""); setAccountHolder(""); setAccountReference("");
      setNotice({ kind: "success", message: "تم إنشاء حساب الخزينة أو البنك." });
    } catch (error) { setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر إنشاء الحساب." }); }
    finally { setBusy(false); }
  }

  async function updateAccount(account: CashAccount, changes: { isActive?: boolean; isDefault?: boolean; name?: string }) {
    if (!canManage || busy) return;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/cash-accounts/${encodeURIComponent(account.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث الحساب.");
      setAccounts((current) => current.map((item) => {
        if (item.id === account.id) return { ...item, ...payload.data.account };
        if (payload.data.account.defaultAccountId) return { ...item, isDefault: item.id === payload.data.account.defaultAccountId };
        if (changes.isDefault) return { ...item, isDefault: false };
        return item;
      }));
      setNotice({ kind: "success", message: "تم تحديث حساب الخزينة أو البنك." });
    } catch (error) { setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر تحديث الحساب." }); }
    finally { setBusy(false); }
  }

  async function submitMethod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!canManage || busy) return;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/payment-methods", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: methodCode, name: methodName, requiresReference }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر إضافة طريقة الدفع.");
      setMethods((current) => [...current, { ...payload.data.method, isActive: true }]); setMethodCode(""); setMethodName(""); setRequiresReference(false);
      setNotice({ kind: "success", message: "تمت إضافة طريقة الدفع." });
    } catch (error) { setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر إضافة طريقة الدفع." }); }
    finally { setBusy(false); }
  }

  async function updateMethod(method: PaymentMethod, changes: Partial<Pick<PaymentMethod, "isActive" | "requiresReference">>) {
    if (!canManage || busy) return;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/payment-methods/${encodeURIComponent(method.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث طريقة الدفع.");
      setMethods((current) => current.map((item) => item.id === method.id ? { ...item, ...payload.data.method } : item));
      setNotice({ kind: "success", message: "تم تحديث طريقة الدفع." });
    } catch (error) { setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر تحديث طريقة الدفع." }); }
    finally { setBusy(false); }
  }

  return <div className="space-y-6" dir="rtl">
    {notice ? <div role={notice.kind === "error" ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${notice.kind === "error" ? "border-[#a33a32]/30 bg-[#a33a32]/5 text-[#a33a32]" : "border-[#2f6b4f]/30 bg-[#2f6b4f]/5 text-[#2f6b4f]"}`}>{notice.message}</div> : null}
    {!currencyCode ? <div role="alert" className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-3 text-sm text-[#8a5a16]">حدد عملة النشاط من الإعدادات قبل تسجيل حركات مالية.</div> : null}
    <section className="space-y-3 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
      <div><h2 className="text-base font-bold text-[#292724]">حسابات الخزينة والبنوك</h2><p className="mt-1 text-xs leading-6 text-[#75695d]">الأرصدة تُحتسب من القيود اليومية المرحلة، ولا تُخزن كقيمة مستقلة.</p></div>
      <div className="grid gap-3 sm:grid-cols-2">{accounts.map((account) => <article key={account.id} className="rounded-lg border border-[#e8e1d8] p-4">
        <div className="flex items-start justify-between gap-2"><div><p className="text-xs text-[#75695d]">{account.code} · {account.type === "CASH" ? "خزينة" : "بنك"}</p><h3 className="mt-1 font-bold text-[#292724]">{account.name}</h3><p className="mt-1 text-xs text-[#75695d]">{account.chartAccount.code} · {account.chartAccount.name}</p>{account.bankName ? <p className="mt-1 text-xs text-[#75695d]">{account.bankName}{account.accountReference ? ` · ${account.accountReference}` : ""}</p> : null}</div><div className="flex flex-col items-end gap-1">{account.isDefault ? <span className="rounded-full bg-[#e8e1d8] px-2 py-1 text-[11px]">افتراضي</span> : null}<span className={`rounded-full px-2 py-1 text-[11px] ${account.isActive ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#a33a32]/10 text-[#a33a32]"}`}>{account.isActive ? "نشط" : "معطل"}</span></div></div>
        <div className="mt-4 flex items-end justify-between"><div><p className="text-xs text-[#75695d]">الرصيد الدفتري</p><p className="mt-1 text-xl font-bold tabular-nums">{Number(account.balance).toLocaleString("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-medium">{currencyCode ?? "—"}</span></p><p className="mt-1 text-[11px] text-[#75695d]">{account.movementCount} حركة مسجلة</p></div>{canManage ? <div className="flex flex-wrap gap-2">{!account.isDefault ? <button type="button" disabled={busy || !account.isActive} onClick={() => void updateAccount(account, { isDefault: true })} className="rounded-lg border border-[#d8cfc4] px-2 py-1.5 text-xs">جعله افتراضيًا</button> : null}<button type="button" disabled={busy || (account.isDefault && account.isActive)} onClick={() => void updateAccount(account, { isActive: !account.isActive })} className="rounded-lg border border-[#d8cfc4] px-2 py-1.5 text-xs">{account.isActive ? "تعطيل" : "تفعيل"}</button></div> : null}</div>
      </article>)}</div>
      {canManage ? <form onSubmit={submitAccount} className="grid gap-3 rounded-lg bg-[#f6f3ee] p-4 sm:grid-cols-2 lg:grid-cols-3">
        <h3 className="font-bold sm:col-span-2 lg:col-span-3">إضافة حساب خزينة أو بنك</h3>
        <label className="text-xs">النوع<select required value={type} onChange={(event) => { setType(event.target.value as "CASH" | "BANK"); setChartAccountId(""); }} className={field}><option value="CASH">خزينة نقدية</option><option value="BANK">حساب بنكي</option></select></label>
        <label className="text-xs">كود الحساب<input required value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={20} className={field} placeholder="CASH-002" /></label>
        <label className="text-xs">اسم الحساب<input required value={name} onChange={(event) => setName(event.target.value)} maxLength={120} className={field} /></label>
        <label className="text-xs sm:col-span-2">حساب دليل الحسابات<select required value={chartAccountId} onChange={(event) => setChartAccountId(event.target.value)} className={field}><option value="">اختر حساب أصول مدينًا وتفصيليًا</option>{availableAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</select></label>
        {type === "BANK" ? <><label className="text-xs">اسم البنك<input value={bankName} onChange={(event) => setBankName(event.target.value)} className={field} /></label><label className="text-xs">اسم صاحب الحساب<input value={accountHolder} onChange={(event) => setAccountHolder(event.target.value)} className={field} /></label><label className="text-xs">آخر أرقام/مرجع الحساب<input value={accountReference} onChange={(event) => setAccountReference(event.target.value)} maxLength={40} className={field} /></label></> : null}
        <div className="flex items-end"><button disabled={busy || !availableAccounts.length} className={button}>إضافة الحساب</button></div>
      </form> : null}
    </section>

    <section className="space-y-3 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
      <div><h2 className="text-base font-bold text-[#292724]">طرق الدفع</h2><p className="mt-1 text-xs text-[#75695d]">يمكن تحديد ما إذا كانت الطريقة تحتاج إلى رقم مرجعي أو إيصال.</p></div>
      <div className="grid gap-2 sm:grid-cols-2">{methods.map((method) => <div key={method.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#e8e1d8] p-3"><div><p className="font-semibold text-sm">{method.name}</p><p className="text-[11px] text-[#75695d]">{method.code} · {method.requiresReference ? "يتطلب مرجعًا" : "المرجع اختياري"}</p></div>{canManage ? <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void updateMethod(method, { requiresReference: !method.requiresReference })} className="rounded-lg border border-[#d8cfc4] px-2 py-1.5 text-xs">{method.requiresReference ? "إلغاء شرط المرجع" : "اشتراط المرجع"}</button><button type="button" disabled={busy || (method.isActive && methods.filter((item) => item.isActive).length === 1)} onClick={() => void updateMethod(method, { isActive: !method.isActive })} className="rounded-lg border border-[#d8cfc4] px-2 py-1.5 text-xs">{method.isActive ? "تعطيل" : "تفعيل"}</button></div> : <span className="text-xs">{method.isActive ? "نشطة" : "معطلة"}</span>}</div>)}</div>
      {canManage ? <form onSubmit={submitMethod} className="grid gap-3 rounded-lg bg-[#f6f3ee] p-4 sm:grid-cols-2 lg:grid-cols-3"><h3 className="font-bold sm:col-span-2 lg:col-span-3">إضافة طريقة دفع</h3><label className="text-xs">الكود<input required value={methodCode} onChange={(event) => setMethodCode(event.target.value.toUpperCase())} maxLength={32} className={field} placeholder="WALLET" /></label><label className="text-xs">اسم الطريقة<input required value={methodName} onChange={(event) => setMethodName(event.target.value)} maxLength={80} className={field} /></label><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={requiresReference} onChange={(event) => setRequiresReference(event.target.checked)} /> تتطلب مرجعًا</label><div className="flex items-end"><button disabled={busy} className={button}>إضافة طريقة الدفع</button></div></form> : null}
    </section>
  </div>;
}

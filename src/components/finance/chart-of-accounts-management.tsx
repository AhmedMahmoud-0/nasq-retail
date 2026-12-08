"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import type {
  ChartAccountListItem,
  OpeningBalanceSummary,
} from "@/modules/accounting/chart-of-accounts";
import type { ChartAccountTypeInput, SystemAccountKeyInput } from "@/modules/accounting/chart-of-accounts-validation";

type Setup = {
  accounts: ChartAccountListItem[];
  mappings: Array<{
    key: SystemAccountKeyInput;
    label: string;
    account: { id: string; code: string; name: string; type: ChartAccountListItem["type"]; isGroup: boolean; isActive: boolean };
  }>;
  openingBalance: OpeningBalanceSummary;
  openingLines: Array<{
    chartAccountId: string;
    code: string;
    name: string;
    type: ChartAccountListItem["type"];
    debit: string;
    credit: string;
    note: string | null;
  }>;
};

type AccountForm = {
  code: string;
  name: string;
  type: ChartAccountTypeInput;
  parentId: string;
  isGroup: boolean;
  description: string;
};

type OpeningForm = { debit: string; credit: string; note: string };
type Notice = { kind: "success" | "error"; message: string } | null;

const TYPE_LABELS: Record<ChartAccountTypeInput, string> = {
  ASSET: "الأصول",
  LIABILITY: "الخصوم",
  EQUITY: "حقوق الملكية",
  REVENUE: "الإيرادات",
  EXPENSE: "المصروفات",
};

const MAPPING_KEYS: SystemAccountKeyInput[] = ["CASH", "BANK", "INVENTORY", "INVENTORY_TRANSIT", "SALES", "SUPPLIERS"];
const EXPECTED_TYPE: Record<SystemAccountKeyInput, ChartAccountTypeInput> = {
  CASH: "ASSET",
  BANK: "ASSET",
  INVENTORY: "ASSET",
  INVENTORY_TRANSIT: "ASSET",
  SALES: "REVENUE",
  SUPPLIERS: "LIABILITY",
};
const emptyAccountForm: AccountForm = {
  code: "",
  name: "",
  type: "ASSET",
  parentId: "",
  isGroup: false,
  description: "",
};
const numberFormatter = new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });

function amount(value: string) {
  return numberFormatter.format(Number(value));
}

function inputClass() {
  return "min-h-10 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30 disabled:bg-[#f6f3ee]";
}

function primaryButtonClass() {
  return "min-h-10 rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#403b35] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2";
}

function secondaryButtonClass() {
  return "min-h-10 rounded-[10px] border border-[#d8cfc4] bg-white px-3 py-2 text-sm font-medium text-[#51483f] transition hover:bg-[#f6f3ee] disabled:cursor-not-allowed disabled:opacity-50";
}

export function ChartOfAccountsManagement({
  initialSetup,
  canManage,
}: {
  initialSetup: Setup;
  canManage: boolean;
}) {
  const [setup, setSetup] = useState(initialSetup);
  const [accountForm, setAccountForm] = useState<AccountForm>(emptyAccountForm);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<ChartAccountListItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savingLineId, setSavingLineId] = useState<string | null>(null);
  const [openingForms, setOpeningForms] = useState<Record<string, OpeningForm>>(() =>
    Object.fromEntries(initialSetup.accounts.filter((account) => !account.isGroup).map((account) => [account.id, {
      debit: account.openingDebit,
      credit: account.openingCredit,
      note: initialSetup.openingLines.find((line) => line.chartAccountId === account.id)?.note ?? "",
    }])),
  );
  const [notice, setNotice] = useState<Notice>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [openingDate, setOpeningDate] = useState(initialSetup.openingBalance.effectiveDate.slice(0, 10));
  const [savingOpeningDate, setSavingOpeningDate] = useState(false);
  const [filterType, setFilterType] = useState<"ALL" | ChartAccountTypeInput>("ALL");
  const [search, setSearch] = useState("");

  const mappingsByKey = useMemo(() => new Map(setup.mappings.map((mapping) => [mapping.key, mapping])), [setup.mappings]);
  const filteredAccounts = setup.accounts.filter((account) => {
    const matchesType = filterType === "ALL" || account.type === filterType;
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || account.code.includes(term) || account.name.toLocaleLowerCase().includes(term);
    return matchesType && matchesSearch;
  });
  const difference = Number(setup.openingBalance.totalDebit) - Number(setup.openingBalance.totalCredit);
  const openingBalanced = Math.abs(difference) < 0.005 && Number(setup.openingBalance.totalDebit) > 0;
  const openingIsDraft = setup.openingBalance.status === "DRAFT";

  function updateOpeningForm(accountId: string, field: keyof OpeningForm, value: string) {
    setOpeningForms((current) => ({
      ...current,
      [accountId]: { ...(current[accountId] ?? { debit: "0.00", credit: "0.00", note: "" }), [field]: value },
    }));
  }

  async function reloadSetup() {
    const response = await fetch("/api/admin/finance/chart-of-accounts", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث دليل الحسابات.");
    const next = payload.data as Setup;
    setSetup(next);
    setOpeningDate(next.openingBalance.effectiveDate.slice(0, 10));
    setOpeningForms(Object.fromEntries(next.accounts.filter((account) => !account.isGroup).map((account) => [account.id, {
      debit: account.openingDebit,
      credit: account.openingCredit,
      note: next.openingLines.find((line) => line.chartAccountId === account.id)?.note ?? "",
    }])));
  }

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    setSavingAccount(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/chart-of-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...accountForm,
          parentId: accountForm.parentId || null,
          description: accountForm.description || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر إنشاء الحساب.");
      setAccountForm(emptyAccountForm);
      setFormOpen(false);
      await reloadSetup();
      setNotice({ kind: "success", message: "تم إنشاء الحساب وإضافته إلى دليل الحسابات." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setSavingAccount(false);
    }
  }

  function openEditAccount(account: ChartAccountListItem) {
    setEditingAccount(account);
    setEditName(account.name);
    setEditDescription(account.description ?? "");
    setNotice(null);
  }

  async function submitAccountEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !editingAccount) return;
    setSavingKey(editingAccount.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/chart-of-accounts/${encodeURIComponent(editingAccount.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName, description: editDescription || null }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تعديل الحساب.");
      setEditingAccount(null);
      await reloadSetup();
      setNotice({ kind: "success", message: "تم تحديث بيانات الحساب." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setSavingKey(null);
    }
  }

  async function toggleAccount(account: ChartAccountListItem) {
    if (!canManage || account.isSystem) return;
    setSavingKey(account.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/chart-of-accounts/${encodeURIComponent(account.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !account.isActive }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث حالة الحساب.");
      await reloadSetup();
      setNotice({ kind: "success", message: "تم تحديث حالة الحساب." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setSavingKey(null);
    }
  }

  async function updateMapping(key: SystemAccountKeyInput, chartAccountId: string) {
    if (!canManage || !chartAccountId) return;
    setSavingKey(key);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/chart-of-accounts/mappings/${key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chartAccountId }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث ربط الحساب.");
      await reloadSetup();
      setNotice({ kind: "success", message: "تم تحديث ربط حساب النظام." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setSavingKey(null);
    }
  }

  async function saveOpeningLine(accountId: string) {
    if (!canManage || !openingIsDraft || !setup.openingBalance.currencyCode) return;
    const value = openingForms[accountId] ?? { debit: "0", credit: "0", note: "" };
    setSavingLineId(accountId);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/opening-balances", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chartAccountId: accountId, debit: value.debit || "0", credit: value.credit || "0", note: value.note || null }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حفظ الرصيد الافتتاحي.");
      await reloadSetup();
      setNotice({ kind: "success", message: "تم حفظ سطر الرصيد الافتتاحي." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setSavingLineId(null);
    }
  }

  async function saveOpeningDate() {
    if (!canManage || !openingIsDraft || !openingDate) return;
    setSavingOpeningDate(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/opening-balances", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ effectiveDate: openingDate }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حفظ تاريخ الأرصدة.");
      await reloadSetup();
      setNotice({ kind: "success", message: "تم حفظ تاريخ سريان الأرصدة الافتتاحية." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setSavingOpeningDate(false);
    }
  }

  async function finalizeOpening() {
    if (!canManage || !openingIsDraft || !setup.openingBalance.currencyCode) return;
    setFinalizing(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/opening-balances/finalize", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر اعتماد الأرصدة الافتتاحية.");
      await reloadSetup();
      setNotice({ kind: "success", message: "تم اعتماد الأرصدة الافتتاحية بنجاح. أصبحت سجلاتها للقراءة فقط." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setFinalizing(false);
    }
  }

  const postingAccounts = setup.accounts.filter((account) => !account.isGroup && account.isActive);

  return (
    <div className="space-y-6">
      {notice ? (
        <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${notice.kind === "success" ? "border-[#c8ded0] bg-[#f3f8f4] text-[#2f6b4f]" : "border-[#e8c8c4] bg-[#fbf3f2] text-[#a33a32]"}`}>
          {notice.message}
        </div>
      ) : null}

      <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#292724]">الحسابات المرتبطة بوظائف النظام</h2>
            <p className="mt-1 text-xs leading-6 text-[#75695d]">تحدد الحسابات التي ستستخدمها الوحدات المالية لاحقًا عند ترحيل العمليات. يمكن تغيير الربط إلى حساب تفصيلي من التصنيف الصحيح.</p>
          </div>
          <span className="rounded-full bg-[#f6f3ee] px-3 py-1.5 text-xs font-semibold text-[#75695d]">5 حسابات أساسية</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {MAPPING_KEYS.map((key) => {
            const current = mappingsByKey.get(key);
            const choices = postingAccounts.filter((account) => account.type === EXPECTED_TYPE[key]);
            return (
              <label key={key} className="block rounded-xl border border-[#eee8e1] p-3">
                <span className="mb-2 block text-xs font-semibold text-[#62594f]">{current?.label ?? key}</span>
                <select
                  aria-label={`ربط ${current?.label ?? key}`}
                  className={inputClass()}
                  value={current?.account.id ?? ""}
                  disabled={!canManage || savingKey === key}
                  onChange={(event) => void updateMapping(key, event.target.value)}
                >
                  {choices.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
                </select>
                <span className="mt-2 block text-[11px] text-[#8b7e70]">{current?.account.code ?? "—"} · {TYPE_LABELS[EXPECTED_TYPE[key]]}</span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-[#292724]">دليل الحسابات</h2>
            <p className="mt-1 text-xs text-[#75695d]">الحسابات مرتبة بالكود، وتُفصل الحسابات التجميعية عن الحسابات التفصيلية القابلة للترحيل.</p>
          </div>
          {canManage ? <button type="button" className={primaryButtonClass()} onClick={() => setFormOpen((value) => !value)}>{formOpen ? "إغلاق النموذج" : "إضافة حساب"}</button> : null}
        </div>

        {formOpen ? (
          <form onSubmit={submitAccount} className="mt-4 grid gap-3 rounded-xl border border-[#e8e1d8] bg-[#faf8f5] p-4 sm:grid-cols-2 xl:grid-cols-3">
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">كود الحساب</span><input className={inputClass()} inputMode="numeric" value={accountForm.code} onChange={(event) => setAccountForm((form) => ({ ...form, code: event.target.value }))} required maxLength={12} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">اسم الحساب</span><input className={inputClass()} value={accountForm.name} onChange={(event) => setAccountForm((form) => ({ ...form, name: event.target.value }))} required maxLength={120} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">التصنيف</span><select className={inputClass()} value={accountForm.type} onChange={(event) => setAccountForm((form) => ({ ...form, type: event.target.value as ChartAccountTypeInput, parentId: "" }))}>{Object.entries(TYPE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">الحساب الأب (اختياري)</span><select className={inputClass()} value={accountForm.parentId} onChange={(event) => setAccountForm((form) => ({ ...form, parentId: event.target.value }))}><option value="">بدون حساب أب</option>{setup.accounts.filter((account) => account.type === accountForm.type && account.isGroup && account.isActive).map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</select></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">الوصف</span><input className={inputClass()} value={accountForm.description} onChange={(event) => setAccountForm((form) => ({ ...form, description: event.target.value }))} maxLength={500} /></label>
            <label className="flex min-h-10 items-center gap-2 self-end rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#62594f]"><input type="checkbox" checked={accountForm.isGroup} onChange={(event) => setAccountForm((form) => ({ ...form, isGroup: event.target.checked }))} /> حساب تجميعي (لا يقبل أرصدة مباشرة)</label>
            <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-3"><button type="submit" className={primaryButtonClass()} disabled={savingAccount}>{savingAccount ? "جارٍ الحفظ…" : "حفظ الحساب"}</button><button type="button" className={secondaryButtonClass()} onClick={() => { setFormOpen(false); setAccountForm(emptyAccountForm); }}>إلغاء</button></div>
          </form>
        ) : null}

        {editingAccount ? (
          <form onSubmit={submitAccountEdit} className="mt-4 grid gap-3 rounded-xl border border-[#e8e1d8] bg-[#faf8f5] p-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><h3 className="text-sm font-bold text-[#292724]">تعديل الحساب {editingAccount.code}</h3></div>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">اسم الحساب</span><input className={inputClass()} value={editName} onChange={(event) => setEditName(event.target.value)} required maxLength={120} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">الوصف</span><input className={inputClass()} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={500} /></label>
            <div className="flex items-end gap-2 sm:col-span-2"><button type="submit" className={primaryButtonClass()} disabled={savingKey === editingAccount.id}>{savingKey === editingAccount.id ? "حفظ…" : "حفظ التعديلات"}</button><button type="button" className={secondaryButtonClass()} onClick={() => setEditingAccount(null)}>إلغاء</button></div>
          </form>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]">
          <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">بحث في دليل الحسابات</span><input className={inputClass()} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="كود الحساب أو اسمه" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">التصنيف</span><select className={inputClass()} value={filterType} onChange={(event) => setFilterType(event.target.value as typeof filterType)}><option value="ALL">كل التصنيفات</option>{Object.entries(TYPE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        </div>
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#eee8e1]">
          <table className="w-full min-w-[760px] text-right text-sm">
            <thead className="bg-[#f6f3ee] text-xs text-[#62594f]"><tr><th className="px-3 py-3 font-semibold">الكود</th><th className="px-3 py-3 font-semibold">الحساب</th><th className="px-3 py-3 font-semibold">التصنيف</th><th className="px-3 py-3 font-semibold">الطبيعة</th><th className="px-3 py-3 font-semibold">النوع</th><th className="px-3 py-3 font-semibold">الحالة</th><th className="px-3 py-3 font-semibold">إجراء</th></tr></thead>
            <tbody className="divide-y divide-[#f0ebe5]">
              {filteredAccounts.map((account) => (
                <tr key={account.id} className={!account.isActive ? "bg-[#faf8f5] text-[#93877a]" : ""}>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums">{account.code}</td>
                  <td className="px-3 py-3"><span className="font-medium">{account.parentId ? <span className="me-2 text-[#b6a38f]">↳</span> : null}{account.name}</span>{account.isSystem ? <span className="me-2 rounded-full bg-[#f6f3ee] px-2 py-0.5 text-[10px] text-[#75695d]">نظام</span> : null}{account.parentName ? <span className="mt-1 block text-[11px] text-[#9a8c7e]">ضمن {account.parentName}</span> : null}</td>
                  <td className="px-3 py-3">{TYPE_LABELS[account.type]}</td>
                  <td className="px-3 py-3">{account.normalSide === "DEBIT" ? "مدين" : "دائن"}</td>
                  <td className="px-3 py-3">{account.isGroup ? `تجميعي (${account.childrenCount})` : "تفصيلي"}</td>
                  <td className="px-3 py-3">{account.isActive ? "نشط" : "غير نشط"}</td>
                  <td className="px-3 py-3">{canManage && !account.isSystem ? <div className="flex items-center gap-3"><button type="button" className="text-xs font-semibold text-[#75695d] underline-offset-4 hover:underline disabled:opacity-50" disabled={savingKey === account.id} onClick={() => openEditAccount(account)}>تعديل</button><button type="button" className="text-xs font-semibold text-[#75695d] underline-offset-4 hover:underline disabled:opacity-50" disabled={savingKey === account.id} onClick={() => void toggleAccount(account)}>{account.isActive ? "تعطيل" : "تفعيل"}</button></div> : <span className="text-xs text-[#a99e92]">—</span>}</td>
                </tr>
              ))}
              {filteredAccounts.length === 0 ? <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-[#8b7e70]">لا توجد حسابات تطابق البحث.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#292724]">الأرصدة الافتتاحية</h2>
            <p className="mt-1 text-xs leading-6 text-[#75695d]">أدخل رصيد كل حساب تفصيلي في جهة واحدة فقط. يجب أن يتساوى إجمالي المدين والدائن قبل الاعتماد.</p>
            <div className="mt-2 flex flex-wrap items-end gap-2 text-xs text-[#8b7e70]">
              <label className="block"><span className="mb-1 block">تاريخ سريان الأرصدة</span><input aria-label="تاريخ سريان الأرصدة" type="date" className={inputClass()} value={openingDate} disabled={!canManage || !openingIsDraft} onChange={(event) => setOpeningDate(event.target.value)} /></label>
              {canManage && openingIsDraft ? <button type="button" className={secondaryButtonClass()} disabled={savingOpeningDate} onClick={() => void saveOpeningDate()}>{savingOpeningDate ? "حفظ…" : "حفظ التاريخ"}</button> : null}
              <span className="pb-2">العملة: {setup.openingBalance.currencyCode ?? "غير محددة"}</span>
            </div>
          </div>
          <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${openingIsDraft ? "bg-[#f7f0e5] text-[#8a5a16]" : "bg-[#edf5ef] text-[#2f6b4f]"}`}>{openingIsDraft ? "مسودة" : "معتمدة"}</span>
        </div>
        {!setup.openingBalance.currencyCode ? (
          <p className="mt-4 rounded-xl border border-[#ead9bd] bg-[#fbf7ef] px-4 py-3 text-xs leading-6 text-[#8a5a16]">
            يجب تحديد عملة النشاط أولًا قبل إدخال أو اعتماد الأرصدة الافتتاحية. حدّد العملة من <Link className="font-semibold underline underline-offset-2" href="/dashboard/settings">إعدادات النشاط</Link> ثم ارجع إلى هذه الصفحة.
          </p>
        ) : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#f6f3ee] p-3"><span className="text-xs text-[#75695d]">إجمالي المدين</span><strong className="mt-1 block text-lg tabular-nums">{amount(setup.openingBalance.totalDebit)}</strong></div>
          <div className="rounded-xl bg-[#f6f3ee] p-3"><span className="text-xs text-[#75695d]">إجمالي الدائن</span><strong className="mt-1 block text-lg tabular-nums">{amount(setup.openingBalance.totalCredit)}</strong></div>
          <div className="rounded-xl bg-[#f6f3ee] p-3"><span className="text-xs text-[#75695d]">الفرق</span><strong className={`mt-1 block text-lg tabular-nums ${Math.abs(difference) < 0.005 ? "text-[#2f6b4f]" : "text-[#a33a32]"}`}>{amount(Math.abs(difference).toFixed(2))}</strong></div>
        </div>
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#eee8e1]">
          <table className="w-full min-w-[850px] text-right text-sm">
            <thead className="bg-[#f6f3ee] text-xs text-[#62594f]"><tr><th className="px-3 py-3">الحساب التفصيلي</th><th className="px-3 py-3">مدين</th><th className="px-3 py-3">دائن</th><th className="px-3 py-3">ملاحظة</th><th className="px-3 py-3">حفظ</th></tr></thead>
            <tbody className="divide-y divide-[#f0ebe5]">
              {postingAccounts.map((account) => {
                const value = openingForms[account.id] ?? { debit: account.openingDebit, credit: account.openingCredit, note: "" };
                return (
                  <tr key={account.id}>
                    <td className="whitespace-nowrap px-3 py-2.5"><span className="font-semibold">{account.code}</span><span className="me-2">{account.name}</span></td>
                    <td className="w-36 px-3 py-2.5"><input aria-label={`مدين ${account.code}`} className={inputClass()} inputMode="decimal" value={value.debit} disabled={!canManage || !openingIsDraft || !setup.openingBalance.currencyCode} onChange={(event) => updateOpeningForm(account.id, "debit", event.target.value)} /></td>
                    <td className="w-36 px-3 py-2.5"><input aria-label={`دائن ${account.code}`} className={inputClass()} inputMode="decimal" value={value.credit} disabled={!canManage || !openingIsDraft || !setup.openingBalance.currencyCode} onChange={(event) => updateOpeningForm(account.id, "credit", event.target.value)} /></td>
                    <td className="min-w-48 px-3 py-2.5"><input aria-label={`ملاحظة ${account.code}`} className={inputClass()} value={value.note} disabled={!canManage || !openingIsDraft || !setup.openingBalance.currencyCode} onChange={(event) => updateOpeningForm(account.id, "note", event.target.value)} placeholder="اختياري" /></td>
                    <td className="px-3 py-2.5">{openingIsDraft && canManage && setup.openingBalance.currencyCode ? <button type="button" className={secondaryButtonClass()} disabled={savingLineId === account.id} onClick={() => void saveOpeningLine(account.id)}>{savingLineId === account.id ? "حفظ…" : "حفظ الرصيد"}</button> : <span className="text-xs text-[#9a8c7e]">للقراءة فقط</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {openingIsDraft ? (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <p className="max-w-2xl text-xs leading-6 text-[#8b7e70]">الاعتماد نهائي ولا يمكن تعديل الأرصدة بعده. لا تعتمد إلا بعد مراجعة التاريخ والعملة والأرصدة مع مستندات النشاط.</p>
            {canManage ? <button type="button" className={primaryButtonClass()} disabled={!setup.openingBalance.currencyCode || !openingBalanced || finalizing} onClick={() => void finalizeOpening()}>{finalizing ? "جارٍ الاعتماد…" : "اعتماد الأرصدة الافتتاحية"}</button> : null}
          </div>
        ) : (
          <p className="mt-4 text-sm text-[#2f6b4f]">تم اعتماد الأرصدة الافتتاحية في {setup.openingBalance.finalizedAt ? dateFormatter.format(new Date(setup.openingBalance.finalizedAt)) : "التاريخ المسجل"}، ولا يمكن تعديلها.</p>
        )}
      </section>
    </div>
  );
}

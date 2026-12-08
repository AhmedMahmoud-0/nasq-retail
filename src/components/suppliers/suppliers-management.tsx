"use client";

import { useState, type FormEvent } from "react";
import type { SupplierFinancialSummary, SupplierListItem } from "@/modules/suppliers/suppliers";

type LedgerEntry = {
  id: string;
  entryType: "INVOICE" | "PAYMENT";
  amount: string;
  reference: string;
  note: string | null;
  occurredAt: string;
};

type SupplierDetails = {
  supplier: SupplierListItem;
  ledgerEntries: LedgerEntry[];
  ledgerEntryCount: number;
  ledgerEntriesTruncated: boolean;
};

type SupplierForm = {
  code: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  isActive: boolean;
};

const emptyForm: SupplierForm = {
  code: "",
  name: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
  isActive: true,
};

const numberFormatter = new Intl.NumberFormat("ar-EG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const dateFormatter = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });

function formatAmount(value: string) {
  return numberFormatter.format(Number(value));
}

function formatDate(value: string) {
  return dateFormatter.format(new Date(value));
}

function financialSummary(financials: SupplierFinancialSummary) {
  const balance = Number(financials.balance);
  return {
    balanceLabel: balance > 0 ? "الرصيد المستحق للمورد" : balance < 0 ? "رصيد دائن لصالح النشاط" : "الحساب متوازن",
    balanceClass: balance > 0 ? "text-[#a33a32]" : balance < 0 ? "text-[#2f6b4f]" : "text-[#75695d]",
  };
}

export function SuppliersManagement({
  initialSuppliers,
  canManage,
}: {
  initialSuppliers: SupplierListItem[];
  canManage: boolean;
}) {
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SupplierForm>(emptyForm);
  const [selected, setSelected] = useState<SupplierDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadSuppliers(nextSearch = search, nextStatus = statusFilter) {
    setLoadingList(true);
    setError("");
    try {
      const query = new URLSearchParams({
        search: nextSearch,
        includeInactive: String(nextStatus !== "active"),
        pageSize: "100",
      });
      const response = await fetch(`/api/admin/suppliers?${query.toString()}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحميل الموردين.");
      const rows = payload.data.suppliers as SupplierListItem[];
      setSuppliers(nextStatus === "inactive" ? rows.filter((supplier) => !supplier.isActive) : rows);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "حدث خطأ غير متوقع.");
    } finally {
      setLoadingList(false);
    }
  }

  async function showDetails(supplierId: string) {
    setLoadingDetails(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/suppliers/${encodeURIComponent(supplierId)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحميل سجل المورد.");
      setSelected(payload.data as SupplierDetails);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "حدث خطأ غير متوقع.");
    } finally {
      setLoadingDetails(false);
    }
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(true);
    setMessage("");
    setError("");
  }

  function openEditForm(supplier: SupplierDetails["supplier"] | SupplierListItem) {
    setEditingId(supplier.id);
    setForm({
      code: supplier.code,
      name: supplier.name,
      contactPerson: supplier.contactPerson ?? "",
      phone: supplier.phone ?? "",
      email: supplier.email ?? "",
      address: supplier.address ?? "",
      notes: supplier.notes ?? "",
      isActive: supplier.isActive,
    });
    setFormOpen(true);
    setMessage("");
    setError("");
  }

  async function submitSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError("");
    setMessage("");
    const body = {
      code: form.code,
      name: form.name,
      contactPerson: form.contactPerson || null,
      phone: form.phone || null,
      email: form.email || null,
      address: form.address || null,
      notes: form.notes || null,
      isActive: form.isActive,
    };
    try {
      const response = await fetch(
        editingId ? `/api/admin/suppliers/${encodeURIComponent(editingId)}` : "/api/admin/suppliers",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حفظ بيانات المورد.");
      setFormOpen(false);
      setMessage(editingId ? "تم تحديث بيانات المورد." : "تمت إضافة المورد بنجاح.");
      await loadSuppliers();
      const supplierId = payload.data.supplier.id as string;
      await showDetails(supplierId);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "حدث خطأ غير متوقع.");
    } finally {
      setSaving(false);
    }
  }

  const visibleSuppliers = suppliers.filter((supplier) =>
    statusFilter === "all" || (statusFilter === "active" ? supplier.isActive : !supplier.isActive),
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-[#292724]">دليل الموردين</h2>
            <p className="mt-1 text-xs text-[#75695d]">ابحث بالكود أو الاسم أو بيانات التواصل، ثم افتح المورد لمراجعة حسابه.</p>
          </div>
          {canManage ? (
            <button type="button" onClick={openCreateForm} className="min-h-10 rounded-[10px] bg-[#292724] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#403b35] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2">
              إضافة مورد
            </button>
          ) : null}
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            void loadSuppliers(search, statusFilter);
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#62594f]">بحث الموردين</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="اسم المورد أو الكود أو الهاتف أو البريد" className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#75695d]" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#62594f]">حالة المورد</span>
            <select value={statusFilter} onChange={(event) => {
              const next = event.target.value as typeof statusFilter;
              setStatusFilter(next);
              void loadSuppliers(search, next);
            }} className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#75695d]">
              <option value="all">كل الحالات</option>
              <option value="active">نشط</option>
              <option value="inactive">غير نشط</option>
            </select>
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={loadingList} className="min-h-11 w-full rounded-[10px] border border-[#b6a38f] px-5 text-sm font-semibold text-[#292724] transition hover:bg-[#f6f3ee] disabled:opacity-60 sm:w-auto">
              {loadingList ? "جارٍ البحث..." : "بحث"}
            </button>
          </div>
        </form>
      </section>

      {message ? <p role="status" className="rounded-[10px] border border-[#2f6b4f]/20 bg-[#2f6b4f]/10 px-4 py-3 text-sm text-[#2f6b4f]">{message}</p> : null}
      {error ? <p role="alert" className="rounded-[10px] border border-[#a33a32]/20 bg-[#a33a32]/10 px-4 py-3 text-sm text-[#a33a32]">{error}</p> : null}

      {formOpen ? (
        <section className="rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#292724]">{editingId ? "تعديل بيانات المورد" : "إضافة مورد جديد"}</h2>
              <p className="mt-1 text-xs text-[#75695d]">بيانات التواصل والحالة، دون إنشاء فواتير شراء من هذه الشاشة.</p>
            </div>
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-[8px] border border-[#e8e1d8] px-3 py-2 text-xs text-[#62594f]">إغلاق</button>
          </div>
          <form onSubmit={(event) => void submitSupplier(event)} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">كود المورد *</span><input required minLength={2} maxLength={30} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))} dir="ltr" className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-left text-sm outline-none focus:border-[#75695d]" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">اسم المورد *</span><input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm outline-none focus:border-[#75695d]" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">مسؤول التواصل</span><input maxLength={100} value={form.contactPerson} onChange={(event) => setForm((current) => ({ ...current, contactPerson: event.target.value }))} className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm outline-none focus:border-[#75695d]" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">رقم الهاتف</span><input maxLength={30} value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} dir="ltr" className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-left text-sm outline-none focus:border-[#75695d]" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">البريد الإلكتروني</span><input type="email" maxLength={254} value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} dir="ltr" className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-left text-sm outline-none focus:border-[#75695d]" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">العنوان</span><input maxLength={300} value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm outline-none focus:border-[#75695d]" /></label>
            <label className="block sm:col-span-2 xl:col-span-3"><span className="mb-1.5 block text-xs font-medium text-[#62594f]">ملاحظات</span><textarea rows={3} maxLength={500} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} className="w-full rounded-[10px] border border-[#e8e1d8] px-3 py-2.5 text-sm outline-none focus:border-[#75695d]" /></label>
            <label className="flex min-h-11 items-center gap-2 text-sm text-[#62594f]"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} className="size-4 accent-[#292724]" /> المورد نشط</label>
            <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3"><button type="submit" disabled={saving} className="min-h-11 rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white disabled:opacity-60">{saving ? "جارٍ الحفظ..." : editingId ? "حفظ التعديلات" : "حفظ المورد"}</button><button type="button" onClick={() => setFormOpen(false)} className="min-h-11 rounded-[10px] border border-[#e8e1d8] px-5 text-sm text-[#62594f]">إلغاء</button></div>
          </form>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-[#e8e1d8] px-5 py-4">
          <div><h2 className="font-semibold text-[#292724]">قائمة الموردين</h2><p className="mt-1 text-xs text-[#75695d]">{visibleSuppliers.length} مورد معروض</p></div>
          {loadingList ? <span className="text-xs text-[#75695d]">جارٍ التحديث...</span> : null}
        </div>
        {visibleSuppliers.length === 0 ? (
          <div className="p-8 text-center"><p className="font-semibold text-[#292724]">لا توجد نتائج</p><p className="mt-1 text-sm text-[#75695d]">أضف موردًا جديدًا أو غيّر كلمات البحث وحالة العرض.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-right text-sm">
              <thead className="bg-[#f6f3ee] text-xs text-[#75695d]"><tr><th className="px-5 py-3">المورد</th><th className="px-5 py-3">التواصل</th><th className="px-5 py-3">عدد الفواتير</th><th className="px-5 py-3">إجمالي المدفوع</th><th className="px-5 py-3">الرصيد</th><th className="px-5 py-3">الحالة</th><th className="px-5 py-3">الإجراءات</th></tr></thead>
              <tbody className="divide-y divide-[#e8e1d8]">
                {visibleSuppliers.map((supplier) => (
                  <tr key={supplier.id}>
                    <td className="px-5 py-4"><p className="font-semibold text-[#292724]">{supplier.name}</p><p className="mt-1 text-xs text-[#75695d]" dir="ltr">{supplier.code}</p></td>
                    <td className="px-5 py-4"><p dir="ltr" className="text-left text-xs text-[#292724]">{supplier.phone ?? "—"}</p><p dir="ltr" className="mt-1 text-left text-xs text-[#75695d]">{supplier.email ?? "—"}</p></td>
                    <td className="px-5 py-4 tabular-nums">{supplier.financials.invoiceCount}</td>
                    <td className="px-5 py-4 tabular-nums">{formatAmount(supplier.financials.totalPaid)}</td>
                    <td className="px-5 py-4 tabular-nums font-semibold">{formatAmount(supplier.financials.balance)}</td>
                    <td className="px-5 py-4"><span className={supplier.isActive ? "text-[#2f6b4f]" : "text-[#a33a32]"}>{supplier.isActive ? "نشط" : "غير نشط"}</span></td>
                    <td className="px-5 py-4"><div className="flex items-center gap-2"><button type="button" onClick={() => void showDetails(supplier.id)} className="rounded-[8px] border border-[#e8e1d8] px-3 py-2 text-xs font-medium text-[#292724] hover:bg-[#f6f3ee]">عرض الحساب</button>{canManage ? <button type="button" onClick={() => openEditForm(supplier)} className="rounded-[8px] border border-[#e8e1d8] px-3 py-2 text-xs text-[#62594f] hover:bg-[#f6f3ee]">تعديل</button> : null}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {loadingDetails ? <div className="rounded-xl border border-[#e8e1d8] bg-white p-5 text-sm text-[#75695d]">جارٍ تحميل سجل المورد...</div> : null}
      {selected ? (
        <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e8e1d8] px-5 py-4 sm:px-6">
            <div><p className="text-xs text-[#8a7969]">كشف حساب المورد</p><h2 className="mt-1 text-lg font-bold text-[#292724]">{selected.supplier.name}</h2><p className="mt-1 text-xs text-[#75695d]" dir="ltr">{selected.supplier.code}</p></div>
            <div className="flex items-center gap-2">{canManage ? <button type="button" onClick={() => openEditForm(selected.supplier)} className="rounded-[8px] border border-[#e8e1d8] px-3 py-2 text-xs text-[#292724]">تعديل البيانات</button> : null}<button type="button" onClick={() => setSelected(null)} className="rounded-[8px] border border-[#e8e1d8] px-3 py-2 text-xs text-[#62594f]">إغلاق الكشف</button></div>
          </div>
          <div className="grid gap-3 border-b border-[#e8e1d8] p-5 sm:grid-cols-3 sm:px-6">
            <article className="rounded-[10px] bg-[#f6f3ee] p-4"><p className="text-xs text-[#75695d]">إجمالي الفواتير</p><p className="mt-2 text-xl font-bold tabular-nums">{formatAmount(selected.supplier.financials.totalInvoices)}</p><p className="mt-1 text-xs text-[#75695d]">{selected.supplier.financials.invoiceCount} فاتورة مسجلة</p></article>
            <article className="rounded-[10px] bg-[#f6f3ee] p-4"><p className="text-xs text-[#75695d]">إجمالي المدفوعات</p><p className="mt-2 text-xl font-bold tabular-nums text-[#2f6b4f]">{formatAmount(selected.supplier.financials.totalPaid)}</p><p className="mt-1 text-xs text-[#75695d]">{selected.supplier.financials.paymentCount} دفعة مسجلة</p></article>
            <article className="rounded-[10px] bg-[#f6f3ee] p-4"><p className="text-xs text-[#75695d]">{financialSummary(selected.supplier.financials).balanceLabel}</p><p className={`mt-2 text-xl font-bold tabular-nums ${financialSummary(selected.supplier.financials).balanceClass}`}>{formatAmount(selected.supplier.financials.balance)}</p></article>
          </div>
          <div className="border-b border-[#e8e1d8] px-5 py-4 sm:px-6"><h3 className="font-semibold text-[#292724]">بيانات التواصل</h3><div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-3"><p><span className="text-xs text-[#75695d]">مسؤول التواصل: </span>{selected.supplier.contactPerson ?? "—"}</p><p><span className="text-xs text-[#75695d]">الهاتف: </span><span dir="ltr">{selected.supplier.phone ?? "—"}</span></p><p><span className="text-xs text-[#75695d]">البريد: </span><span dir="ltr">{selected.supplier.email ?? "—"}</span></p><p className="sm:col-span-2 xl:col-span-3"><span className="text-xs text-[#75695d]">العنوان: </span>{selected.supplier.address ?? "—"}</p></div></div>
          <div className="px-5 py-4 sm:px-6"><h3 className="font-semibold text-[#292724]">سجل الفواتير والمدفوعات</h3>
            {selected.ledgerEntries.length === 0 ? <div className="mt-3 rounded-[10px] border border-dashed border-[#d8cec2] bg-[#faf8f5] p-5 text-center"><p className="text-sm font-medium text-[#292724]">لا توجد حركات مالية مسجلة لهذا المورد</p><p className="mt-1 text-xs leading-6 text-[#75695d]">سيظهر سجل فواتير الشراء والمدفوعات هنا عند تنفيذ عمليات الشراء في التحديث 3.4. لا تُنشأ فواتير أو حركات مخزون من شاشة الموردين.</p></div> : (
              <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[640px] text-right text-sm"><thead className="bg-[#f6f3ee] text-xs text-[#75695d]"><tr><th className="px-4 py-3">النوع</th><th className="px-4 py-3">المرجع</th><th className="px-4 py-3">التاريخ</th><th className="px-4 py-3">القيمة</th><th className="px-4 py-3">ملاحظات</th></tr></thead><tbody className="divide-y divide-[#e8e1d8]">{selected.ledgerEntries.map((entry) => <tr key={entry.id}><td className="px-4 py-3"><span className={entry.entryType === "INVOICE" ? "text-[#a33a32]" : "text-[#2f6b4f]"}>{entry.entryType === "INVOICE" ? "فاتورة" : "دفعة"}</span></td><td className="px-4 py-3" dir="ltr">{entry.reference}</td><td className="px-4 py-3">{formatDate(entry.occurredAt)}</td><td className="px-4 py-3 font-semibold tabular-nums">{formatAmount(entry.amount)}</td><td className="px-4 py-3 text-xs text-[#75695d]">{entry.note ?? "—"}</td></tr>)}</tbody></table></div>
            )}
            {selected.ledgerEntriesTruncated ? <p className="mt-3 text-xs text-[#75695d]">يعرض الكشف أحدث 200 حركة من أصل {selected.ledgerEntryCount} حركة؛ الرصيد محسوب على كامل السجل.</p> : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

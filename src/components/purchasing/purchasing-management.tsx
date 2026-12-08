"use client";

import { useMemo, useState, type FormEvent } from "react";

type SupplierOption = { id: string; code: string; name: string };
type CashAccountOption = { id: string; code: string; name: string; type: "CASH" | "BANK"; isDefault: boolean; balance: string };
type PaymentMethodOption = { id: string; code: string; name: string; requiresReference: boolean };
type VariantOption = { id: string; sku: string; productName: string; attributes: string[]; label: string };
type PurchaseStatus = "DRAFT" | "APPROVED" | "PARTIALLY_RECEIVED" | "RECEIVED";
type InvoiceRow = {
  id: string; number: string; supplierInvoiceNumber: string | null;
  supplier: SupplierOption; status: PurchaseStatus; invoiceDate: string; currencyCode: string | null;
  subtotal: string; lineDiscountTotal: string; discountAmount: string; expensesAmount: string;
  total: string; paid: string; remaining: string; itemCount: number; receiptCount: number; paymentCount: number;
};
type InvoiceItem = {
  id: string; variantId: string; productName: string; sku: string; attributes: string[];
  quantity: string; receivedQuantity: string; remainingQuantity: string; unitCost: string; landedUnitCost: string | null;
  discountAmount: string; subtotal: string; total: string;
};
type InvoiceDetails = {
  invoice: InvoiceRow & {
    warehouse: { id: string; code: string; name: string }; notes: string | null;
    creatorName: string; approverName: string | null; approvedAt: string | null;
    createdAt: string; updatedAt: string; items: InvoiceItem[];
    receipts: Array<{ id: string; number: string; notes: string | null; receivedAt: string; actorName: string; items: Array<{ id: string; productName: string; sku: string; quantity: string; unitCostAtReceipt: string | null }> }>;
    payments: Array<{ id: string; amount: string; method: string; paymentMethodName: string | null; reference: string | null; notes: string | null; paidAt: string; actorName: string; cashAccountName: string | null; journalEntryNumber: string | null }>;
  };
};
type DraftItem = { variantId: string; quantity: string; unitCost: string; discountAmount: string };

const moneyFormatter = new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });
function money(value: string, currencyCode: string | null) {
  const label = currencyCode === "EGP" ? "ج.م" : currencyCode ?? "العملة غير محددة";
  return `${moneyFormatter.format(Number(value))} ${label}`;
}
function date(value: string) { return dateFormatter.format(new Date(value)); }
function subtractMoney(base: string, change: string) {
  const cents = (value: string) => {
    const [whole = "0", fraction = ""] = value.split(".");
    return BigInt(whole || "0") * BigInt(100) + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  };
  const result = cents(base) - cents(change);
  return `${result / BigInt(100)}.${(result % BigInt(100)).toString().padStart(2, "0")}`;
}
function statusLabel(status: PurchaseStatus) {
  return status === "DRAFT" ? "مسودة" : status === "APPROVED" ? "معتمدة" : status === "PARTIALLY_RECEIVED" ? "استلام جزئي" : "مستلمة بالكامل";
}
function statusStyle(status: PurchaseStatus) {
  return status === "DRAFT" ? "bg-[#e8e1d8] text-[#62594f]" : status === "RECEIVED" ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : status === "PARTIALLY_RECEIVED" ? "bg-[#8a5a16]/10 text-[#8a5a16]" : "bg-[#315e83]/10 text-[#315e83]";
}

const emptyItem = (): DraftItem => ({ variantId: "", quantity: "1.000", unitCost: "0.00", discountAmount: "0.00" });

export function PurchasingManagement({
  initialInvoices, suppliers, variants, currencyCode, cashAccounts, paymentMethods, canManage,
}: {
  initialInvoices: InvoiceRow[]; suppliers: SupplierOption[]; variants: VariantOption[]; currencyCode: string | null;
  cashAccounts: CashAccountOption[]; paymentMethods: PaymentMethodOption[]; canManage: boolean;
}) {
  const [invoices, setInvoices] = useState(initialInvoices);
  const [cashAccountOptions, setCashAccountOptions] = useState(cashAccounts);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState("");
  const [invoiceDiscount, setInvoiceDiscount] = useState("0.00");
  const [expenses, setExpenses] = useState("0.00");
  const [notes, setNotes] = useState("");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([emptyItem()]);
  const [availableVariants, setAvailableVariants] = useState(variants);
  const [variantSearch, setVariantSearch] = useState("");
  const [selected, setSelected] = useState<InvoiceDetails | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(paymentMethods.find((method) => method.code === "CASH")?.code ?? paymentMethods[0]?.code ?? "CASH");
  const [paymentCashAccountId, setPaymentCashAccountId] = useState(cashAccountOptions.find((account) => account.isDefault)?.id ?? cashAccountOptions[0]?.id ?? "");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [receiptQuantities, setReceiptQuantities] = useState<Record<string, string>>({});
  const [receiptNotes, setReceiptNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const selectedPaymentCashAccount = cashAccountOptions.find((account) => account.id === paymentCashAccountId) ?? null;
  const paymentExceedsCashBalance = Number(paymentAmount) > Number(selectedPaymentCashAccount?.balance ?? 0);

  const draftTotals = useMemo(() => {
    const subtotal = draftItems.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitCost) || 0), 0);
    const lineDiscounts = draftItems.reduce((sum, item) => sum + Math.max(0, Number(item.discountAmount) || 0), 0);
    const total = Math.max(0, subtotal - lineDiscounts - (Number(invoiceDiscount) || 0) + (Number(expenses) || 0));
    return { subtotal, lineDiscounts, total };
  }, [draftItems, invoiceDiscount, expenses]);

  async function loadInvoices(nextSearch = search) {
    const response = await fetch(`/api/admin/purchasing?search=${encodeURIComponent(nextSearch)}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحميل فواتير الشراء.");
    setInvoices(payload.data.invoices as InvoiceRow[]);
  }

  async function searchPurchasingVariants() {
    await runAction(async () => {
      const response = await fetch(`/api/admin/purchasing/catalog?search=${encodeURIComponent(variantSearch)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر البحث عن الأصناف.");
      const found = payload.data.variants as VariantOption[];
      setAvailableVariants((current) => {
        const merged = new Map(current.map((variant) => [variant.id, variant]));
        for (const variant of found) merged.set(variant.id, variant);
        return Array.from(merged.values());
      });
      if (found.length === 0) throw new Error("لا توجد أصناف مطابقة لبحثك.");
    }, "تم تحديث قائمة الأصناف المتاحة.");
  }

  async function loadDetails(invoiceId: string) {
    const response = await fetch(`/api/admin/purchasing/${encodeURIComponent(invoiceId)}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحميل تفاصيل الفاتورة.");
    const details = payload.data as InvoiceDetails;
    setSelected(details);
    setReceiptQuantities(Object.fromEntries(details.invoice.items.map((item) => [item.id, item.remainingQuantity])));
    setPaymentAmount(details.invoice.remaining);
  }

  async function runAction(action: () => Promise<void>, successMessage: string) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); setMessage(successMessage); }
    catch (actionError) { setError(actionError instanceof Error ? actionError.message : "حدث خطأ غير متوقع."); }
    finally { setBusy(false); }
  }

  async function createInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    if (draftItems.some((item) => !item.variantId)) { setError("حدد المتغير لكل بند في الفاتورة."); return; }
    await runAction(async () => {
      const response = await fetch("/api/admin/purchasing", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ supplierId, invoiceDate, supplierInvoiceNumber: supplierInvoiceNumber || null, notes: notes || null,
          discountAmount: invoiceDiscount || "0", expensesAmount: expenses || "0", items: draftItems }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر إنشاء فاتورة الشراء.");
      setShowCreate(false); setDraftItems([emptyItem()]); setSupplierInvoiceNumber(""); setInvoiceDiscount("0.00"); setExpenses("0.00"); setNotes("");
      await loadInvoices(); await loadDetails(payload.data.invoice.id);
    }, "تم إنشاء مسودة فاتورة الشراء. راجعها ثم اعتمدها لترحيل التزام المورد.");
  }

  async function approveInvoice() {
    if (!selected) return;
    await runAction(async () => {
      const response = await fetch(`/api/admin/purchasing/${selected.invoice.id}/approve`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر اعتماد الفاتورة.");
      await loadDetails(selected.invoice.id); await loadInvoices();
    }, "تم اعتماد الفاتورة وترحيلها إلى حساب المورد.");
  }

  async function addPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    await runAction(async () => {
      const response = await fetch(`/api/admin/purchasing/${selected.invoice.id}/payments`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: paymentAmount, method: paymentMethod, cashAccountId: paymentCashAccountId, reference: paymentReference || null, notes: paymentNotes || null, paidAt: new Date().toISOString() }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تسجيل الدفعة.");
      setCashAccountOptions((current) => current.map((account) => account.id === paymentCashAccountId
        ? { ...account, balance: subtractMoney(account.balance, paymentAmount) }
        : account));
      setPaymentReference(""); setPaymentNotes(""); await loadDetails(selected.invoice.id); await loadInvoices();
    }, "تم تسجيل الدفعة وتحديث رصيد المورد.");
  }

  async function receiveGoods(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    const items = selected.invoice.items.filter((item) => Number(receiptQuantities[item.id] ?? 0) > 0)
      .map((item) => ({ invoiceItemId: item.id, quantity: receiptQuantities[item.id] }));
    if (!items.length) { setError("أدخل كمية واحدة على الأقل للاستلام."); return; }
    await runAction(async () => {
      const response = await fetch(`/api/admin/purchasing/${selected.invoice.id}/receipts`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: receiptNotes || null, receivedAt: new Date().toISOString(), items }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تسجيل الاستلام.");
      setReceiptNotes(""); await loadDetails(selected.invoice.id); await loadInvoices();
    }, "تم تسجيل الاستلام وتحديث أرصدة المخزون وسجل الحركات.");
  }

  return (
    <div className="space-y-5" dir="rtl">
      <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div><h2 className="text-base font-bold text-[#292724]">فواتير الشراء</h2><p className="mt-1 text-xs text-[#75695d]">إنشاء الفواتير واعتمادها، ثم تسجيل الاستلام والمدفوعات الجزئية.</p></div>
          {canManage ? <button type="button" onClick={() => { setShowCreate((value) => !value); setSelected(null); setError(""); }} className="min-h-10 rounded-[10px] bg-[#292724] px-4 py-2.5 text-sm font-semibold text-white">{showCreate ? "إغلاق نموذج الفاتورة" : "+ فاتورة شراء جديدة"}</button> : null}
        </div>
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void runAction(() => loadInvoices(), "تم تحديث قائمة الفواتير."); }}>
          <label className="flex-1"><span className="mb-1 block text-xs font-medium text-[#62594f]">البحث في الفواتير</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="رقم الفاتورة أو المورد" className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm" /></label>
          <button type="submit" disabled={busy} className="mt-auto min-h-11 rounded-[10px] border border-[#b6a38f] px-5 text-sm font-semibold">بحث</button>
        </form>
      </section>

      {message ? <p role="status" className="rounded-[10px] border border-[#2f6b4f]/20 bg-[#2f6b4f]/10 px-4 py-3 text-sm text-[#2f6b4f]">{message}</p> : null}
      {error ? <p role="alert" className="rounded-[10px] border border-[#a33a32]/20 bg-[#a33a32]/10 px-4 py-3 text-sm text-[#a33a32]">{error}</p> : null}

      {showCreate ? (
        <form onSubmit={createInvoice} className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
          <h3 className="font-bold text-[#292724]">إنشاء فاتورة شراء – مسودة</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label><span className="mb-1 block text-xs font-medium">المورد *</span><select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)} className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm"><option value="">اختر المورد</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name} – {supplier.code}</option>)}</select></label>
            <label><span className="mb-1 block text-xs font-medium">تاريخ الفاتورة *</span><input required type="date" value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm" /></label>
            <label><span className="mb-1 block text-xs font-medium">رقم فاتورة المورد</span><input value={supplierInvoiceNumber} onChange={(event) => setSupplierInvoiceNumber(event.target.value)} className="min-h-11 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm" /></label>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex-1"><span className="mb-1 block text-xs font-medium">بحث عن صنف بالاسم أو SKU أو الباركود</span><input value={variantSearch} onChange={(event) => setVariantSearch(event.target.value)} placeholder="اكتب اسم المنتج أو كود المتغير" className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm" /></label>
            <button type="button" onClick={() => void searchPurchasingVariants()} disabled={busy} className="mt-auto min-h-10 rounded-[10px] border border-[#b6a38f] px-4 text-sm">بحث الأصناف</button>
          </div>
          <div className="space-y-3">
            {draftItems.map((item, index) => <div key={index} className="grid gap-2 rounded-lg border border-[#e8e1d8] p-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,2fr)_1fr_1fr_1fr_auto]">
              <label><span className="mb-1 block text-xs font-medium">الصنف / المتغير {index + 1} *</span><select required value={item.variantId} onChange={(event) => setDraftItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, variantId: event.target.value } : row))} className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-2 text-sm"><option value="">اختر المتغير</option>{availableVariants.map((variant) => <option key={variant.id} value={variant.id}>{variant.label}</option>)}</select></label>
              <label><span className="mb-1 block text-xs font-medium">الكمية *</span><input required type="number" min="0.001" step="0.001" value={item.quantity} onChange={(event) => setDraftItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: event.target.value } : row))} className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-2 text-sm" /></label>
              <label><span className="mb-1 block text-xs font-medium">تكلفة الوحدة *</span><input required type="number" min="0" step="0.01" value={item.unitCost} onChange={(event) => setDraftItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, unitCost: event.target.value } : row))} className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-2 text-sm" /></label>
              <label><span className="mb-1 block text-xs font-medium">خصم البند</span><input type="number" min="0" step="0.01" value={item.discountAmount} onChange={(event) => setDraftItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, discountAmount: event.target.value } : row))} className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-2 text-sm" /></label>
              <button type="button" disabled={draftItems.length === 1} onClick={() => setDraftItems((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="self-end rounded-[10px] border border-[#a33a32]/30 px-3 py-2 text-xs text-[#a33a32] disabled:opacity-40">حذف البند</button>
            </div>)}
            <button type="button" onClick={() => setDraftItems((current) => [...current, emptyItem()])} className="rounded-[10px] border border-[#b6a38f] px-3 py-2 text-sm">+ إضافة بند</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className="mb-1 block text-xs font-medium">خصم الفاتورة</span><input type="number" min="0" step="0.01" value={invoiceDiscount} onChange={(event) => setInvoiceDiscount(event.target.value)} className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm" /></label>
            <label><span className="mb-1 block text-xs font-medium">مصاريف الفاتورة</span><input type="number" min="0" step="0.01" value={expenses} onChange={(event) => setExpenses(event.target.value)} className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm" /></label>
            <label><span className="mb-1 block text-xs font-medium">ملاحظات</span><input value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm" /></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#f6f3ee] p-3 text-sm"><span>الإجمالي قبل الخصم: <b>{money(draftTotals.subtotal.toFixed(2), currencyCode)}</b></span><span>خصم البنود: <b>{money(draftTotals.lineDiscounts.toFixed(2), currencyCode)}</b></span><span>الإجمالي التقديري: <b className="text-[#292724]">{money(draftTotals.total.toFixed(2), currencyCode)}</b></span></div>
          <p className="text-xs leading-6 text-[#75695d]">إنشاء الفاتورة يحفظها كمسودة ولا يغيّر المخزون أو رصيد المورد. التأثير المالي يحدث عند الاعتماد، وزيادة المخزون عند الاستلام الفعلي.</p>
          <button type="submit" disabled={busy || !currencyCode || !suppliers.length || !variants.length} className="min-h-11 rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "جارٍ الحفظ..." : "حفظ مسودة الفاتورة"}</button>
        </form>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
        <div className="overflow-x-auto"><table className="w-full min-w-[880px] text-right text-sm">
          <thead className="bg-[#f6f3ee] text-xs text-[#62594f]"><tr><th className="px-4 py-3">رقم الفاتورة</th><th className="px-4 py-3">المورد</th><th className="px-4 py-3">التاريخ</th><th className="px-4 py-3">الإجمالي</th><th className="px-4 py-3">المدفوع</th><th className="px-4 py-3">المتبقي</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">إجراء</th></tr></thead>
          <tbody className="divide-y divide-[#eee8e1]">{invoices.map((invoice) => <tr key={invoice.id} className="hover:bg-[#faf8f5]"><td className="px-4 py-3 font-semibold">{invoice.number}<span className="mt-1 block text-[10px] font-normal text-[#8b7e70]">{invoice.currencyCode ?? "عملة تاريخية غير محددة"}</span></td><td className="px-4 py-3">{invoice.supplier.name}</td><td className="px-4 py-3">{date(invoice.invoiceDate)}</td><td className="px-4 py-3">{money(invoice.total, invoice.currencyCode)}</td><td className="px-4 py-3">{money(invoice.paid, invoice.currencyCode)}</td><td className="px-4 py-3">{money(invoice.remaining, invoice.currencyCode)}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(invoice.status)}`}>{statusLabel(invoice.status)}</span></td><td className="px-4 py-3"><button type="button" onClick={() => void runAction(() => loadDetails(invoice.id), "تم تحميل تفاصيل الفاتورة.")} className="rounded-[8px] border border-[#b6a38f] px-3 py-2 text-xs font-semibold">التفاصيل</button></td></tr>)}
          {invoices.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-[#75695d]">لا توجد فواتير شراء مسجلة.</td></tr> : null}</tbody>
        </table></div>
      </section>

      {selected ? <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-[#8a7969]">تفاصيل الفاتورة</p><h3 className="mt-1 text-lg font-bold">{selected.invoice.number}</h3><p className="mt-1 text-sm text-[#75695d]">{selected.invoice.supplier.name} · {date(selected.invoice.invoiceDate)} · {selected.invoice.warehouse.name} · {selected.invoice.currencyCode ?? "عملة تاريخية غير محددة"}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${statusStyle(selected.invoice.status)}`}>{statusLabel(selected.invoice.status)}</span><button type="button" onClick={() => setSelected(null)} className="rounded-[8px] border border-[#e8e1d8] px-3 py-2 text-xs">إغلاق</button></div></div>
        <div className="grid gap-2 sm:grid-cols-3"><div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">إجمالي الفاتورة</p><p className="mt-1 font-bold">{money(selected.invoice.total, selected.invoice.currencyCode)}</p></div><div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">المدفوع</p><p className="mt-1 font-bold">{money(selected.invoice.paid, selected.invoice.currencyCode)}</p></div><div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">المتبقي</p><p className="mt-1 font-bold">{money(selected.invoice.remaining, selected.invoice.currencyCode)}</p></div></div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-lg border border-[#e8e1d8] p-3 text-xs text-[#62594f]"><span>قبل الخصومات: <b>{money(selected.invoice.subtotal, selected.invoice.currencyCode)}</b></span><span>خصم البنود: <b>{money(selected.invoice.lineDiscountTotal, selected.invoice.currencyCode)}</b></span><span>خصم الفاتورة: <b>{money(selected.invoice.discountAmount, selected.invoice.currencyCode)}</b></span><span>المصاريف: <b>{money(selected.invoice.expensesAmount, selected.invoice.currencyCode)}</b></span></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-right text-sm"><thead className="bg-[#f6f3ee] text-xs"><tr><th className="p-3">الصنف</th><th className="p-3">SKU</th><th className="p-3">الكمية</th><th className="p-3">المستلم</th><th className="p-3">المتبقي</th><th className="p-3">تكلفة الشراء / الوحدة</th><th className="p-3">التكلفة الواصلة / الوحدة</th><th className="p-3">الإجمالي</th></tr></thead><tbody className="divide-y divide-[#eee8e1]">{selected.invoice.items.map((item) => <tr key={item.id}><td className="p-3">{item.productName}{item.attributes.length ? <span className="mt-1 block text-xs text-[#75695d]">{item.attributes.join(" / ")}</span> : null}</td><td className="p-3">{item.sku}</td><td className="p-3">{item.quantity}</td><td className="p-3">{item.receivedQuantity}</td><td className="p-3">{item.remainingQuantity}</td><td className="p-3">{money(item.unitCost, selected.invoice.currencyCode)}</td><td className="p-3">{item.landedUnitCost === null ? "—" : money(item.landedUnitCost, selected.invoice.currencyCode)}</td><td className="p-3">{money(item.total, selected.invoice.currencyCode)}</td></tr>)}</tbody></table></div>
        <p className="text-xs leading-6 text-[#75695d]">التكلفة الواصلة للوحدة تشمل خصم الصنف ونصيبه من خصم الفاتورة والمصاريف الإضافية. يتم اعتمادها لتقييم المخزون عند تسجيل الاستلام الفعلي.</p>

        {canManage ? <div className="grid gap-4 lg:grid-cols-3">
          {selected.invoice.status === "DRAFT" && !selected.invoice.currencyCode ? <div role="alert" className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-xs leading-6 text-[#8a5a16]">هذه فاتورة تاريخية أُنشئت قبل حفظ عملة الفاتورة. لا يمكن اعتمادها آليًا؛ أعد إدخالها بعملة النشاط الحالية أو سوِّها ضمن الأرصدة الافتتاحية.</div> : null}
          {selected.invoice.status !== "DRAFT" && !selected.invoice.currencyCode && selected.invoice.status !== "RECEIVED" ? <div role="alert" className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-xs leading-6 text-[#8a5a16]">هذه فاتورة تاريخية لا تحتوي على عملة محفوظة ولم يُنشأ لها قيد فاتورة موثوق. أوقفنا استلام كميات إضافية حتى تسوية رصيدها ضمن إجراءات الانتقال المحاسبي.</div> : null}
          {selected.invoice.status === "DRAFT" && selected.invoice.currencyCode ? <div className="rounded-lg border border-[#e8e1d8] p-4"><h4 className="font-bold">اعتماد الفاتورة</h4><p className="my-2 text-xs leading-6 text-[#75695d]">سيتم ترحيل إجمالي الفاتورة إلى حساب المورد. لا يتغير المخزون إلا عند تسجيل الاستلام.</p><button type="button" disabled={busy} onClick={() => void approveInvoice()} className="min-h-10 rounded-[9px] bg-[#292724] px-4 text-sm font-semibold text-white">اعتماد الفاتورة</button></div> : null}
          {selected.invoice.status !== "DRAFT" && Number(selected.invoice.remaining) > 0 ? cashAccountOptions.length && paymentMethods.length ? <form onSubmit={addPayment} className="space-y-2 rounded-lg border border-[#e8e1d8] p-4"><h4 className="font-bold">تسجيل دفعة</h4><label className="block text-xs">مبلغ الدفعة<input required type="number" min="0.01" max={selected.invoice.remaining} step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className="mt-1 min-h-10 w-full rounded-[9px] border border-[#e8e1d8] px-3 text-sm" /><span className="mt-1 block text-[11px] text-[#75695d]">الرصيد الحالي للحساب: {selectedPaymentCashAccount ? money(selectedPaymentCashAccount.balance, currencyCode) : "—"}</span></label><label className="block text-xs">حساب الصرف<select aria-label="حساب الصرف" required value={paymentCashAccountId} onChange={(event) => setPaymentCashAccountId(event.target.value)} className="mt-1 min-h-10 w-full rounded-[9px] border border-[#e8e1d8] px-3 text-sm">{cashAccountOptions.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.type === "CASH" ? "خزينة" : "بنك"} · الرصيد {money(account.balance, currencyCode)}</option>)}</select></label><label className="block text-xs">طريقة الدفع<select aria-label="طريقة الدفع" required value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="mt-1 min-h-10 w-full rounded-[9px] border border-[#e8e1d8] px-3 text-sm">{paymentMethods.map((method) => <option key={method.id} value={method.code}>{method.name}</option>)}</select></label><label className="block text-xs">مرجع الدفع{paymentMethods.find((method) => method.code === paymentMethod)?.requiresReference ? " *" : ""}<input required={paymentMethods.find((method) => method.code === paymentMethod)?.requiresReference ?? false} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className="mt-1 min-h-10 w-full rounded-[9px] border border-[#e8e1d8] px-3 text-sm" /></label><label className="block text-xs">ملاحظات<input value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} className="mt-1 min-h-10 w-full rounded-[9px] border border-[#e8e1d8] px-3 text-sm" /></label>{paymentExceedsCashBalance ? <p role="alert" className="text-xs text-[#a33a32]">رصيد حساب الصرف غير كافٍ لهذه الدفعة.</p> : null}<button disabled={busy || paymentExceedsCashBalance || !paymentCashAccountId} className="min-h-10 rounded-[9px] bg-[#292724] px-4 text-sm font-semibold text-white disabled:opacity-50">تسجيل الدفعة</button></form> : <div role="alert" className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-xs leading-6 text-[#8a5a16]">لا يمكن تسجيل الدفعة قبل تهيئة حساب خزينة أو بنك وطريقة دفع نشطة من الإدارة المالية.</div> : null}
          {(selected.invoice.status === "APPROVED" || selected.invoice.status === "PARTIALLY_RECEIVED") && selected.invoice.currencyCode ? <form onSubmit={receiveGoods} className="space-y-2 rounded-lg border border-[#e8e1d8] p-4"><h4 className="font-bold">استلام البضاعة</h4><p className="text-xs text-[#75695d]">أدخل الكمية المستلمة الآن لكل بند. يمكنك تسجيل أكثر من مستند استلام.</p>{selected.invoice.items.filter((item) => Number(item.remainingQuantity) > 0).map((item) => <label key={item.id} className="block text-xs"><span>{item.sku} · متبقي {item.remainingQuantity}</span><input aria-label={`كمية الاستلام - ${item.sku}`} type="number" min="0" max={item.remainingQuantity} step="0.001" value={receiptQuantities[item.id] ?? "0"} onChange={(event) => setReceiptQuantities((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1 min-h-10 w-full rounded-[9px] border border-[#e8e1d8] px-3 text-sm" /></label>)}<label className="block text-xs">ملاحظات الاستلام<input value={receiptNotes} onChange={(event) => setReceiptNotes(event.target.value)} className="mt-1 min-h-10 w-full rounded-[9px] border border-[#e8e1d8] px-3 text-sm" /></label><button disabled={busy} className="min-h-10 rounded-[9px] bg-[#292724] px-4 text-sm font-semibold text-white">تسجيل الاستلام</button></form> : null}
        </div> : null}

        <div className="grid gap-4 md:grid-cols-2"><div><h4 className="mb-2 font-bold">سجل الاستلام</h4>{selected.invoice.receipts.length ? selected.invoice.receipts.map((receipt) => <div key={receipt.id} className="mb-2 rounded-lg bg-[#f6f3ee] p-3 text-xs"><b>{receipt.number}</b> · {date(receipt.receivedAt)} · {receipt.actorName}<p className="mt-1">{receipt.items.map((item) => `${item.sku}: ${item.quantity} · تكلفة الوحدة ${item.unitCostAtReceipt === null ? "غير متاحة" : money(item.unitCostAtReceipt, selected.invoice.currencyCode)}`).join("، ")}</p></div>) : <p className="text-xs text-[#75695d]">لا توجد عمليات استلام مسجلة.</p>}</div><div><h4 className="mb-2 font-bold">سجل المدفوعات</h4>{selected.invoice.payments.length ? selected.invoice.payments.map((payment) => <div key={payment.id} className="mb-2 rounded-lg bg-[#f6f3ee] p-3 text-xs"><b>{money(payment.amount, selected.invoice.currencyCode)}</b> · {date(payment.paidAt)} · {payment.paymentMethodName ?? (payment.method === "CASH" ? "نقدي" : payment.method === "BANK_TRANSFER" ? "تحويل بنكي" : payment.method === "CARD" ? "بطاقة" : payment.method)}<p className="mt-1">{payment.reference ?? "دون مرجع"} · {payment.actorName}</p><p className="mt-1">حساب الصرف: {payment.cashAccountName ?? "غير مسجل"} · القيد: {payment.journalEntryNumber ?? "غير مرحّل"}</p></div>) : <p className="text-xs text-[#75695d]">لا توجد دفعات مسجلة.</p>}</div></div>
      </section> : null}
    </div>
  );
}

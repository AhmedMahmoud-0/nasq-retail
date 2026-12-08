"use client";

import { useMemo, useState, type FormEvent } from "react";

type ChartAccount = { id: string; code: string; name: string; type: string; normalSide: string };
type ExpenseCategory = {
  id: string; code: string; name: string; isActive: boolean; expenseCount: number;
  chartAccount: { id: string; code: string; name: string };
  createdAt: string; updatedAt: string;
};
type CashAccount = {
  id: string; code: string; name: string; type: "CASH" | "BANK"; isDefault: boolean; balance: string;
};
type PaymentMethod = { id: string; code: string; name: string; requiresReference: boolean };
type Expense = {
  id: string; number: string;
  category: { id: string; code: string; name: string; chartAccount: { id: string; code: string; name: string } };
  cashAccount: { id: string; code: string; name: string; type: "CASH" | "BANK" };
  paymentMethod: { id: string; code: string; name: string; requiresReference: boolean };
  amount: string; currencyCode: string; reference: string | null; notes: string | null; occurredAt: string;
  attachment: { fileName: string; mimeType: string; sizeBytes: number; url: string } | null;
  cashMovement: { id: string; number: string; journalEntry: { id: string; number: string; status: string } } | null;
  actorName: string; createdAt: string;
};
type Setup = {
  categories: ExpenseCategory[]; chartAccounts: ChartAccount[]; expenses: Expense[]; currencyCode: string | null;
};
type Notice = { kind: "success" | "error"; message: string } | null;

const field = "mt-1 min-h-10 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30 disabled:bg-[#f6f3ee]";
const primaryButton = "min-h-10 rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#403b35] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton = "min-h-9 rounded-[10px] border border-[#d8cfc4] bg-white px-3 py-1.5 text-xs font-medium text-[#51483f] transition hover:bg-[#f6f3ee] disabled:opacity-50";
const currentDate = new Date();
const today = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(currentDate.getDate()).padStart(2, "0")}`;

function toMinorUnits(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return BigInt(0);
  const whole = BigInt(match[1]);
  const fraction = BigInt((match[2] ?? "").padEnd(2, "0"));
  return whole * BigInt(100) + fraction;
}

function fromMinorUnits(value: bigint): string {
  const sign = value < BigInt(0) ? "-" : "";
  const absolute = value < BigInt(0) ? -value : value;
  return `${sign}${absolute / BigInt(100)}.${(absolute % BigInt(100)).toString().padStart(2, "0")}`;
}

function amountLabel(value: string, currencyCode: string) {
  const minorUnits = toMinorUnits(value);
  const whole = minorUnits / BigInt(100);
  const fraction = String(minorUnits % BigInt(100)).padStart(2, "0");
  return `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(whole)}.${fraction} ${currencyCode}`;
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(new Date(value));
}

export function ExpensesManagement({
  initialSetup,
  initialCashAccounts,
  paymentMethods: initialPaymentMethods,
  canManage,
}: {
  initialSetup: Setup;
  initialCashAccounts: CashAccount[];
  paymentMethods: PaymentMethod[];
  canManage: boolean;
}) {
  const [categories, setCategories] = useState(initialSetup.categories);
  const [chartAccounts, setChartAccounts] = useState(initialSetup.chartAccounts);
  const [expenses, setExpenses] = useState(initialSetup.expenses);
  const [cashAccounts, setCashAccounts] = useState(initialCashAccounts);
  const [paymentMethods] = useState(initialPaymentMethods);
  const [currencyCode] = useState(initialSetup.currencyCode);

  const [categoryCode, setCategoryCode] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [categoryAccountId, setCategoryAccountId] = useState("");
  const [categoryBusy, setCategoryBusy] = useState(false);

  const [categoryId, setCategoryId] = useState(initialSetup.categories.find((item) => item.isActive)?.id ?? "");
  const [cashAccountId, setCashAccountId] = useState(cashAccounts.find((item) => item.isDefault)?.id ?? cashAccounts[0]?.id ?? "");
  const [paymentMethodId, setPaymentMethodId] = useState(paymentMethods.find((item) => item.code === "CASH")?.id ?? paymentMethods[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [occurredAt, setOccurredAt] = useState(today);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [expenseSearch, setExpenseSearch] = useState("");
  const [notice, setNotice] = useState<Notice>(null);

  const activeCategories = useMemo(() => categories.filter((item) => item.isActive), [categories]);
  const selectedMethod = paymentMethods.find((item) => item.id === paymentMethodId);
  const selectedCashAccount = cashAccounts.find((item) => item.id === cashAccountId);
  const amountValid = /^\d{1,10}(?:\.\d{1,2})?$/.test(amount) && toMinorUnits(amount) > BigInt(0);
  const insufficientBalance = Boolean(selectedCashAccount && amountValid
    && toMinorUnits(amount) > toMinorUnits(selectedCashAccount.balance));

  const visibleCategories = useMemo(() => {
    const term = categorySearch.trim().toLocaleLowerCase();
    return categories.filter((item) => !term || [item.code, item.name, item.chartAccount.code, item.chartAccount.name]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [categories, categorySearch]);

  const visibleExpenses = useMemo(() => {
    const term = expenseSearch.trim().toLocaleLowerCase();
    return expenses.filter((item) => !term || [item.number, item.category.name, item.category.code, item.cashAccount.name, item.paymentMethod.name, item.reference ?? "", item.notes ?? ""]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [expenses, expenseSearch]);

  const displayedTotal = useMemo(() => fromMinorUnits(
    visibleExpenses.reduce((sum, item) => sum + toMinorUnits(item.amount), BigInt(0)),
  ), [visibleExpenses]);

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || categoryBusy) return;
    setCategoryBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/expense-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: categoryCode, name: categoryName, chartAccountId: categoryAccountId }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر إنشاء تصنيف المصروف.");
      const created = payload.data.category as ExpenseCategory;
      setCategories((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name, "ar")));
      setChartAccounts((current) => current.filter((account) => account.id !== categoryAccountId));
      setCategoryId((current) => current || created.id);
      setCategoryCode(""); setCategoryName(""); setCategoryAccountId("");
      setNotice({ kind: "success", message: "تم إنشاء تصنيف المصروف وربطه بحساب المصروفات." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر إنشاء تصنيف المصروف." });
    } finally {
      setCategoryBusy(false);
    }
  }

  async function toggleCategory(category: ExpenseCategory) {
    if (!canManage || categoryBusy) return;
    setCategoryBusy(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/expense-categories/${encodeURIComponent(category.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !category.isActive }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث تصنيف المصروف.");
      setCategories((current) => current.map((item) => item.id === category.id ? payload.data.category as ExpenseCategory : item));
      if (category.isActive && category.id === categoryId) setCategoryId(activeCategories.find((item) => item.id !== category.id)?.id ?? "");
      setNotice({ kind: "success", message: category.isActive ? "تم تعطيل التصنيف. تظل المصروفات السابقة محفوظة." : "تم تفعيل التصنيف." });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر تحديث تصنيف المصروف." });
    } finally {
      setCategoryBusy(false);
    }
  }

  async function submitExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || expenseBusy) return;
    setExpenseBusy(true);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.set("categoryId", categoryId);
      formData.set("financeCashAccountId", cashAccountId);
      formData.set("paymentMethodId", paymentMethodId);
      formData.set("amount", amount);
      formData.set("occurredAt", new Date(`${occurredAt}T12:00:00`).toISOString());
      formData.set("reference", reference);
      formData.set("notes", notes);
      if (attachment) formData.set("attachment", attachment);
      const response = await fetch("/api/admin/finance/expenses", { method: "POST", body: formData });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تسجيل المصروف.");
      const created = payload.data.expense as Expense;
      setExpenses((current) => [created, ...current.filter((item) => item.id !== created.id)].slice(0, 200));
      if (selectedCashAccount) {
        const nextBalance = fromMinorUnits(toMinorUnits(selectedCashAccount.balance) - toMinorUnits(created.amount));
        // The source of truth remains posted journal entries; update the visible balance optimistically.
        setCashAccounts((current) => current.map((account) => account.id === selectedCashAccount.id ? { ...account, balance: nextBalance } : account));
      }
      setAmount(""); setReference(""); setNotes(""); setAttachment(null); setOccurredAt(today);
      const fileInput = document.getElementById("expense-attachment") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      setNotice({ kind: "success", message: `تم تسجيل المصروف ${created.number} وترحيل أثره المالي.` });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر تسجيل المصروف." });
    } finally {
      setExpenseBusy(false);
    }
  }

  return (
    <div className="space-y-6" dir="rtl">
      {notice ? <div role={notice.kind === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${notice.kind === "error" ? "border-[#a33a32]/30 bg-[#a33a32]/5 text-[#a33a32]" : "border-[#2f6b4f]/30 bg-[#2f6b4f]/5 text-[#2f6b4f]"}`}>{notice.message}</div> : null}
      {!currencyCode ? <div role="alert" className="rounded-xl border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-sm text-[#8a5a16]">حدد عملة النشاط من الإعدادات قبل تسجيل المصروفات.</div> : null}

      {canManage ? <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div>
          <h2 className="text-base font-bold text-[#292724]">تسجيل مصروف جديد</h2>
          <p className="mt-1 text-xs leading-6 text-[#75695d]">يُسجل المصروف كمدفوع من الخزينة أو البنك، ويُرحّل قيده المزدوج وتُحدّث حركة الحساب في معاملة واحدة.</p>
        </div>
        {!activeCategories.length || !cashAccounts.length || !paymentMethods.length ? <div role="alert" className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-3 text-sm leading-6 text-[#8a5a16]">يلزم إنشاء تصنيف مصروف واحد على الأقل، وتهيئة حساب خزينة أو بنك وطريقة دفع نشطة قبل التسجيل.</div> : <form onSubmit={submitExpense} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-medium text-[#51483f]">تصنيف المصروف *<select aria-label="تصنيف المصروف *" required value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={field}><option value="">اختر التصنيف</option>{activeCategories.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
          <label className="text-xs font-medium text-[#51483f]">حساب الخزينة / البنك *<select aria-label="حساب الخزينة / البنك *" required value={cashAccountId} onChange={(event) => setCashAccountId(event.target.value)} className={field}><option value="">اختر الحساب</option>{cashAccounts.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.type === "CASH" ? "خزينة" : "بنك"} · {amountLabel(item.balance, currencyCode ?? "")}</option>)}</select></label>
          <label className="text-xs font-medium text-[#51483f]">طريقة الدفع *<select aria-label="طريقة الدفع *" required value={paymentMethodId} onChange={(event) => setPaymentMethodId(event.target.value)} className={field}><option value="">اختر الطريقة</option>{paymentMethods.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-xs font-medium text-[#51483f]">المبلغ ({currencyCode ?? "العملة"}) *<input aria-label="المبلغ" required type="number" min="0.01" max="9999999999.99" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className={field} /></label>
          <label className="text-xs font-medium text-[#51483f]">تاريخ المصروف *<input aria-label="تاريخ المصروف" required type="date" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} className={field} /></label>
          <label className="text-xs font-medium text-[#51483f]">المرجع{selectedMethod?.requiresReference ? " *" : ""}<input aria-label="مرجع المصروف" required={selectedMethod?.requiresReference ?? false} value={reference} onChange={(event) => setReference(event.target.value)} maxLength={120} className={field} /></label>
          <label className="text-xs font-medium text-[#51483f] sm:col-span-2">البيان / الملاحظات<input aria-label="بيان المصروف" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} className={field} /></label>
          <label className="text-xs font-medium text-[#51483f]">المرفق (اختياري)<input id="expense-attachment" aria-label="مرفق المصروف" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp" onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} className={`${field} file:ms-2 file:rounded-md file:border-0 file:bg-[#e8e1d8] file:px-2 file:py-1`} /><span className="mt-1 block text-[11px] font-normal text-[#75695d]">PDF أو PNG أو JPEG أو WebP — حتى 5 ميجابايت</span></label>
          {insufficientBalance ? <p role="alert" className="text-xs text-[#a33a32] sm:col-span-2 lg:col-span-3">رصيد الحساب المختار غير كافٍ لهذا المصروف.</p> : null}
          <div className="flex items-end"><button disabled={expenseBusy || !currencyCode || !categoryId || !cashAccountId || !paymentMethodId || !amountValid || insufficientBalance} className={primaryButton}>{expenseBusy ? "جارٍ التسجيل..." : "تسجيل المصروف وترحيله"}</button></div>
        </form>}
      </section> : null}

      <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-base font-bold text-[#292724]">سجل المصروفات</h2><p className="mt-1 text-xs text-[#75695d]">السجلات المرحلة محفوظة ولا تُعدّل أو تُحذف؛ التصحيح المالي يكون بحركة أو قيد عكسي موثق.</p></div>
          <label className="w-full text-xs font-medium text-[#51483f] sm:w-72">بحث<input aria-label="بحث المصروفات" value={expenseSearch} onChange={(event) => setExpenseSearch(event.target.value)} placeholder="رقم المصروف أو التصنيف أو المرجع" className={field} /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">عدد السجلات المعروضة</p><p className="mt-1 text-xl font-bold tabular-nums">{visibleExpenses.length}</p></div>
          <div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">إجمالي المصروفات المعروضة</p><p className="mt-1 text-xl font-bold tabular-nums">{amountLabel(displayedTotal, currencyCode ?? "")}</p></div>
        </div>
        <div className="space-y-3">
          {visibleExpenses.map((item) => <article key={item.id} className="rounded-lg border border-[#e8e1d8] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-xs text-[#75695d]">{item.number} · {dateLabel(item.occurredAt)}</p><h3 className="mt-1 font-bold text-[#292724]">{item.category.name}</h3><p className="mt-1 text-xs text-[#75695d]">{item.category.chartAccount.code} · {item.category.chartAccount.name}</p></div>
              <p className="shrink-0 text-lg font-bold tabular-nums text-[#a33a32]">{amountLabel(item.amount, item.currencyCode)}</p>
            </div>
            <div className="mt-3 grid gap-2 text-xs text-[#62594f] sm:grid-cols-2 lg:grid-cols-4">
              <p>الدفع من: <b>{item.cashAccount.name}</b> ({item.cashAccount.type === "CASH" ? "خزينة" : "بنك"})</p>
              <p>الوسيلة: <b>{item.paymentMethod.name}</b></p>
              <p>المرجع: <b>{item.reference || "—"}</b></p>
              <p>بواسطة: <b>{item.actorName}</b></p>
            </div>
            {item.notes ? <p className="mt-2 text-xs leading-6 text-[#75695d]">{item.notes}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#f0ebe5] pt-3 text-xs">
              {item.cashMovement ? <span className="text-[#75695d]">حركة الدفع: <b className="text-[#292724]">{item.cashMovement.number}</b></span> : null}
              {item.cashMovement?.journalEntry ? <span className="text-[#75695d]">القيد: <b className="text-[#315e83]">{item.cashMovement.journalEntry.number}</b></span> : null}
              {item.attachment ? <a href={item.attachment.url} className="font-semibold text-[#315e83] underline underline-offset-2" rel="noreferrer">تنزيل المرفق: {item.attachment.fileName}</a> : <span className="text-[#9a8c7e]">لا يوجد مرفق</span>}
            </div>
          </article>)}
          {!visibleExpenses.length ? <div className="rounded-lg border border-dashed border-[#d8cfc4] p-8 text-center text-sm text-[#75695d]">لا توجد مصروفات مطابقة.</div> : null}
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-base font-bold text-[#292724]">تصنيفات المصروفات</h2><p className="mt-1 text-xs leading-6 text-[#75695d]">كل تصنيف مرتبط بحساب مصروفات تفصيلي في دليل الحسابات حتى يظهر الأثر في الحساب الصحيح.</p></div><label className="w-full text-xs font-medium text-[#51483f] sm:w-64">بحث التصنيفات<input aria-label="بحث تصنيفات المصروفات" value={categorySearch} onChange={(event) => setCategorySearch(event.target.value)} placeholder="الكود أو اسم التصنيف أو الحساب" className={field} /></label></div>
        {canManage && chartAccounts.length ? <form onSubmit={submitCategory} className="grid gap-3 rounded-lg bg-[#f6f3ee] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <h3 className="font-bold sm:col-span-2 lg:col-span-4">إضافة تصنيف مصروف</h3>
          <label className="text-xs">كود التصنيف *<input aria-label="كود تصنيف المصروف" required value={categoryCode} onChange={(event) => setCategoryCode(event.target.value)} maxLength={24} className={field} /></label>
          <label className="text-xs">اسم التصنيف *<input aria-label="اسم تصنيف المصروف" required value={categoryName} onChange={(event) => setCategoryName(event.target.value)} maxLength={120} className={field} /></label>
          <label className="text-xs lg:col-span-2">حساب المصروفات *<select aria-label="حساب المصروفات" required value={categoryAccountId} onChange={(event) => setCategoryAccountId(event.target.value)} className={field}><option value="">اختر حسابًا تفصيليًا غير مستخدم</option>{chartAccounts.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
          <div className="flex items-end"><button disabled={categoryBusy} className={primaryButton}>{categoryBusy ? "جارٍ الحفظ..." : "إضافة التصنيف"}</button></div>
        </form> : null}
        {canManage && !chartAccounts.length ? <p className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-3 text-xs leading-6 text-[#8a5a16]">لا توجد حسابات مصروفات تفصيلية متاحة للربط. أضف حسابًا من نوع مصروفات في دليل الحسابات أولًا.</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {visibleCategories.map((item) => <article key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-[#e8e1d8] p-4">
            <div className="min-w-0"><p className="text-xs text-[#75695d]">{item.code} · {item.expenseCount} مصروف</p><h3 className="mt-1 font-bold text-[#292724]">{item.name}</h3><p className="mt-1 text-xs text-[#75695d]">{item.chartAccount.code} · {item.chartAccount.name}</p><span className={`mt-2 inline-flex rounded-full px-2 py-1 text-[11px] ${item.isActive ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#e8e1d8] text-[#75695d]"}`}>{item.isActive ? "نشط" : "معطل"}</span></div>
            {canManage ? <button type="button" disabled={categoryBusy} onClick={() => void toggleCategory(item)} className={secondaryButton}>{item.isActive ? "تعطيل" : "تفعيل"}</button> : null}
          </article>)}
          {!visibleCategories.length ? <div className="rounded-lg border border-dashed border-[#d8cfc4] p-6 text-center text-sm text-[#75695d]">لا توجد تصنيفات مطابقة.</div> : null}
        </div>
      </section>
    </div>
  );
}

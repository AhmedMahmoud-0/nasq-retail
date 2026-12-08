"use client";

import { useMemo, useState, type FormEvent } from "react";

type CashAccount = { id: string; code: string; name: string; type: "CASH" | "BANK"; isDefault: boolean; isActive: boolean; balance: string; chartAccount: { id: string; code: string; name: string; type: string } };
type PaymentMethod = { id: string; code: string; name: string; requiresReference: boolean; isActive: boolean };
type ChartAccount = { id: string; code: string; name: string; type: string; normalSide: string };
type Movement = {
  id: string; number: string; direction: "RECEIPT" | "PAYMENT"; sourceType: string;
  amount: string; currencyCode: string; reference: string | null; notes: string | null; occurredAt: string;
  financeCashAccount: { id: string; code: string; name: string; type: string };
  paymentMethod: { id: string; code: string; name: string };
  counterAccount: { id: string; code: string; name: string } | null;
  purchaseInvoice: { id: string; number: string } | null;
  supplier: { id: string; code: string; name: string } | null;
  journalEntry: { id: string; number: string; status: string } | null;
  actorName: string;
};
type Setup = { movements: Movement[]; accounts: Array<CashAccount & { balance: string }>; paymentMethods: PaymentMethod[]; chartAccounts: ChartAccount[]; currencyCode: string | null };
type Notice = { kind: "success" | "error"; message: string } | null;
const field = "mt-1 min-h-10 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d]";
const button = "min-h-10 rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const today = new Date().toISOString().slice(0, 10);
const dateLabel = (value: string) => new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const amountLabel = (value: string, currency: string) => `${Number(value).toLocaleString("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
function shiftMoney(base: string, change: string, direction: 1 | -1) {
  const cents = (value: string) => {
    const [whole = "0", fraction = ""] = value.split(".");
    return BigInt(whole || "0") * BigInt(100) + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  };
  const result = cents(base) + BigInt(direction) * cents(change);
  return `${result / BigInt(100)}.${(result % BigInt(100)).toString().padStart(2, "0")}`;
}

export function CashMovementsManagement({ initialSetup, canManage }: { initialSetup: Setup; canManage: boolean }) {
  const [movements, setMovements] = useState(initialSetup.movements);
  const [accounts, setAccounts] = useState(initialSetup.accounts.filter((account) => account.isActive));
  const [methods] = useState(initialSetup.paymentMethods.filter((method) => method.isActive));
  const [chartAccounts] = useState(initialSetup.chartAccounts.filter((account) => !initialSetup.accounts.some((cash) => cash.chartAccount.id === account.id)));
  const [currencyCode] = useState(initialSetup.currencyCode);
  const [direction, setDirection] = useState<"RECEIPT" | "PAYMENT">("RECEIPT");
  const [cashAccountId, setCashAccountId] = useState(initialSetup.accounts.find((account) => account.isActive && account.isDefault)?.id ?? initialSetup.accounts.find((account) => account.isActive)?.id ?? "");
  const [paymentMethodId, setPaymentMethodId] = useState(methods.find((method) => method.code === "CASH")?.id ?? methods[0]?.id ?? "");
  const [counterAccountId, setCounterAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [occurredAt, setOccurredAt] = useState(today);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const selectedMethod = methods.find((method) => method.id === paymentMethodId) ?? null;
  const selectedCashAccount = accounts.find((account) => account.id === cashAccountId) ?? null;
  const paymentExceedsCashBalance = direction === "PAYMENT" && Number(amount) > Number(selectedCashAccount?.balance ?? 0);
  const visibleMovements = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return movements;
    return movements.filter((movement) => [movement.number, movement.reference ?? "", movement.notes ?? "", movement.financeCashAccount.name, movement.paymentMethod.name, movement.supplier?.name ?? "", movement.purchaseInvoice?.number ?? "", movement.counterAccount?.name ?? ""]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [movements, search]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!canManage || busy) return;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch("/api/admin/finance/cash-movements", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction, financeCashAccountId: cashAccountId, paymentMethodId, counterAccountId, amount, reference: reference || null, notes: notes || null, occurredAt: new Date(`${occurredAt}T12:00:00`).toISOString() }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تسجيل الحركة المالية.");
      setMovements((current) => [payload.data.movement as Movement, ...current]);
      setAccounts((current) => current.map((account) => account.id === cashAccountId
        ? { ...account, balance: shiftMoney(account.balance, amount, direction === "RECEIPT" ? 1 : -1) }
        : account));
      setAmount(""); setReference(""); setNotes("");
      setNotice({ kind: "success", message: `تم تسجيل الحركة وترحيل القيد ${payload.data.movement.journalEntry?.number ?? ""}.` });
    } catch (error) { setNotice({ kind: "error", message: error instanceof Error ? error.message : "تعذر تسجيل الحركة المالية." }); }
    finally { setBusy(false); }
  }

  return <div className="space-y-6" dir="rtl">
    {notice ? <div role={notice.kind === "error" ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${notice.kind === "error" ? "border-[#a33a32]/30 bg-[#a33a32]/5 text-[#a33a32]" : "border-[#2f6b4f]/30 bg-[#2f6b4f]/5 text-[#2f6b4f]"}`}>{notice.message}</div> : null}
    {!currencyCode ? <div role="alert" className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-3 text-sm text-[#8a5a16]">حدد عملة النشاط من الإعدادات قبل تسجيل حركات الأموال.</div> : null}
    {canManage ? <section className="space-y-3 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
      <div><h2 className="text-base font-bold">تسجيل مقبوضات أو مدفوعات</h2><p className="mt-1 text-xs leading-6 text-[#75695d]">سيتم إنشاء قيد مزدوج وترحيله داخل نفس المعاملة. اختر الحساب المقابل الذي يفسر مصدر المقبوض أو سبب المدفوع.</p></div>
      {!accounts.length || !methods.length ? <div role="alert" className="rounded-lg border border-[#e8d6b7] bg-[#fbf6eb] p-3 text-sm text-[#8a5a16]">يجب تهيئة حساب خزينة أو بنك وطريقة دفع نشطة قبل تسجيل الحركات.</div> : <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs">نوع الحركة<select required value={direction} onChange={(event) => setDirection(event.target.value as "RECEIPT" | "PAYMENT")} className={field}><option value="RECEIPT">مقبوضات</option><option value="PAYMENT">مدفوعات</option></select></label>
        <label className="text-xs">حساب الخزينة / البنك<select required value={cashAccountId} onChange={(event) => setCashAccountId(event.target.value)} className={field}><option value="">اختر الحساب</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.type === "CASH" ? "خزينة" : "بنك"} · الرصيد {amountLabel(account.balance, currencyCode ?? "")}</option>)}</select></label>
        <label className="text-xs">طريقة الدفع<select required value={paymentMethodId} onChange={(event) => setPaymentMethodId(event.target.value)} className={field}><option value="">اختر الطريقة</option>{methods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></label>
        <label className="text-xs">الحساب المقابل<select required value={counterAccountId} onChange={(event) => setCounterAccountId(event.target.value)} className={field}><option value="">اختر الحساب المحاسبي</option>{chartAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</select></label>
        <label className="text-xs">المبلغ ({currencyCode ?? "العملة"})<input required type="number" min="0.01" step="0.01" max="9999999999.99" value={amount} onChange={(event) => setAmount(event.target.value)} className={field} /></label>
        <label className="text-xs">التاريخ<input required type="date" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} className={field} /></label>
        <label className="text-xs">المرجع{selectedMethod?.requiresReference ? " *" : ""}<input required={selectedMethod?.requiresReference ?? false} value={reference} onChange={(event) => setReference(event.target.value)} maxLength={120} className={field} /></label>
        <label className="text-xs sm:col-span-2">البيان / الملاحظات<input value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} className={field} /></label>
        {paymentExceedsCashBalance ? <p role="alert" className="text-xs text-[#a33a32] sm:col-span-2 lg:col-span-3">رصيد الحساب غير كافٍ لهذه المدفوعات.</p> : null}
        <div className="flex items-end"><button disabled={busy || !currencyCode || !cashAccountId || !paymentMethodId || !counterAccountId || paymentExceedsCashBalance} className={button}>تسجيل وترحيل الحركة</button></div>
      </form>}
    </section> : null}

    <section className="space-y-3 rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-base font-bold">سجل المقبوضات والمدفوعات</h2><p className="mt-1 text-xs text-[#75695d]">يتضمن الحركات العامة ودفعات الموردين المرتبطة بفواتير الشراء.</p></div><label className="text-xs">بحث<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="رقم الحركة أو المرجع أو المورد" className="mt-1 min-h-10 w-full rounded-[10px] border border-[#e8e1d8] px-3 text-sm sm:w-72" /></label></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-right text-sm"><thead className="bg-[#f6f3ee] text-xs text-[#62594f]"><tr><th className="p-3">رقم الحركة / التاريخ</th><th className="p-3">النوع</th><th className="p-3">حساب الخزينة / البنك</th><th className="p-3">طريقة الدفع</th><th className="p-3">المقابل / المصدر</th><th className="p-3">المبلغ</th><th className="p-3">القيد</th></tr></thead><tbody className="divide-y divide-[#eee8e1]">{visibleMovements.map((movement) => <tr key={movement.id}><td className="p-3"><b>{movement.number}</b><span className="mt-1 block text-xs text-[#75695d]">{dateLabel(movement.occurredAt)}</span>{movement.reference ? <span className="block text-[11px] text-[#75695d]">مرجع: {movement.reference}</span> : null}</td><td className="p-3"><span className={`rounded-full px-2 py-1 text-xs ${movement.direction === "RECEIPT" ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#a33a32]/10 text-[#a33a32]"}`}>{movement.direction === "RECEIPT" ? "مقبوضات" : "مدفوعات"}</span></td><td className="p-3">{movement.financeCashAccount.name}</td><td className="p-3">{movement.paymentMethod.name}</td><td className="p-3">{movement.purchaseInvoice ? <><b>{movement.supplier?.name}</b><span className="block text-xs text-[#75695d]">فاتورة {movement.purchaseInvoice.number}</span></> : movement.counterAccount ? <>{movement.counterAccount.code} · {movement.counterAccount.name}</> : "—"}</td><td className="p-3 font-semibold tabular-nums">{amountLabel(movement.amount, movement.currencyCode)}</td><td className="p-3">{movement.journalEntry ? <span className="text-xs font-semibold text-[#315e83]">{movement.journalEntry.number}</span> : "—"}</td></tr>)}{!visibleMovements.length ? <tr><td colSpan={7} className="p-8 text-center text-sm text-[#75695d]">لا توجد حركات مطابقة.</td></tr> : null}</tbody></table></div>
    </section>
  </div>;
}

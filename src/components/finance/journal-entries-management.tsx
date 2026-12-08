"use client";

import { useMemo, useState, type FormEvent } from "react";

type AccountOption = { id: string; code: string; name: string; type: string; normalSide: string };
type JournalLine = {
  id: string;
  lineOrder: number;
  chartAccountId: string;
  accountCode: string;
  accountName: string;
  debit: string;
  credit: string;
  description: string | null;
};
type JournalEntry = {
  id: string;
  number: string;
  entryDate: string;
  description: string;
  reference: string | null;
  status: "DRAFT" | "POSTED" | "REVERSED";
  sourceType: "MANUAL" | "OPENING_BALANCE" | "PURCHASE_INVOICE" | "PURCHASE_RECEIPT" | "PURCHASE_PAYMENT" | "CASH_MOVEMENT" | "EXPENSE" | "POS_SALE" | "REVERSAL";
  sourceId: string | null;
  currencyCode: string;
  totalDebit: string;
  totalCredit: string;
  postedAt: string | null;
  reversedAt: string | null;
  reversalOf: { id: string; number: string } | null;
  reversalEntry: { id: string; number: string } | null;
  lines: JournalLine[];
};
type Setup = { entries: JournalEntry[]; accounts: AccountOption[]; currencyCode: string | null };
type DraftLine = { chartAccountId: string; debit: string; credit: string; description: string };
type Notice = { kind: "success" | "error"; message: string } | null;

const sourceLabels: Record<JournalEntry["sourceType"], string> = {
  MANUAL: "قيد يدوي",
  OPENING_BALANCE: "أرصدة افتتاحية",
  PURCHASE_INVOICE: "فاتورة شراء",
  PURCHASE_RECEIPT: "استلام مشتريات",
  PURCHASE_PAYMENT: "سداد فاتورة شراء",
  CASH_MOVEMENT: "مقبوضات / مدفوعات",
  EXPENSE: "مصروف تشغيلي",
  POS_SALE: "بيع نقطة البيع",
  REVERSAL: "قيد عكسي",
};
const statusLabels: Record<JournalEntry["status"], string> = {
  DRAFT: "مسودة",
  POSTED: "مرحّل",
  REVERSED: "معكوس",
};
const inputClass = "min-h-10 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30 disabled:bg-[#f6f3ee]";
const primaryButton = "min-h-10 rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#403b35] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton = "min-h-10 rounded-[10px] border border-[#d8cfc4] bg-white px-3 py-2 text-sm font-medium text-[#51483f] transition hover:bg-[#f6f3ee] disabled:cursor-not-allowed disabled:opacity-50";
const today = new Date().toISOString().slice(0, 10);

function emptyLine(): DraftLine {
  return { chartAccountId: "", debit: "", credit: "", description: "" };
}

function cents(value: string): bigint {
  const normalized = value.trim() || "0";
  const match = normalized.match(/^(\d{0,14})(?:\.(\d{0,2}))?$/);
  if (!match) return BigInt(0);
  const whole = match[1] || "0";
  const fraction = match[2] ?? "";
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}

function money(value: bigint, currencyCode: string | null) {
  const whole = value / BigInt(100);
  const fraction = String(value % BigInt(100)).padStart(2, "0");
  const formatted = `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(whole)}.${fraction}`;
  return formatted + (currencyCode ? ` ${currencyCode}` : "");
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(new Date(value));
}

export function JournalEntriesManagement({
  initialSetup,
  canManage,
}: {
  initialSetup: Setup;
  canManage: boolean;
}) {
  const [entries, setEntries] = useState(initialSetup.entries);
  const [accounts] = useState(initialSetup.accounts);
  const [currencyCode] = useState(initialSetup.currencyCode);
  const [entryDate, setEntryDate] = useState(today);
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([emptyLine(), emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [reversing, setReversing] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<Notice>(null);

  const totalDebitCents = useMemo(() => lines.reduce((sum, line) => sum + cents(line.debit), BigInt(0)), [lines]);
  const totalCreditCents = useMemo(() => lines.reduce((sum, line) => sum + cents(line.credit), BigInt(0)), [lines]);
  const balanced = totalDebitCents > BigInt(0) && totalDebitCents === totalCreditCents;
  const visibleEntries = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return entries;
    return entries.filter((entry) => [entry.number, entry.description, entry.reference ?? "", sourceLabels[entry.sourceType]]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [entries, search]);

  function updateLine(index: number, field: keyof DraftLine, value: string) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line));
  }

  async function reloadEntries() {
    const response = await fetch("/api/admin/finance/journal-entries", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحديث سجل القيود.");
    setEntries(payload.data.entries as JournalEntry[]);
  }

  async function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(editingEntryId
        ? `/api/admin/finance/journal-entries/${encodeURIComponent(editingEntryId)}`
        : "/api/admin/finance/journal-entries", {
        method: editingEntryId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryDate: new Date(`${entryDate}T00:00:00.000Z`).toISOString(),
          description,
          reference: reference || null,
          lines: lines.map((line) => ({
            chartAccountId: line.chartAccountId,
            debit: line.debit || "0.00",
            credit: line.credit || "0.00",
            description: line.description || null,
          })),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حفظ مسودة القيد.");
      const wasEditing = editingEntryId !== null;
      setEditingEntryId(null);
      setDescription("");
      setReference("");
      setEntryDate(today);
      setLines([emptyLine(), emptyLine()]);
      await reloadEntries();
      setNotice({ kind: "success", message: wasEditing
        ? `تم تحديث مسودة القيد ${payload.data.entry.number}.`
        : `تم إنشاء مسودة القيد ${payload.data.entry.number}.` });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setSaving(false);
    }
  }

  function editDraft(entry: JournalEntry) {
    setEditingEntryId(entry.id);
    setEntryDate(entry.entryDate.slice(0, 10));
    setDescription(entry.description);
    setReference(entry.reference ?? "");
    setLines(entry.lines.map((line) => ({
      chartAccountId: line.chartAccountId,
      debit: line.debit === "0.00" ? "" : line.debit,
      credit: line.credit === "0.00" ? "" : line.credit,
      description: line.description ?? "",
    })));
    setNotice({ kind: "success", message: `تعديل مسودة القيد ${entry.number}.` });
  }

  function cancelDraftEdit() {
    setEditingEntryId(null);
    setEntryDate(today);
    setDescription("");
    setReference("");
    setLines([emptyLine(), emptyLine()]);
  }

  async function postDraft(entry: JournalEntry) {
    if (!canManage || postingId) return;
    setPostingId(entry.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/journal-entries/${encodeURIComponent(entry.id)}/post`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر ترحيل القيد.");
      await reloadEntries();
      setNotice({ kind: "success", message: `تم ترحيل القيد ${entry.number}.` });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setPostingId(null);
    }
  }

  async function reverseEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reverseId || !canManage || reversing) return;
    setReversing(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/finance/journal-entries/${encodeURIComponent(reverseId)}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reverseReason }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر عكس القيد.");
      await reloadEntries();
      setReverseId(null);
      setReverseReason("");
      setNotice({ kind: "success", message: `تم إنشاء القيد العكسي ${payload.data.result.reversal.number}.` });
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ غير متوقع." });
    } finally {
      setReversing(false);
    }
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${notice.kind === "success" ? "border-[#b9d1c2] bg-[#f0f6f1] text-[#2f6b4f]" : "border-[#e6c4c0] bg-[#fbf1f0] text-[#a33a32]"}`}>
          {notice.message}
        </div>
      ) : null}

      {!currencyCode ? (
        <div className="rounded-xl border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-sm text-[#8a5a16]">
          حدّد عملة النشاط من إعدادات النشاط قبل إنشاء القيود اليومية.
        </div>
      ) : null}

      {canManage ? (
        <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#292724]">{editingEntryId ? "تعديل مسودة قيد" : "إنشاء قيد يومية"}</h2>
            <p className="mt-1 text-xs text-[#75695d]">تُحفظ القيود الجديدة كمسودات، ولا تؤثر في الأرصدة إلا بعد ترحيل قيد متوازن.</p>
          </div>
          <form onSubmit={createDraft} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-sm font-medium text-[#51483f]">
                تاريخ القيد
                <input aria-label="تاريخ القيد" type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} className={`${inputClass} mt-1`} required />
              </label>
              <label className="block text-sm font-medium text-[#51483f] sm:col-span-2">
                بيان القيد
                <input aria-label="بيان القيد" value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} mt-1`} maxLength={500} required />
              </label>
              <label className="block text-sm font-medium text-[#51483f] sm:col-span-3">
                المرجع (اختياري)
                <input aria-label="مرجع القيد" value={reference} onChange={(event) => setReference(event.target.value)} className={`${inputClass} mt-1`} maxLength={120} />
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#292724]">بنود القيد</h3>
                <button type="button" className={secondaryButton} onClick={() => setLines((current) => [...current, emptyLine()])} disabled={lines.length >= 100}>إضافة سطر</button>
              </div>
              {lines.map((line, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-[#eee8e1] p-3 sm:grid-cols-12">
                  <label className="block text-xs font-semibold text-[#62594f] sm:col-span-5">
                    الحساب
                    <select aria-label={`${index + 1} الحساب`} className={`${inputClass} mt-1`} value={line.chartAccountId} onChange={(event) => updateLine(index, "chartAccountId", event.target.value)} required>
                      <option value="">اختر حسابًا تفصيليًا</option>
                      {accounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-[#62594f] sm:col-span-2">
                    مدين
                    <input aria-label={`${index + 1} مدين`} className={`${inputClass} mt-1`} inputMode="decimal" type="number" min="0" step="0.01" value={line.debit} onChange={(event) => updateLine(index, "debit", event.target.value)} placeholder="0.00" />
                  </label>
                  <label className="block text-xs font-semibold text-[#62594f] sm:col-span-2">
                    دائن
                    <input aria-label={`${index + 1} دائن`} className={`${inputClass} mt-1`} inputMode="decimal" type="number" min="0" step="0.01" value={line.credit} onChange={(event) => updateLine(index, "credit", event.target.value)} placeholder="0.00" />
                  </label>
                  <label className="block text-xs font-semibold text-[#62594f] sm:col-span-2">
                    البيان
                    <input aria-label={`${index + 1} بيان السطر`} className={`${inputClass} mt-1`} value={line.description} onChange={(event) => updateLine(index, "description", event.target.value)} maxLength={300} />
                  </label>
                  <div className="flex items-end sm:col-span-1">
                    <button type="button" aria-label={`حذف السطر ${index + 1}`} className={`${secondaryButton} w-full px-2`} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))} disabled={lines.length <= 2}>حذف</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f6f3ee] p-3 text-sm">
              <span className="font-semibold text-[#51483f]">المدين: {money(totalDebitCents, currencyCode)}</span>
              <span className="font-semibold text-[#51483f]">الدائن: {money(totalCreditCents, currencyCode)}</span>
              <span className={balanced ? "font-semibold text-[#2f6b4f]" : "font-semibold text-[#8a5a16]"}>{balanced ? "متوازن" : "غير متوازن حتى الآن"}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primaryButton} disabled={saving || !currencyCode || accounts.length < 2}>
                {saving ? "جارٍ الحفظ…" : editingEntryId ? "حفظ التعديلات" : "حفظ كمسودة"}
              </button>
              {editingEntryId ? <button type="button" className={secondaryButton} onClick={cancelDraftEdit} disabled={saving}>إلغاء التعديل</button> : null}
            </div>
          </form>
        </section>
      ) : null}

      <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-[#292724]">سجل القيود اليومية</h2>
            <p className="mt-1 text-xs text-[#75695d]">يشمل القيود اليدوية والقيود المرحّلة من المعاملات المعتمدة.</p>
          </div>
          <input aria-label="البحث في القيود" className={`${inputClass} sm:max-w-xs`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث برقم القيد أو البيان أو المرجع" />
        </div>
        {visibleEntries.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#d8cfc4] p-8 text-center text-sm text-[#75695d]">لا توجد قيود مطابقة للبحث.</div>
        ) : (
          <div className="space-y-3">
            {visibleEntries.map((entry) => (
              <article key={entry.id} className="rounded-xl border border-[#eee8e1] p-3 sm:p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#292724]">{entry.number}</span>
                      <span className="rounded-full bg-[#f6f3ee] px-2.5 py-1 text-[11px] font-semibold text-[#62594f]">{statusLabels[entry.status]}</span>
                      <span className="rounded-full bg-[#f6f3ee] px-2.5 py-1 text-[11px] text-[#62594f]">{sourceLabels[entry.sourceType]}</span>
                    </div>
                    <p className="text-sm font-medium text-[#51483f]">{entry.description}</p>
                    <p className="text-xs text-[#8b7e70]">{dateLabel(entry.entryDate)}{entry.reference ? ` · ${entry.reference}` : ""}{entry.reversalOf ? ` · عكس ${entry.reversalOf.number}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs tabular-nums">
                    <span className="text-[#51483f]">مدين: <strong>{money(cents(entry.totalDebit), entry.currencyCode)}</strong></span>
                    <span className="text-[#51483f]">دائن: <strong>{money(cents(entry.totalCredit), entry.currencyCode)}</strong></span>
                  </div>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-start text-xs">
                    <thead className="text-[#8b7e70]"><tr><th className="py-2 pe-3">الحساب</th><th className="py-2 pe-3">البيان</th><th className="py-2 pe-3">مدين</th><th className="py-2">دائن</th></tr></thead>
                    <tbody className="divide-y divide-[#f0ebe5]">
                      {entry.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="py-2 pe-3 font-medium text-[#51483f]">{line.accountCode} · {line.accountName}</td>
                          <td className="py-2 pe-3 text-[#75695d]">{line.description ?? "—"}</td>
                          <td className="py-2 pe-3 tabular-nums">{money(cents(line.debit), entry.currencyCode)}</td>
                          <td className="py-2 tabular-nums">{money(cents(line.credit), entry.currencyCode)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {canManage ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#f0ebe5] pt-3">
                    {entry.status === "DRAFT" ? (
                      <>
                        <button type="button" className={secondaryButton} onClick={() => editDraft(entry)} disabled={saving || postingId !== null}>تعديل المسودة</button>
                        <button type="button" className={primaryButton} onClick={() => void postDraft(entry)} disabled={postingId !== null || cents(entry.totalDebit) <= BigInt(0) || cents(entry.totalDebit) !== cents(entry.totalCredit)}>{postingId === entry.id ? "جارٍ الترحيل…" : "ترحيل القيد"}</button>
                      </>
                    ) : null}
                    {entry.status === "POSTED" && entry.sourceType === "MANUAL" ? (
                      <button type="button" className={secondaryButton} onClick={() => { setReverseId(entry.id); setReverseReason(""); }}>عكس القيد</button>
                    ) : null}
                    {entry.status === "REVERSED" ? <span className="self-center text-xs font-semibold text-[#8b7e70]">تم إنشاء القيد العكسي {entry.reversalEntry?.number ?? ""}</span> : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      {reverseId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="presentation">
          <form onSubmit={reverseEntry} className="w-full max-w-lg space-y-4 rounded-2xl border border-[#e8e1d8] bg-white p-5 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="reverse-journal-title">
            <div>
              <h2 id="reverse-journal-title" className="text-lg font-bold text-[#292724]">عكس القيد</h2>
              <p className="mt-1 text-sm text-[#75695d]">سيُنشأ قيد جديد بعكس المدين والدائن، وسيظل القيد الأصلي محفوظًا في السجل.</p>
            </div>
            <label className="block text-sm font-medium text-[#51483f]">
              سبب العكس
              <textarea aria-label="سبب العكس" value={reverseReason} onChange={(event) => setReverseReason(event.target.value)} className={`${inputClass} mt-1 min-h-24 py-2`} maxLength={500} required />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButton} onClick={() => setReverseId(null)} disabled={reversing}>إلغاء</button>
              <button type="submit" className={primaryButton} disabled={reversing || reverseReason.trim().length < 3}>{reversing ? "جارٍ العكس…" : "تأكيد إنشاء القيد العكسي"}</button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

type ReportType =
  | "general-ledger"
  | "trial-balance"
  | "profit-loss"
  | "cash-flow"
  | "supplier-balances"
  | "inventory-valuation";

type Balance = { debit: string; credit: string };
type Period = { from: string; to: string };
type GeneralLedgerReport = {
  type: "general-ledger";
  period: Period;
  currencyCode: string | null;
  selectedAccountId: string | null;
  accounts: Array<{
    account: { id: string; code: string; name: string; type: string; normalSide: string };
    openingBalance: Balance;
    periodDebit: string;
    periodCredit: string;
    closingBalance: Balance;
    closingNormalBalance: string;
  }>;
  entries: Array<{
    id: string;
    date: string;
    journalEntryId: string;
    journalNumber: string;
    description: string;
    lineDescription: string | null;
    reference: string | null;
    sourceType: string;
    status: string;
    currencyCode: string;
    accountCode: string;
    accountName: string;
    debit: string;
    credit: string;
    runningBalance: Balance;
  }>;
  totals: { periodDebit: string; periodCredit: string };
  entryDetailsLoaded: boolean;
};
type TrialBalanceReport = {
  type: "trial-balance";
  period: Period;
  currencyCode: string | null;
  rows: Array<{
    account: { id: string; code: string; name: string; type: string; normalSide: string; isActive: boolean };
    openingBalance: Balance;
    periodDebit: string;
    periodCredit: string;
    closingDebit: string;
    closingCredit: string;
  }>;
  totals: {
    openingDebit: string;
    openingCredit: string;
    periodDebit: string;
    periodCredit: string;
    closingDebit: string;
    closingCredit: string;
  };
  difference: string;
  isBalanced: boolean;
};
type ProfitLossReport = {
  type: "profit-loss";
  period: Period;
  currencyCode: string | null;
  revenueAccounts: Array<{ id: string; code: string; name: string; amount: string }>;
  expenseAccounts: Array<{ id: string; code: string; name: string; amount: string }>;
  totals: { revenue: string; expenses: string; netResult: string };
  classification: { cogsSeparated: boolean; note: string };
};
type CashFlowReport = {
  type: "cash-flow";
  period: Period;
  currencyCode: string | null;
  accounts: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    isActive: boolean;
    chartAccount: { code: string; name: string };
    openingBalance: string;
    receipts: string;
    payments: string;
    netMovement: string;
    calculatedClosingBalance: string;
    ledgerClosingBalance: string;
    reconciliationDifference: string;
    isReconciled: boolean;
  }>;
  movements: Array<{
    id: string;
    number: string;
    date: string;
    direction: string;
    sourceType: string;
    amount: string;
    currencyCode: string;
    reference: string | null;
    cashAccountName: string;
    cashAccountType: string;
    chartAccountId: string;
    journalEntry: { id: string; number: string; status: string } | null;
  }>;
  totals: {
    openingBalance: string;
    receipts: string;
    payments: string;
    netMovement: string;
    calculatedClosingBalance: string;
    ledgerClosingBalance: string;
    reconciliationDifference: string;
  };
  reconciled: boolean;
};
type SupplierBalancesReport = {
  type: "supplier-balances";
  period: Period;
  currencyCode: string | null;
  rows: Array<{
    supplier: { id: string; code: string; name: string; isActive: boolean };
    openingBalance: string;
    invoices: string;
    payments: string;
    closingBalance: string;
  }>;
  totals: { openingBalance: string; invoices: string; payments: string; closingBalance: string };
  controlAccountReconciliation: {
    account: { id: string; code: string; name: string; normalSide: string; type: string; isActive: boolean; isGroup: boolean };
    controlAccountBalance: string;
    supplierSubledgerBalance: string;
    difference: string;
    isReconciled: boolean;
  } | null;
};
type InventoryValuationReport = {
  type: "inventory-valuation";
  asOf: string;
  currencyCode: string | null;
  rows: Array<{
    id: string;
    warehouse: { id: string; code: string; name: string };
    productName: string;
    variantId: string;
    sku: string;
    onHand: string;
    reserved: string;
    available: string;
    movingAverageUnitCost: string | null;
    inventoryValue: string | null;
    valuationStatus: "VALUED" | "UNVALUED";
  }>;
  warehouses: Array<{
    warehouse: { id: string; code: string; name: string };
    quantity: string;
    knownValue: string;
    unvaluedQuantity: string;
    unvaluedItems: number;
    isFullyValued: boolean;
  }>;
  totals: {
    onHand: string;
    reserved: string;
    available: string;
    knownValue: string;
    totalValue: string | null;
    unvaluedQuantity: string;
    unvaluedItems: number;
    isFullyValued: boolean;
  };
  accountingReconciliation: {
    account: { id: string; code: string; name: string; normalSide: string; type: string; isActive: boolean; isGroup: boolean };
    ledgerBalance: string;
    operationalValue: string | null;
    difference: string | null;
    isReconciled: boolean;
  } | null;
};
type FinancialReport =
  | GeneralLedgerReport
  | TrialBalanceReport
  | ProfitLossReport
  | CashFlowReport
  | SupplierBalancesReport
  | InventoryValuationReport;
type ReportLimitations = {
  customerBalances: { available: boolean; dependency: string };
  cogsBreakdown: { available: boolean; dependency: string };
  historicalInventoryValuation: { available: boolean; currentSnapshotAvailable: boolean; dependency: string };
};
type ApiEnvelope = {
  data?: { report?: FinancialReport; limitations?: ReportLimitations };
  error?: { message?: string };
};
type Notice = { kind: "success" | "error"; message: string } | null;

const REPORTS: Array<{ type: ReportType; label: string; description: string }> = [
  { type: "general-ledger", label: "دفتر الأستاذ", description: "حركة الحسابات والأرصدة الجارية" },
  { type: "trial-balance", label: "ميزان المراجعة", description: "أرصدة الحسابات ومطابقة المدين والدائن" },
  { type: "profit-loss", label: "الأرباح والخسائر", description: "الإيرادات والمصروفات وصافي النتيجة" },
  { type: "cash-flow", label: "التدفقات النقدية", description: "المقبوضات والمدفوعات وأرصدة النقدية والبنوك" },
  { type: "supplier-balances", label: "أرصدة الموردين", description: "الفواتير والمدفوعات والأرصدة المستحقة" },
  { type: "inventory-valuation", label: "تقييم المخزون", description: "الكميات الحالية وقيمتها وفق متوسط التكلفة المحفوظ" },
];

const fieldClass = "min-h-10 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30";
const primaryButton = "inline-flex min-h-10 items-center justify-center rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#403b35] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2";
const secondaryButton = "inline-flex min-h-9 items-center justify-center rounded-[10px] border border-[#d8cfc4] bg-white px-3 py-1.5 text-xs font-medium text-[#51483f] transition hover:bg-[#f6f3ee] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2";
const tableHead = "whitespace-nowrap bg-[#f6f3ee] px-3 py-3 text-right text-xs font-semibold text-[#62594f]";
const tableCell = "whitespace-nowrap border-t border-[#eee9e2] px-3 py-3 text-sm text-[#292724]";

function localDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getInitialRange() {
  const now = new Date();
  return { from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`, to: localDateValue(now) };
}

const INITIAL_REPORT_RANGE = getInitialRange();

function getPresetRange(preset: "today" | "yesterday" | "7days" | "30days" | "month" | "year") {
  const end = new Date();
  const start = new Date(end);
  if (preset === "yesterday") {
    start.setDate(start.getDate() - 1);
    return { from: localDateValue(start), to: localDateValue(start) };
  }
  if (preset === "7days") start.setDate(start.getDate() - 6);
  if (preset === "30days") start.setDate(start.getDate() - 29);
  if (preset === "month") start.setDate(1);
  if (preset === "year") start.setMonth(0, 1);
  return { from: localDateValue(start), to: localDateValue(end) };
}

function formatMoney(value: string | null | undefined, currencyCode: string | null) {
  if (value === null || value === undefined) return "غير متاح";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  const formatted = new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  return currencyCode ? `${formatted} ${currencyCode}` : formatted;
}

function formatQuantity(value: string | null | undefined) {
  if (value === null || value === undefined) return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  return new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 3 }).format(amount);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(date);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function accountTypeLabel(value: string) {
  const labels: Record<string, string> = {
    ASSET: "أصول",
    LIABILITY: "التزامات",
    EQUITY: "حقوق ملكية",
    REVENUE: "إيرادات",
    EXPENSE: "مصروفات",
  };
  return labels[value] ?? value;
}

function movementLabel(value: string) {
  const labels: Record<string, string> = {
    RECEIPT: "مقبوضات",
    PAYMENT: "مدفوعات",
    PURCHASE: "شراء",
    EXPENSE: "مصروف",
    SALE: "بيع",
    ADJUSTMENT: "تسوية",
    INVOICE: "فاتورة",
    REFUND: "استرداد",
  };
  return labels[value] ?? value;
}

function StatusPill({ good, children }: { good: boolean; children: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${good ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#8a5a16]/10 text-[#8a5a16]"}`}>
      {children}
    </span>
  );
}

function MetricCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <article className="min-w-0 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
      <p className="text-xs font-medium text-[#75695d]">{label}</p>
      <p className="mt-2 break-words text-xl font-bold tabular-nums text-[#292724] sm:text-2xl">{value}</p>
      {detail ? <p className="mt-2 text-xs leading-5 text-[#8a7d70]">{detail}</p> : null}
    </article>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="rounded-xl border border-dashed border-[#d8cfc4] bg-white px-4 py-10 text-center text-sm text-[#75695d]">{message}</div>;
}

function TableFrame({ children, label }: { children: ReactNode; label: string }) {
  return <div className="overflow-x-auto rounded-xl border border-[#e8e1d8] bg-white"><table className="w-full min-w-max border-collapse" aria-label={label}>{children}</table></div>;
}

function csvCell(value: string | number | null | undefined) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+@]/.test(text) || /^[\s\u0000-\u001f]*-/.test(text) && !/^-?\d+(?:\.\d+)?$/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function getCsvData(report: FinancialReport): { headers: string[]; rows: Array<Array<string | number | null>>; fileName: string } {
  if (report.type === "general-ledger") {
    if (report.entryDetailsLoaded) {
      return {
        fileName: "nasq-general-ledger-details.csv",
        headers: ["التاريخ", "رقم القيد", "الحساب", "البيان", "مدين", "دائن", "الرصيد المدين", "الرصيد الدائن", "المرجع"],
        rows: report.entries.map((row) => [formatDate(row.date), row.journalNumber, `${row.accountCode} ${row.accountName}`, row.lineDescription ?? row.description, row.debit, row.credit, row.runningBalance.debit, row.runningBalance.credit, row.reference]),
      };
    }
    return {
      fileName: "nasq-general-ledger-accounts.csv",
      headers: ["كود الحساب", "اسم الحساب", "نوع الحساب", "رصيد افتتاحي مدين", "رصيد افتتاحي دائن", "حركة مدينة", "حركة دائنة", "رصيد ختامي مدين", "رصيد ختامي دائن"],
      rows: report.accounts.map((row) => [row.account.code, row.account.name, accountTypeLabel(row.account.type), row.openingBalance.debit, row.openingBalance.credit, row.periodDebit, row.periodCredit, row.closingBalance.debit, row.closingBalance.credit]),
    };
  }
  if (report.type === "trial-balance") return {
    fileName: "nasq-trial-balance.csv",
    headers: ["كود الحساب", "اسم الحساب", "نوع الحساب", "افتتاحي مدين", "افتتاحي دائن", "حركة مدينة", "حركة دائنة", "ختامي مدين", "ختامي دائن"],
    rows: report.rows.map((row) => [row.account.code, row.account.name, accountTypeLabel(row.account.type), row.openingBalance.debit, row.openingBalance.credit, row.periodDebit, row.periodCredit, row.closingDebit, row.closingCredit]),
  };
  if (report.type === "profit-loss") return {
    fileName: "nasq-profit-loss.csv",
    headers: ["التصنيف", "كود الحساب", "اسم الحساب", "القيمة"],
    rows: [
      ...report.revenueAccounts.map((row) => ["إيراد", row.code, row.name, row.amount]),
      ...report.expenseAccounts.map((row) => ["مصروف", row.code, row.name, row.amount]),
    ],
  };
  if (report.type === "cash-flow") return {
    fileName: "nasq-cash-flow.csv",
    headers: ["كود الحساب", "اسم الحساب", "النوع", "رصيد افتتاحي", "مقبوضات", "مدفوعات", "صافي الحركة", "رصيد ختامي دفتري", "فرق المطابقة"],
    rows: report.accounts.map((row) => [row.code, row.name, row.type === "CASH" ? "خزينة" : "بنك", row.openingBalance, row.receipts, row.payments, row.netMovement, row.ledgerClosingBalance, row.reconciliationDifference]),
  };
  if (report.type === "supplier-balances") return {
    fileName: "nasq-supplier-balances.csv",
    headers: ["كود المورد", "اسم المورد", "رصيد افتتاحي", "فواتير الفترة", "مدفوعات الفترة", "رصيد ختامي"],
    rows: report.rows.map((row) => [row.supplier.code, row.supplier.name, row.openingBalance, row.invoices, row.payments, row.closingBalance]),
  };
  return {
    fileName: "nasq-inventory-valuation.csv",
    headers: ["المخزن", "كود المخزن", "المنتج", "SKU", "كمية فعلية", "محجوز", "متاح", "متوسط تكلفة الوحدة", "قيمة المخزون", "حالة التقييم"],
    rows: report.rows.map((row) => [row.warehouse.name, row.warehouse.code, row.productName, row.sku, row.onHand, row.reserved, row.available, row.movingAverageUnitCost, row.inventoryValue, row.valuationStatus === "VALUED" ? "مقيّم" : "دون تكلفة محفوظة"]),
  };
}

function downloadReportCsv(report: FinancialReport) {
  const csv = getCsvData(report);
  const content = `\uFEFF${[csv.headers, ...csv.rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = csv.fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function GeneralLedgerView({ report, selectedAccountId, onSelectAccount, onClearAccount }: {
  report: GeneralLedgerReport;
  selectedAccountId: string | null;
  onSelectAccount: (id: string) => void;
  onClearAccount: () => void;
}) {
  const selectedAccount = report.accounts[0]?.account;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <MetricCard label="إجمالي الحركة المدينة" value={formatMoney(report.totals.periodDebit, report.currencyCode)} />
        <MetricCard label="إجمالي الحركة الدائنة" value={formatMoney(report.totals.periodCredit, report.currencyCode)} />
      </div>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="font-bold text-[#292724]">أرصدة الحسابات</h3><p className="mt-1 text-xs text-[#75695d]">اختر حسابًا لعرض تفاصيل قيوده ورصيده الجاري خلال الفترة.</p></div>
          {selectedAccountId ? <button type="button" className={secondaryButton} onClick={onClearAccount}>عرض جميع الحسابات</button> : null}
        </div>
        {report.accounts.length ? <TableFrame label="أرصدة حسابات دفتر الأستاذ"><thead><tr>
          <th className={tableHead}>كود الحساب</th><th className={tableHead}>اسم الحساب</th><th className={tableHead}>التصنيف</th><th className={tableHead}>افتتاحي مدين</th><th className={tableHead}>افتتاحي دائن</th><th className={tableHead}>حركة مدينة</th><th className={tableHead}>حركة دائنة</th><th className={tableHead}>ختامي مدين</th><th className={tableHead}>ختامي دائن</th><th className={tableHead}>التفاصيل</th>
        </tr></thead><tbody>{report.accounts.map((row) => <tr key={row.account.id} className="hover:bg-[#fcfbf9]">
          <td className={tableCell}>{row.account.code}</td><td className={`${tableCell} font-semibold`}>{row.account.name}</td><td className={tableCell}>{accountTypeLabel(row.account.type)}</td><td className={tableCell}>{formatMoney(row.openingBalance.debit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.openingBalance.credit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.periodDebit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.periodCredit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.closingBalance.debit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.closingBalance.credit, report.currencyCode)}</td><td className={tableCell}><button type="button" className={secondaryButton} onClick={() => onSelectAccount(row.account.id)}>عرض الحركة</button></td>
        </tr>)}</tbody></TableFrame> : <EmptyState message="لا توجد حسابات لها حركات أو أرصدة في الفترة المحددة." />}
      </section>
      {report.entryDetailsLoaded ? <section className="space-y-3">
        <div><h3 className="font-bold text-[#292724]">تفاصيل حركة الحساب</h3><p className="mt-1 text-xs text-[#75695d]">{selectedAccount ? `${selectedAccount.code} · ${selectedAccount.name}` : "الحساب المحدد"}</p></div>
        {report.entries.length ? <TableFrame label="تفاصيل القيود في دفتر الأستاذ"><thead><tr><th className={tableHead}>التاريخ</th><th className={tableHead}>رقم القيد</th><th className={tableHead}>البيان</th><th className={tableHead}>مدين</th><th className={tableHead}>دائن</th><th className={tableHead}>الرصيد مدين</th><th className={tableHead}>الرصيد دائن</th><th className={tableHead}>المرجع</th></tr></thead><tbody>{report.entries.map((row) => <tr key={row.id}>
          <td className={tableCell}>{formatDate(row.date)}</td><td className={tableCell}>{row.journalNumber}</td><td className={`${tableCell} max-w-[280px] whitespace-normal`}>{row.lineDescription || row.description}</td><td className={tableCell}>{formatMoney(row.debit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.credit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.runningBalance.debit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.runningBalance.credit, report.currencyCode)}</td><td className={tableCell}>{row.reference ?? "—"}</td>
        </tr>)}</tbody></TableFrame> : <EmptyState message="لا توجد قيود مرحلة لهذا الحساب خلال الفترة المحددة." />}
      </section> : null}
    </div>
  );
}

function TrialBalanceView({ report }: { report: TrialBalanceReport }) {
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3"><StatusPill good={report.isBalanced}>{report.isBalanced ? "ميزان المراجعة متوازن" : "يوجد فرق في الميزان"}</StatusPill><span className="text-xs text-[#75695d]">الفرق: {formatMoney(report.difference, report.currencyCode)}</span></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <MetricCard label="إجمالي الأرصدة الافتتاحية مدينة" value={formatMoney(report.totals.openingDebit, report.currencyCode)} />
      <MetricCard label="إجمالي حركة الفترة مدينة" value={formatMoney(report.totals.periodDebit, report.currencyCode)} />
      <MetricCard label="إجمالي الأرصدة الختامية مدينة" value={formatMoney(report.totals.closingDebit, report.currencyCode)} />
    </div>
    {report.rows.length ? <TableFrame label="ميزان المراجعة"><thead><tr><th className={tableHead}>كود الحساب</th><th className={tableHead}>اسم الحساب</th><th className={tableHead}>التصنيف</th><th className={tableHead}>افتتاحي مدين</th><th className={tableHead}>افتتاحي دائن</th><th className={tableHead}>حركة مدينة</th><th className={tableHead}>حركة دائنة</th><th className={tableHead}>ختامي مدين</th><th className={tableHead}>ختامي دائن</th></tr></thead><tbody>
      {report.rows.map((row) => <tr key={row.account.id}><td className={tableCell}>{row.account.code}</td><td className={`${tableCell} font-semibold`}>{row.account.name}</td><td className={tableCell}>{accountTypeLabel(row.account.type)}</td><td className={tableCell}>{formatMoney(row.openingBalance.debit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.openingBalance.credit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.periodDebit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.periodCredit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.closingDebit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.closingCredit, report.currencyCode)}</td></tr>)}
      <tr className="bg-[#f6f3ee] font-bold"><td className={tableCell} colSpan={3}>الإجمالي</td><td className={tableCell}>{formatMoney(report.totals.openingDebit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(report.totals.openingCredit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(report.totals.periodDebit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(report.totals.periodCredit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(report.totals.closingDebit, report.currencyCode)}</td><td className={tableCell}>{formatMoney(report.totals.closingCredit, report.currencyCode)}</td></tr>
    </tbody></TableFrame> : <EmptyState message="لا توجد أرصدة أو حركات مسجلة في الفترة المحددة." />}
  </div>;
}

function ProfitLossView({ report }: { report: ProfitLossReport }) {
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3"><MetricCard label="الإيرادات" value={formatMoney(report.totals.revenue, report.currencyCode)} /><MetricCard label="المصروفات" value={formatMoney(report.totals.expenses, report.currencyCode)} /><MetricCard label="صافي النتيجة" value={formatMoney(report.totals.netResult, report.currencyCode)} detail="الإيرادات بعد خصم المصروفات المجمعة" /></div>
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="space-y-3"><h3 className="font-bold text-[#292724]">حسابات الإيرادات</h3>{report.revenueAccounts.length ? <TableFrame label="حسابات الإيرادات"><thead><tr><th className={tableHead}>الكود</th><th className={tableHead}>الحساب</th><th className={tableHead}>القيمة</th></tr></thead><tbody>{report.revenueAccounts.map((row) => <tr key={row.id}><td className={tableCell}>{row.code}</td><td className={tableCell}>{row.name}</td><td className={tableCell}>{formatMoney(row.amount, report.currencyCode)}</td></tr>)}</tbody></TableFrame> : <EmptyState message="لا توجد إيرادات مرحلة في الفترة المحددة." />}</section>
      <section className="space-y-3"><h3 className="font-bold text-[#292724]">حسابات المصروفات</h3>{report.expenseAccounts.length ? <TableFrame label="حسابات المصروفات"><thead><tr><th className={tableHead}>الكود</th><th className={tableHead}>الحساب</th><th className={tableHead}>القيمة</th></tr></thead><tbody>{report.expenseAccounts.map((row) => <tr key={row.id}><td className={tableCell}>{row.code}</td><td className={tableCell}>{row.name}</td><td className={tableCell}>{formatMoney(row.amount, report.currencyCode)}</td></tr>)}</tbody></TableFrame> : <EmptyState message="لا توجد مصروفات مرحلة في الفترة المحددة." />}</section>
    </div>
    <div className="rounded-xl border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-sm leading-7 text-[#735019]"><p className="font-bold">ملاحظة حول تكلفة البضاعة المباعة</p><p className="mt-1">{report.classification.note}</p></div>
  </div>;
}

function CashFlowView({ report }: { report: CashFlowReport }) {
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3"><StatusPill good={report.reconciled}>{report.reconciled ? "مطابقة حسابات النقدية والبنوك" : "توجد فروق تحتاج مراجعة"}</StatusPill><span className="text-xs text-[#75695d]">فرق المطابقة: {formatMoney(report.totals.reconciliationDifference, report.currencyCode)}</span></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><MetricCard label="الرصيد الافتتاحي" value={formatMoney(report.totals.openingBalance, report.currencyCode)} /><MetricCard label="المقبوضات" value={formatMoney(report.totals.receipts, report.currencyCode)} /><MetricCard label="المدفوعات" value={formatMoney(report.totals.payments, report.currencyCode)} /><MetricCard label="صافي الحركة" value={formatMoney(report.totals.netMovement, report.currencyCode)} /><MetricCard label="الرصيد الختامي المحسوب" value={formatMoney(report.totals.calculatedClosingBalance, report.currencyCode)} /><MetricCard label="الرصيد الختامي الدفتري" value={formatMoney(report.totals.ledgerClosingBalance, report.currencyCode)} /></div>
    <section className="space-y-3"><h3 className="font-bold text-[#292724]">مطابقة حسابات الخزينة والبنوك</h3>{report.accounts.length ? <TableFrame label="مطابقة حسابات النقدية"><thead><tr><th className={tableHead}>الحساب</th><th className={tableHead}>النوع</th><th className={tableHead}>افتتاحي</th><th className={tableHead}>مقبوضات</th><th className={tableHead}>مدفوعات</th><th className={tableHead}>ختامي محسوب</th><th className={tableHead}>ختامي دفتري</th><th className={tableHead}>الفرق</th><th className={tableHead}>الحالة</th></tr></thead><tbody>{report.accounts.map((row) => <tr key={row.id}><td className={`${tableCell} font-semibold`}>{row.name}<span className="block text-[11px] text-[#8a7d70]">{row.code} · {row.chartAccount.code}</span></td><td className={tableCell}>{row.type === "CASH" ? "خزينة" : "بنك"}</td><td className={tableCell}>{formatMoney(row.openingBalance, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.receipts, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.payments, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.calculatedClosingBalance, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.ledgerClosingBalance, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.reconciliationDifference, report.currencyCode)}</td><td className={tableCell}><StatusPill good={row.isReconciled}>{row.isReconciled ? "مطابق" : "مراجعة"}</StatusPill></td></tr>)}</tbody></TableFrame> : <EmptyState message="لا توجد حسابات خزينة أو بنوك مسجلة." />}</section>
    <section className="space-y-3"><h3 className="font-bold text-[#292724]">حركات النقدية خلال الفترة</h3>{report.movements.length ? <TableFrame label="حركات النقدية"><thead><tr><th className={tableHead}>التاريخ</th><th className={tableHead}>رقم الحركة</th><th className={tableHead}>الحساب</th><th className={tableHead}>النوع</th><th className={tableHead}>المبلغ</th><th className={tableHead}>القيد المرتبط</th><th className={tableHead}>المرجع</th></tr></thead><tbody>{report.movements.map((row) => <tr key={row.id}><td className={tableCell}>{formatDate(row.date)}</td><td className={tableCell}>{row.number}</td><td className={tableCell}>{row.cashAccountName}</td><td className={tableCell}>{movementLabel(row.direction)}</td><td className={tableCell}>{formatMoney(row.amount, row.currencyCode)}</td><td className={tableCell}>{row.journalEntry?.number ?? "—"}</td><td className={tableCell}>{row.reference ?? "—"}</td></tr>)}</tbody></TableFrame> : <EmptyState message="لا توجد حركات نقدية خلال الفترة المحددة." />}</section>
  </div>;
}

function SupplierBalancesView({ report }: { report: SupplierBalancesReport }) {
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="الرصيد الافتتاحي" value={formatMoney(report.totals.openingBalance, report.currencyCode)} /><MetricCard label="فواتير الفترة" value={formatMoney(report.totals.invoices, report.currencyCode)} /><MetricCard label="مدفوعات الفترة" value={formatMoney(report.totals.payments, report.currencyCode)} /><MetricCard label="الرصيد الختامي" value={formatMoney(report.totals.closingBalance, report.currencyCode)} /></div>
    {report.controlAccountReconciliation ? <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4"><StatusPill good={report.controlAccountReconciliation.isReconciled}>{report.controlAccountReconciliation.isReconciled ? "دفتر الموردين مطابق للحساب الرقابي" : "دفتر الموردين يحتاج مراجعة"}</StatusPill><span className="text-xs text-[#75695d]">{report.controlAccountReconciliation.account.code} · {report.controlAccountReconciliation.account.name}</span><span className="text-xs text-[#75695d]">فرق المطابقة: {formatMoney(report.controlAccountReconciliation.difference, report.currencyCode)}</span></div> : <div className="rounded-xl border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-sm leading-6 text-[#735019]">لا يوجد حساب رقابي مرتبط بالموردين في دليل الحسابات؛ يظهر رصيد دفتر الموردين دون مطابقة حساب رقابي.</div>}
    {report.rows.length ? <TableFrame label="أرصدة الموردين"><thead><tr><th className={tableHead}>كود المورد</th><th className={tableHead}>اسم المورد</th><th className={tableHead}>الحالة</th><th className={tableHead}>رصيد افتتاحي</th><th className={tableHead}>فواتير الفترة</th><th className={tableHead}>مدفوعات الفترة</th><th className={tableHead}>رصيد ختامي</th></tr></thead><tbody>{report.rows.map((row) => <tr key={row.supplier.id}><td className={tableCell}>{row.supplier.code}</td><td className={`${tableCell} font-semibold`}>{row.supplier.name}</td><td className={tableCell}>{row.supplier.isActive ? "نشط" : "غير نشط"}</td><td className={tableCell}>{formatMoney(row.openingBalance, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.invoices, report.currencyCode)}</td><td className={tableCell}>{formatMoney(row.payments, report.currencyCode)}</td><td className={`${tableCell} font-bold`}>{formatMoney(row.closingBalance, report.currencyCode)}</td></tr>)}</tbody></TableFrame> : <EmptyState message="لا توجد سجلات موردين لعرضها." />}
  </div>;
}

function InventoryValuationView({ report }: { report: InventoryValuationReport }) {
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3"><span className="text-xs text-[#75695d]">لقطة المخزون حتى: {formatDateTime(report.asOf)}</span><StatusPill good={report.totals.isFullyValued}>{report.totals.isFullyValued ? "جميع البنود لها تكلفة" : `${report.totals.unvaluedItems} بند دون تكلفة محفوظة`}</StatusPill></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="الكمية الفعلية" value={formatQuantity(report.totals.onHand)} /><MetricCard label="الكمية المحجوزة" value={formatQuantity(report.totals.reserved)} /><MetricCard label="الكمية المتاحة" value={formatQuantity(report.totals.available)} /><MetricCard label={report.totals.isFullyValued ? "قيمة المخزون" : "القيمة المعروفة"} value={formatMoney(report.totals.totalValue ?? report.totals.knownValue, report.currencyCode)} detail={report.totals.isFullyValued ? "محسوبة من متوسط التكلفة المحفوظ" : `كمية دون تقييم: ${formatQuantity(report.totals.unvaluedQuantity)}`} /></div>
    {report.accountingReconciliation ? <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4"><StatusPill good={report.accountingReconciliation.isReconciled}>{report.accountingReconciliation.isReconciled ? "تقييم المخزون مطابق للحساب" : "تقييم المخزون غير مطابق أو غير مكتمل"}</StatusPill><span className="text-xs text-[#75695d]">{report.accountingReconciliation.account.code} · {report.accountingReconciliation.account.name}</span><span className="text-xs text-[#75695d]">الرصيد الدفتري: {formatMoney(report.accountingReconciliation.ledgerBalance, report.currencyCode)}</span><span className="text-xs text-[#75695d]">الفرق: {formatMoney(report.accountingReconciliation.difference, report.currencyCode)}</span></div> : <div className="rounded-xl border border-[#e8d6b7] bg-[#fbf6eb] p-4 text-sm leading-6 text-[#735019]">لا يوجد حساب مخزون رقابي مرتبط في دليل الحسابات؛ قيمة المخزون معروضة من سجل الأرصدة التشغيلي.</div>}
    {report.warehouses.length ? <section className="space-y-3"><h3 className="font-bold text-[#292724]">ملخص المخازن</h3><TableFrame label="ملخص تقييم المخزون حسب المخزن"><thead><tr><th className={tableHead}>المخزن</th><th className={tableHead}>الكمية الفعلية</th><th className={tableHead}>القيمة المعروفة</th><th className={tableHead}>كمية دون تقييم</th><th className={tableHead}>الحالة</th></tr></thead><tbody>{report.warehouses.map((row) => <tr key={row.warehouse.id}><td className={`${tableCell} font-semibold`}>{row.warehouse.name}<span className="block text-[11px] text-[#8a7d70]">{row.warehouse.code}</span></td><td className={tableCell}>{formatQuantity(row.quantity)}</td><td className={tableCell}>{formatMoney(row.knownValue, report.currencyCode)}</td><td className={tableCell}>{formatQuantity(row.unvaluedQuantity)}</td><td className={tableCell}><StatusPill good={row.isFullyValued}>{row.isFullyValued ? "مكتمل" : `${row.unvaluedItems} بند غير مقيّم`}</StatusPill></td></tr>)}</tbody></TableFrame></section> : null}
    {report.rows.length ? <section className="space-y-3"><h3 className="font-bold text-[#292724]">تفاصيل تقييم المنتجات والمتغيرات</h3><TableFrame label="تفاصيل تقييم المنتجات"><thead><tr><th className={tableHead}>المنتج</th><th className={tableHead}>المخزن</th><th className={tableHead}>SKU</th><th className={tableHead}>فعلي</th><th className={tableHead}>محجوز</th><th className={tableHead}>متاح</th><th className={tableHead}>متوسط التكلفة</th><th className={tableHead}>القيمة</th><th className={tableHead}>الحالة</th></tr></thead><tbody>{report.rows.map((row) => <tr key={row.id}><td className={`${tableCell} font-semibold`}>{row.productName}</td><td className={tableCell}>{row.warehouse.name}</td><td className={tableCell}>{row.sku}</td><td className={tableCell}>{formatQuantity(row.onHand)}</td><td className={tableCell}>{formatQuantity(row.reserved)}</td><td className={tableCell}>{formatQuantity(row.available)}</td><td className={tableCell}>{row.movingAverageUnitCost ?? "—"}</td><td className={tableCell}>{formatMoney(row.inventoryValue, report.currencyCode)}</td><td className={tableCell}><StatusPill good={row.valuationStatus === "VALUED"}>{row.valuationStatus === "VALUED" ? "مقيّم" : "دون تكلفة"}</StatusPill></td></tr>)}</tbody></TableFrame></section> : <EmptyState message="لا توجد كميات فعلية موجبة في المخزون الحالي." />}
  </div>;
}

export function FinancialReportsManagement() {
  const [activeType, setActiveType] = useState<ReportType>("general-ledger");
  const [fromDate, setFromDate] = useState(INITIAL_REPORT_RANGE.from);
  const [toDate, setToDate] = useState(INITIAL_REPORT_RANGE.to);
  const [appliedFrom, setAppliedFrom] = useState(INITIAL_REPORT_RANGE.from);
  const [appliedTo, setAppliedTo] = useState(INITIAL_REPORT_RANGE.to);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [report, setReport] = useState<FinancialReport | null>(null);
  const [limitations, setLimitations] = useState<ReportLimitations | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadReport() {
      try {
        const params = new URLSearchParams({ type: activeType, from: appliedFrom, to: appliedTo });
        if (activeType === "general-ledger" && selectedAccountId) params.set("accountId", selectedAccountId);
        const response = await fetch(`/api/admin/finance/reports?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json() as ApiEnvelope;
        if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تحميل التقرير المالي.");
        if (!payload.data?.report) throw new Error("استجابة التقرير غير مكتملة.");
        setReport(payload.data.report);
        setLimitations(payload.data.limitations ?? null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setReport(null);
        setNotice({ kind: "error", message: error instanceof Error ? error.message : "حدث خطأ أثناء تحميل التقرير." });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadReport();
    return () => controller.abort();
  }, [activeType, appliedFrom, appliedTo, selectedAccountId]);

  function chooseReport(type: ReportType) {
    if (type === activeType && selectedAccountId === null) return;
    setLoading(true);
    setNotice(null);
    setActiveType(type);
    setSelectedAccountId(null);
  }

  function selectAccount(id: string) {
    if (id === selectedAccountId) return;
    setLoading(true);
    setNotice(null);
    setSelectedAccountId(id);
  }

  function clearSelectedAccount() {
    if (selectedAccountId === null) return;
    setLoading(true);
    setNotice(null);
    setSelectedAccountId(null);
  }

  function applyRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (fromDate > toDate) {
      setNotice({ kind: "error", message: "تاريخ البداية يجب ألا يكون بعد تاريخ النهاية." });
      return;
    }
    if (fromDate !== appliedFrom || toDate !== appliedTo) {
      setLoading(true);
      setNotice(null);
      setSelectedAccountId(null);
      setAppliedFrom(fromDate);
      setAppliedTo(toDate);
    }
  }

  function choosePreset(preset: "today" | "yesterday" | "7days" | "30days" | "month" | "year") {
    const range = getPresetRange(preset);
    setFromDate(range.from);
    setToDate(range.to);
  }

  const activeLabel = REPORTS.find((item) => item.type === activeType)?.label ?? "التقارير المالية";
  const canExport = Boolean(report) && !loading;

  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex flex-col gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div><p className="text-sm font-bold text-[#292724]">مركز التقارير</p><p className="mt-1 text-xs text-[#75695d]">اختر التقرير والفترة المطلوبة. يتم تحميل النتائج من القيود والسجلات المصدرية.</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={!canExport} onClick={() => report && downloadReportCsv(report)} className={secondaryButton}>تصدير CSV</button><button type="button" disabled={!canExport} onClick={() => window.print()} className={primaryButton}>طباعة / حفظ PDF</button></div>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6 print:hidden" role="tablist" aria-label="أنواع التقارير المالية">
        {REPORTS.map((item) => {
          const active = item.type === activeType;
          return <button key={item.type} type="button" role="tab" aria-selected={active} onClick={() => chooseReport(item.type)} className={`min-h-[88px] rounded-xl border p-3 text-right transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2 ${active ? "border-[#292724] bg-[#292724] text-white" : "border-[#e8e1d8] bg-white text-[#292724] hover:bg-[#f6f3ee]"}`}>
            <span className="block text-sm font-bold">{item.label}</span><span className={`mt-2 block text-[11px] leading-5 ${active ? "text-white/75" : "text-[#75695d]"}`}>{item.description}</span>
          </button>;
        })}
      </div>

      {activeType !== "inventory-valuation" ? <form onSubmit={applyRange} className="space-y-3 rounded-xl border border-[#e8e1d8] bg-white p-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-bold text-[#292724]">الفترة الزمنية</h3><p className="mt-1 text-xs text-[#75695d]">يتم احتساب التقرير من بداية اليوم المحدد إلى نهاية يوم النهاية.</p></div><div className="flex flex-wrap gap-1.5">{([ ["today", "اليوم"], ["yesterday", "أمس"], ["7days", "7 أيام"], ["30days", "30 يومًا"], ["month", "هذا الشهر"], ["year", "هذا العام"] ] as const).map(([preset, label]) => <button key={preset} type="button" onClick={() => choosePreset(preset)} className="rounded-full border border-[#e8e1d8] px-3 py-1.5 text-[11px] text-[#62594f] transition hover:bg-[#f6f3ee]">{label}</button>)}</div></div>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><label className="block text-xs font-medium text-[#62594f]">من تاريخ<input type="date" required value={fromDate} max={toDate} onChange={(event) => setFromDate(event.target.value)} className={`${fieldClass} mt-1`} /></label><label className="block text-xs font-medium text-[#62594f]">إلى تاريخ<input type="date" required value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} className={`${fieldClass} mt-1`} /></label><button type="submit" disabled={loading} className={primaryButton}>تطبيق الفترة</button></div>
      </form> : <div className="rounded-xl border border-[#e8e1d8] bg-white p-4 text-sm text-[#75695d]"><span className="font-semibold text-[#292724]">تقييم المخزون:</span> يعرض لقطة الرصيد الحالية، ولا يعيد بناء تقييم تاريخ سابق.</div>}

      {notice ? <div role="alert" className="rounded-xl border border-[#a33a32]/25 bg-[#a33a32]/5 p-3 text-sm text-[#a33a32]">{notice.message}</div> : null}

      <section className="space-y-4" aria-label={activeLabel} aria-live="polite">
        <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-semibold text-[#8a7969]">التقرير الحالي</p><h2 className="mt-1 text-xl font-bold text-[#292724]">{activeLabel}</h2>{activeType !== "inventory-valuation" ? <p className="mt-1 text-xs text-[#75695d]">من {formatDate(`${appliedFrom}T00:00:00`)} إلى {formatDate(`${appliedTo}T00:00:00`)}</p> : null}</div><span className="text-[11px] text-[#8a7d70]">تُعرض القيم المسجلة فقط في المصادر المالية والمخزنية.</span></div>
        {loading ? <div className="grid gap-3 sm:grid-cols-2"><div className="h-28 animate-pulse rounded-xl border border-[#e8e1d8] bg-white" /><div className="h-28 animate-pulse rounded-xl border border-[#e8e1d8] bg-white" /><div className="h-64 animate-pulse rounded-xl border border-[#e8e1d8] bg-white sm:col-span-2" /></div> : null}
        {!loading && report?.type === "general-ledger" ? <GeneralLedgerView report={report} selectedAccountId={selectedAccountId} onSelectAccount={selectAccount} onClearAccount={clearSelectedAccount} /> : null}
        {!loading && report?.type === "trial-balance" ? <TrialBalanceView report={report} /> : null}
        {!loading && report?.type === "profit-loss" ? <ProfitLossView report={report} /> : null}
        {!loading && report?.type === "cash-flow" ? <CashFlowView report={report} /> : null}
        {!loading && report?.type === "supplier-balances" ? <SupplierBalancesView report={report} /> : null}
        {!loading && report?.type === "inventory-valuation" ? <InventoryValuationView report={report} /> : null}
        {!loading && !report && !notice ? <EmptyState message="لا توجد بيانات متاحة لعرض التقرير." /> : null}
      </section>

      {limitations ? <section className="space-y-3 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5 print:hidden">
        <div><h3 className="font-bold text-[#292724]">نطاق البيانات والاعتماديات</h3><p className="mt-1 text-xs text-[#75695d]">توضيح البنود التي لم تُربط بعد بمصادر محاسبية مكتملة.</p></div>
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="rounded-lg bg-[#f6f3ee] p-3"><StatusPill good={limitations.customerBalances.available}>{limitations.customerBalances.available ? "متاح" : "غير متاح بعد"}</StatusPill><p className="mt-2 text-sm font-semibold text-[#292724]">أرصدة العملاء</p><p className="mt-1 text-xs leading-6 text-[#75695d]">{limitations.customerBalances.dependency}</p></div>
          <div className="rounded-lg bg-[#f6f3ee] p-3"><StatusPill good={limitations.cogsBreakdown.available}>{limitations.cogsBreakdown.available ? "متاح" : "غير متاح بعد"}</StatusPill><p className="mt-2 text-sm font-semibold text-[#292724]">تفصيل تكلفة البضاعة المباعة</p><p className="mt-1 text-xs leading-6 text-[#75695d]">{limitations.cogsBreakdown.dependency}</p></div>
          <div className="rounded-lg bg-[#f6f3ee] p-3"><StatusPill good={limitations.historicalInventoryValuation.currentSnapshotAvailable}>{limitations.historicalInventoryValuation.currentSnapshotAvailable ? "اللقطة الحالية متاحة" : "غير متاح"}</StatusPill><p className="mt-2 text-sm font-semibold text-[#292724]">التقييم التاريخي للمخزون</p><p className="mt-1 text-xs leading-6 text-[#75695d]">{limitations.historicalInventoryValuation.dependency}</p></div>
        </div>
      </section> : null}
      <p className="text-[11px] leading-6 text-[#8a7d70] print:hidden">يمكن حفظ التقرير بصيغة PDF من نافذة الطباعة، كما يمكن فتح ملف CSV في برامج الجداول الإلكترونية. تصدير Excel بصيغة XLSX غير مضاف في هذه الحزمة.</p>
    </div>
  );
}

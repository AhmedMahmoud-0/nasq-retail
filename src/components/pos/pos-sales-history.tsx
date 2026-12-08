"use client";

import { useEffect, useMemo, useState } from "react";

type PaymentMethodOption = { id: string; name: string; code: string };
type CashierOption = { id: string; name: string };
type SalePaymentSummary = {
  amount: string;
  reference: string | null;
  cashAccountName: string;
  cashAccountType: "CASH" | "BANK";
  paymentMethodId: string;
  paymentMethodCode: string;
  paymentMethodName: string;
} | null;
type SaleListRow = {
  id: string;
  number: string;
  status: string;
  soldAt: string;
  cashierName: string;
  cashierSessionNumber: string | null;
  currencyCode: string;
  subtotal: string;
  discountTotal: string;
  total: string;
  itemCount: number;
  payment: SalePaymentSummary;
};
type SalesHistoryData = {
  sales: SaleListRow[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasPreviousPage: boolean;
    hasNextPage: boolean;
  };
  summary: { salesCount: number; subtotal: string; discounts: string; total: string; currencyCode: string };
  filters: { paymentMethods: PaymentMethodOption[]; cashiers: CashierOption[] };
};
type SaleDetails = {
  id: string;
  storeName: string;
  number: string;
  status: string;
  soldAt: string;
  cashier: { id: string | null; name: string };
  cashierName: string;
  cashierSession: { id: string; number: string } | null;
  warehouse: { id: string; code: string; name: string };
  currencyCode: string;
  subtotal: string;
  discountTotal: string;
  total: string;
  items: Array<{
    id: string;
    productName: string;
    sku: string;
    quantity: string;
    unitPrice: string;
    discountPercent: string;
    subtotal: string;
    discountAmount: string;
    total: string;
  }>;
  payment: {
    id: string;
    number: string;
    amount: string;
    reference: string | null;
    occurredAt: string;
    cashAccount: { id: string; name: string; type: "CASH" | "BANK" };
    paymentMethod: { id: string; code: string; name: string };
  } | null;
};

type AppliedFilters = {
  search: string;
  from: string;
  to: string;
  paymentMethodId: string;
  cashierUserId: string;
};

const EMPTY_FILTERS: AppliedFilters = {
  search: "",
  from: "",
  to: "",
  paymentMethodId: "",
  cashierUserId: "",
};

const fieldClass = "min-h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30";
const primaryButton = "inline-flex min-h-10 items-center justify-center rounded-[10px] bg-[#292724] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#403b35] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2";
const secondaryButton = "inline-flex min-h-10 items-center justify-center rounded-[10px] border border-[#d8cfc4] bg-white px-4 py-2 text-sm font-medium text-[#51483f] transition hover:bg-[#f6f3ee] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] focus-visible:ring-offset-2";
const tableHead = "whitespace-nowrap bg-[#f6f3ee] px-3 py-3 text-right text-xs font-semibold text-[#62594f]";
const tableCell = "border-t border-[#eee9e2] px-3 py-3 text-sm text-[#292724]";

function formatMoney(value: string, currencyCode: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("ar-EG", { style: "currency", currency: currencyCode, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currencyCode}`;
  }
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });
}

function formatQuantity(value: string): string {
  const quantity = Number(value);
  return Number.isFinite(quantity) ? new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 3 }).format(quantity) : "—";
}

function StatusLabel({ status }: { status: string }) {
  const label = status === "COMPLETED" ? "مكتملة" : status;
  return <span className="inline-flex rounded-full bg-[#2f6b4f]/10 px-2.5 py-1 text-xs font-semibold text-[#2f6b4f]">{label}</span>;
}

export function PosSalesHistory({ canViewAllCashiers }: { canViewAllCashiers: boolean }) {
  const [draftFilters, setDraftFilters] = useState<AppliedFilters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<AppliedFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState<SalesHistoryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [details, setDetails] = useState<SaleDetails | null>(null);
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [printPaperSize, setPrintPaperSize] = useState<"58mm" | "80mm" | "A4">("80mm");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (appliedFilters.search) params.set("search", appliedFilters.search);
    if (appliedFilters.from) params.set("from", appliedFilters.from);
    if (appliedFilters.to) params.set("to", appliedFilters.to);
    if (appliedFilters.paymentMethodId) params.set("paymentMethodId", appliedFilters.paymentMethodId);
    if (canViewAllCashiers && appliedFilters.cashierUserId) params.set("cashierUserId", appliedFilters.cashierUserId);
    params.set("page", String(page));
    params.set("pageSize", "20");
    return params.toString();
  }, [appliedFilters, canViewAllCashiers, page]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/pos/sales?${queryString}`, { method: "GET", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as { data?: SalesHistoryData; error?: { message?: string } };
        if (!response.ok || !body.data) throw new Error(body.error?.message ?? "تعذر تحميل سجل المبيعات.");
        return body.data;
      })
      .then((result) => {
        setData(result);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "تعذر تحميل سجل المبيعات.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [queryString, refreshKey]);

  useEffect(() => {
    if (!selectedSaleId) return;
    const controller = new AbortController();
    void fetch(`/api/pos/sales/${encodeURIComponent(selectedSaleId)}`, { method: "GET", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as { data?: { sale?: SaleDetails }; error?: { message?: string } };
        if (!response.ok || !body.data?.sale) throw new Error(body.error?.message ?? "تعذر تحميل تفاصيل عملية البيع.");
        return body.data.sale;
      })
      .then((sale) => {
        setDetails(sale);
        setDetailsError(null);
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setDetailsError(caught instanceof Error ? caught.message : "تعذر تحميل تفاصيل عملية البيع.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsDetailsLoading(false);
      });
    return () => controller.abort();
  }, [selectedSaleId]);

  function applyFilters() {
    setIsLoading(true);
    setError(null);
    setPage(1);
    setAppliedFilters({
      search: draftFilters.search.trim(),
      from: draftFilters.from,
      to: draftFilters.to,
      paymentMethodId: draftFilters.paymentMethodId,
      cashierUserId: draftFilters.cashierUserId,
    });
    setRefreshKey((current) => current + 1);
  }

  function resetFilters() {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setPage(1);
    setIsLoading(true);
    setError(null);
    setRefreshKey((current) => current + 1);
  }

  function openDetails(saleId: string) {
    setDetails(null);
    setDetailsError(null);
    setIsDetailsLoading(true);
    setSelectedSaleId(saleId);
  }

  function closeDetails() {
    setSelectedSaleId(null);
    setDetails(null);
    setDetailsError(null);
    setIsDetailsLoading(false);
  }

  function changePage(nextPage: number) {
    setPage(nextPage);
    setIsLoading(true);
    setError(null);
  }

  const printContentWidth = printPaperSize === "A4" ? "190mm" : printPaperSize;

  return (
    <div className="space-y-5" dir="rtl">
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="ملخص النتائج">
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs font-medium text-[#75695d]">عدد عمليات البيع</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#292724]">{data?.summary.salesCount ?? "—"}</p>
        </article>
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs font-medium text-[#75695d]">إجمالي قبل الخصم</p>
          <p className="mt-2 text-xl font-bold tabular-nums text-[#292724]">{data ? formatMoney(data.summary.subtotal, data.summary.currencyCode) : "—"}</p>
        </article>
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs font-medium text-[#75695d]">صافي المبيعات بعد الخصم</p>
          <p className="mt-2 text-xl font-bold tabular-nums text-[#292724]">{data ? formatMoney(data.summary.total, data.summary.currencyCode) : "—"}</p>
          <p className="mt-1 text-xs text-[#75695d]">الخصومات: {data ? formatMoney(data.summary.discounts, data.summary.currencyCode) : "—"}</p>
        </article>
      </section>

      <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5" aria-label="فلاتر سجل المبيعات">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-[#292724]">البحث والتصفية</h2>
            <p className="mt-1 text-xs text-[#75695d]">ابحث برقم البيع أو اسم المنتج أو SKU أو الكاشير أو رقم الوردية.</p>
          </div>
          <button type="button" onClick={() => { setIsLoading(true); setError(null); setRefreshKey((current) => current + 1); }} className={secondaryButton}>تحديث السجل</button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="block xl:col-span-2">
            <span className="mb-2 block text-xs font-medium text-[#62594f]">بحث عام</span>
            <input value={draftFilters.search} onChange={(event) => setDraftFilters((current) => ({ ...current, search: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") applyFilters(); }} placeholder="رقم البيع، المنتج، SKU، الكاشير…" className={fieldClass} maxLength={100} />
          </label>
          <label className="block"><span className="mb-2 block text-xs font-medium text-[#62594f]">من تاريخ</span><input type="date" value={draftFilters.from} onChange={(event) => setDraftFilters((current) => ({ ...current, from: event.target.value }))} className={fieldClass} /></label>
          <label className="block"><span className="mb-2 block text-xs font-medium text-[#62594f]">إلى تاريخ</span><input type="date" value={draftFilters.to} onChange={(event) => setDraftFilters((current) => ({ ...current, to: event.target.value }))} className={fieldClass} /></label>
          <label className="block"><span className="mb-2 block text-xs font-medium text-[#62594f]">طريقة الدفع</span><select value={draftFilters.paymentMethodId} onChange={(event) => setDraftFilters((current) => ({ ...current, paymentMethodId: event.target.value }))} className={fieldClass}><option value="">كل طرق الدفع</option>{(data?.filters.paymentMethods ?? []).map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></label>
          {canViewAllCashiers ? <label className="block"><span className="mb-2 block text-xs font-medium text-[#62594f]">الكاشير</span><select value={draftFilters.cashierUserId} onChange={(event) => setDraftFilters((current) => ({ ...current, cashierUserId: event.target.value }))} className={fieldClass}><option value="">كل الكاشيرين</option>{(data?.filters.cashiers ?? []).map((cashier) => <option key={cashier.id} value={cashier.id}>{cashier.name}</option>)}</select></label> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={applyFilters} className={primaryButton}>تطبيق الفلاتر</button>
          <button type="button" onClick={resetFilters} className={secondaryButton}>إعادة ضبط</button>
        </div>
      </section>

      {error ? <div role="alert" className="rounded-lg border border-[#a33a32]/25 bg-[#a33a32]/5 px-4 py-3 text-sm leading-6 text-[#a33a32]">{error}</div> : null}
      {isLoading ? <div role="status" className="rounded-xl border border-[#e8e1d8] bg-white px-4 py-8 text-center text-sm text-[#75695d]">جارٍ تحميل سجل المبيعات…</div> : null}

      {!isLoading && !error && data?.sales.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#b6a38f] bg-white px-5 py-14 text-center">
          <h2 className="font-semibold text-[#292724]">لا توجد عمليات بيع مطابقة</h2>
          <p className="mt-2 text-sm leading-6 text-[#75695d]">غيّر فلاتر البحث أو راجع تاريخ عمليات البيع المسجلة.</p>
        </div>
      ) : null}

      {!isLoading && !error && data && data.sales.length > 0 ? (
        <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e1d8] px-4 py-3 sm:px-5">
            <div><h2 className="font-semibold text-[#292724]">عمليات البيع</h2><p className="mt-1 text-xs text-[#75695d]">{data.pagination.totalItems} عملية · الصفحة {data.pagination.page} من {data.pagination.totalPages}</p></div>
            <span className="rounded-full bg-[#f6f3ee] px-3 py-1.5 text-xs text-[#75695d]">الأحدث أولًا</span>
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[920px] border-collapse text-right">
              <thead><tr><th className={tableHead}>رقم البيع / التاريخ</th><th className={tableHead}>الكاشير / الوردية</th><th className={tableHead}>الأصناف</th><th className={tableHead}>التحصيل</th><th className={tableHead}>الإجمالي</th><th className={tableHead}>الحالة</th><th className={tableHead}>التفاصيل</th></tr></thead>
              <tbody>{data.sales.map((sale) => <tr key={sale.id} className="transition hover:bg-[#fdfcfb]"><td className={tableCell}><p className="font-semibold" dir="ltr">{sale.number}</p><p className="mt-1 text-xs text-[#75695d]">{formatDate(sale.soldAt)}</p></td><td className={tableCell}><p>{sale.cashierName}</p><p className="mt-1 text-xs text-[#75695d]" dir="ltr">{sale.cashierSessionNumber ?? "—"}</p></td><td className={tableCell}>{sale.itemCount} صنف</td><td className={tableCell}><p>{sale.payment?.paymentMethodName ?? "غير متاح"}</p><p className="mt-1 text-xs text-[#75695d]">{sale.payment?.cashAccountName ?? "—"}</p></td><td className={tableCell}><strong className="font-bold">{formatMoney(sale.total, sale.currencyCode)}</strong></td><td className={tableCell}><StatusLabel status={sale.status} /></td><td className={tableCell}><button type="button" onClick={() => openDetails(sale.id)} className="rounded-lg border border-[#d8cfc4] px-3 py-2 text-xs font-semibold text-[#51483f] hover:bg-[#f6f3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]">عرض التفاصيل</button></td></tr>)}</tbody>
            </table>
          </div>
          <div className="divide-y divide-[#eee9e2] md:hidden">
            {data.sales.map((sale) => <article key={sale.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3"><div><p className="font-bold text-[#292724]" dir="ltr">{sale.number}</p><p className="mt-1 text-xs text-[#75695d]">{formatDate(sale.soldAt)}</p></div><StatusLabel status={sale.status} /></div>
              <div className="grid grid-cols-2 gap-3 text-sm"><div><p className="text-xs text-[#75695d]">الكاشير</p><p className="mt-1 font-medium">{sale.cashierName}</p></div><div><p className="text-xs text-[#75695d]">الوردية</p><p className="mt-1 font-medium" dir="ltr">{sale.cashierSessionNumber ?? "—"}</p></div><div><p className="text-xs text-[#75695d]">الأصناف</p><p className="mt-1 font-medium">{sale.itemCount}</p></div><div><p className="text-xs text-[#75695d]">طريقة الدفع</p><p className="mt-1 font-medium">{sale.payment?.paymentMethodName ?? "غير متاح"}</p></div></div>
              <div className="flex items-center justify-between border-t border-[#eee9e2] pt-3"><strong className="text-base text-[#292724]">{formatMoney(sale.total, sale.currencyCode)}</strong><button type="button" onClick={() => openDetails(sale.id)} className={secondaryButton}>عرض التفاصيل</button></div>
            </article>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8e1d8] px-4 py-4 sm:px-5">
            <p className="text-xs text-[#75695d]">عرض {data.sales.length} من أصل {data.pagination.totalItems} عملية</p>
            <div className="flex items-center gap-2"><button type="button" onClick={() => changePage(page - 1)} disabled={!data.pagination.hasPreviousPage || isLoading} className={secondaryButton}>السابق</button><span className="min-w-20 text-center text-xs tabular-nums text-[#75695d]">{page} / {data.pagination.totalPages}</span><button type="button" onClick={() => changePage(page + 1)} disabled={!data.pagination.hasNextPage || isLoading} className={secondaryButton}>التالي</button></div>
          </div>
        </section>
      ) : null}

      {selectedSaleId ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#292724]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5">
          <section role="dialog" aria-modal="true" aria-labelledby="pos-sale-details-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-[#e8e1d8] bg-[#fdfcfb] p-4 shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e8e1d8] pb-4"><div><p className="text-xs font-semibold text-[#8a7969]">تفاصيل عملية البيع</p><h2 id="pos-sale-details-title" className="mt-1 text-xl font-bold text-[#292724]">{details?.number ?? "تحميل التفاصيل"}</h2></div><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={closeDetails} className="rounded-lg border border-[#e8e1d8] bg-white px-3 py-2 text-sm text-[#75695d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]">إغلاق</button></div></div>
            {isDetailsLoading ? <p role="status" className="py-12 text-center text-sm text-[#75695d]">جارٍ تحميل تفاصيل عملية البيع…</p> : null}
            {detailsError ? <p role="alert" className="my-4 rounded-lg border border-[#a33a32]/20 bg-[#a33a32]/5 px-3 py-2.5 text-sm text-[#a33a32]">{detailsError}</p> : null}
            {details ? <div className="space-y-5 pt-4">
              <div className="no-print flex flex-wrap items-end justify-between gap-3 rounded-lg border border-[#e8e1d8] bg-white p-3">
                <label className="block min-w-36 flex-1"><span className="mb-2 block text-xs font-medium text-[#62594f]">مقاس الإيصال</span><select value={printPaperSize} onChange={(event) => setPrintPaperSize(event.target.value as "58mm" | "80mm" | "A4")} className={fieldClass}><option value="58mm">حراري 58 مم</option><option value="80mm">حراري 80 مم</option><option value="A4">A4</option></select></label>
                <button type="button" onClick={() => window.print()} className={primaryButton}>إعادة طباعة الإيصال</button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-[11px] text-[#75695d]">تاريخ البيع</p><p className="mt-1 text-xs font-semibold text-[#292724]">{formatDate(details.soldAt)}</p></div><div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-[11px] text-[#75695d]">الكاشير</p><p className="mt-1 text-sm font-semibold text-[#292724]">{details.cashierName}</p></div><div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-[11px] text-[#75695d]">الوردية</p><p className="mt-1 text-sm font-semibold text-[#292724]" dir="ltr">{details.cashierSession?.number ?? "—"}</p></div><div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-[11px] text-[#75695d]">المخزن</p><p className="mt-1 text-sm font-semibold text-[#292724]">{details.warehouse.name}</p></div></div>
              <div className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white"><div className="border-b border-[#e8e1d8] px-4 py-3"><h3 className="font-semibold text-[#292724]">الأصناف المباعة</h3></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-right"><thead><tr><th className={tableHead}>الصنف / SKU</th><th className={tableHead}>الكمية</th><th className={tableHead}>سعر الوحدة</th><th className={tableHead}>الخصم</th><th className={tableHead}>الإجمالي</th></tr></thead><tbody>{details.items.map((item) => <tr key={item.id}><td className={tableCell}><p className="font-semibold">{item.productName}</p><p className="mt-1 text-xs text-[#75695d]" dir="ltr">{item.sku}</p></td><td className={tableCell}>{formatQuantity(item.quantity)}</td><td className={tableCell}>{formatMoney(item.unitPrice, details.currencyCode)}</td><td className={tableCell}><span>{Number(item.discountPercent).toLocaleString("ar-EG")}٪</span><span className="mt-1 block text-xs text-[#75695d]">{formatMoney(item.discountAmount, details.currencyCode)}</span></td><td className={tableCell}><strong>{formatMoney(item.total, details.currencyCode)}</strong></td></tr>)}</tbody></table></div></div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><div className="rounded-xl border border-[#e8e1d8] bg-white p-4"><h3 className="font-semibold text-[#292724]">ملخص المبلغ</h3><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-[#75695d]">الإجمالي قبل الخصم</dt><dd>{formatMoney(details.subtotal, details.currencyCode)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#75695d]">الخصومات</dt><dd>{formatMoney(details.discountTotal, details.currencyCode)}</dd></div><div className="flex justify-between gap-3 border-t border-[#e8e1d8] pt-3 font-bold"><dt>صافي البيع</dt><dd>{formatMoney(details.total, details.currencyCode)}</dd></div></dl></div>
                <div className="rounded-xl border border-[#e8e1d8] bg-white p-4"><h3 className="font-semibold text-[#292724]">بيانات التحصيل</h3>{details.payment ? <dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-[#75695d]">طريقة الدفع</dt><dd className="font-medium">{details.payment.paymentMethod.name}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#75695d]">حساب التحصيل</dt><dd className="font-medium">{details.payment.cashAccount.name}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#75695d]">رقم الحركة</dt><dd dir="ltr">{details.payment.number}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#75695d]">مرجع الدفع</dt><dd>{details.payment.reference ?? "—"}</dd></div><div className="flex justify-between gap-3 border-t border-[#e8e1d8] pt-3 font-bold"><dt>المبلغ المحصل</dt><dd>{formatMoney(details.payment.amount, details.currencyCode)}</dd></div></dl> : <p className="mt-3 text-sm text-[#75695d]">لا توجد حركة تحصيل مرتبطة بعملية البيع.</p>}</div></div>
              <style>{`@media print { @page { size: auto; margin: ${printPaperSize === "A4" ? "10mm" : "0"}; } body * { visibility: hidden !important; } #pos-sales-print-root, #pos-sales-print-root * { visibility: visible !important; } #pos-sales-print-root { display: block !important; position: fixed !important; inset: 0 auto auto 0 !important; z-index: 2147483647 !important; box-sizing: border-box !important; width: ${printContentWidth} !important; max-width: ${printContentWidth} !important; margin: 0 auto !important; padding: ${printPaperSize === "A4" ? "0" : "2mm"} !important; overflow: visible !important; background: #fff !important; color: #111 !important; font-family: Arial, sans-serif !important; font-size: ${printPaperSize === "58mm" ? "9px" : "11px"} !important; direction: rtl !important; } #pos-sales-print-root table { width: 100% !important; border-collapse: collapse !important; } #pos-sales-print-root th, #pos-sales-print-root td { border-bottom: 1px solid #bbb !important; padding: 4px 2px !important; text-align: right !important; vertical-align: top !important; } #pos-sales-print-root .receipt-center { text-align: center !important; } #pos-sales-print-root .receipt-total { border-top: 1px solid #111 !important; margin-top: 8px !important; padding-top: 8px !important; font-weight: bold !important; } #pos-sales-print-root .receipt-muted { color: #444 !important; } }`}</style>
              <div id="pos-sales-print-root" className="hidden" dir="rtl">
                <header className="receipt-center">
                  <h1 className="text-base font-bold">{details.storeName}</h1>
                  <p className="mt-1 font-semibold">إيصال بيع</p>
                  <p className="receipt-muted mt-1" dir="ltr">{details.number}</p>
                </header>
                <div className="mt-3 space-y-1 border-y border-[#999] py-2">
                  <p>التاريخ: {formatDate(details.soldAt)}</p>
                  <p>الكاشير: {details.cashierName}</p>
                  <p>الوردية: {details.cashierSession?.number ?? "—"}</p>
                  <p>العميل: غير مرتبط بعميل</p>
                </div>
                <table className="mt-3 text-[10px]">
                  <thead><tr><th>الصنف / SKU</th><th>الكمية</th><th>السعر</th><th>الخصم</th><th>الإجمالي</th></tr></thead>
                  <tbody>{details.items.map((item) => <tr key={item.id}><td><div className="font-semibold">{item.productName}</div><div className="receipt-muted" dir="ltr">{item.sku}</div></td><td>{formatQuantity(item.quantity)}</td><td>{formatMoney(item.unitPrice, details.currencyCode)}</td><td><div>{Number(item.discountPercent).toLocaleString("ar-EG")}٪</div><div className="receipt-muted">{formatMoney(item.discountAmount, details.currencyCode)}</div></td><td>{formatMoney(item.total, details.currencyCode)}</td></tr>)}</tbody>
                </table>
                <div className="receipt-total space-y-1">
                  <div className="flex justify-between gap-2"><span>الإجمالي قبل الخصم</span><span>{formatMoney(details.subtotal, details.currencyCode)}</span></div>
                  <div className="flex justify-between gap-2"><span>الخصومات</span><span>{formatMoney(details.discountTotal, details.currencyCode)}</span></div>
                  <div className="flex justify-between gap-2 text-sm"><span>صافي البيع</span><span>{formatMoney(details.total, details.currencyCode)}</span></div>
                </div>
                <div className="mt-3 space-y-1 border-t border-[#999] pt-2">
                  <p>طريقة الدفع: {details.payment?.paymentMethod.name ?? "غير متاح"}</p>
                  <p>حساب التحصيل: {details.payment?.cashAccount.name ?? "—"}</p>
                  <p>المبلغ المحصل: {details.payment ? formatMoney(details.payment.amount, details.currencyCode) : "—"}</p>
                  {details.payment?.reference ? <p>مرجع الدفع: {details.payment.reference}</p> : null}
                </div>
                <footer className="receipt-center receipt-muted mt-4 border-t border-dashed border-[#999] pt-3">شكرًا لزيارتكم</footer>
              </div>
            </div> : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}

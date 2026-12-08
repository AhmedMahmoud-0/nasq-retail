"use client";

import { useMemo, useState, type FormEvent } from "react";
import { getInventoryStockStatus, type InventoryStockStatus } from "@/modules/inventory/inventory-calculations";
import type { WarehouseInventoryItem } from "@/modules/inventory/inventory-management";

interface WarehouseInventoryData {
  warehouse: {
    id: string;
    code: string;
    name: string;
    branch: { id: string; code: string; name: string };
  };
  summary: {
    totalVariants: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalOnHand: string;
    totalReserved: string;
    totalAvailable: string;
    totalInventoryValue: string;
    unvaluedOnHand: string;
    unvaluedVariantCount: number;
    valuationComplete: boolean;
  };
  items: WarehouseInventoryItem[];
}

type StockMovementRow = {
  id: string;
  type: "OPENING" | "RECEIPT" | "ISSUE" | "ADJUSTMENT" | "REVERSAL";
  direction: "IN" | "OUT";
  label: string;
  quantity: string;
  balanceBefore: string;
  balanceAfter: string;
  unitCost: string | null;
  totalCost: string | null;
  reason: string;
  reference: string;
  actorName: string;
  createdAt: string;
  sku: string;
  productName: string;
  reversalOfMovementId: string | null;
  reversedByMovementId: string | null;
  canReverse: boolean;
};

function addQuantity(left: string, right: string, direction: "IN" | "OUT") {
  const result = Math.round(Number(left) * 1000) + (direction === "IN" ? 1 : -1) * Math.round(Number(right) * 1000);
  return (result / 1000).toFixed(3);
}

function moneyToMinorUnits(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole || "0") * BigInt(100) + BigInt(fraction.padEnd(2, "0").slice(0, 2));
}

function addInventoryValue(total: string, previous: string | null, next: string | null) {
  const cents = moneyToMinorUnits(total) - (previous === null ? BigInt(0) : moneyToMinorUnits(previous)) + (next === null ? BigInt(0) : moneyToMinorUnits(next));
  const zero = BigInt(0);
  const hundred = BigInt(100);
  const sign = cents < zero ? "-" : "";
  const absolute = cents < zero ? -cents : cents;
  return `${sign}${absolute / hundred}.${String(absolute % hundred).padStart(2, "0")}`;
}

const quantityFormatter = new Intl.NumberFormat("ar-EG", {
  maximumFractionDigits: 3,
});

function formatQuantity(value: string) {
  return quantityFormatter.format(Number(value));
}

const moneyFormatter = new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const unitCostFormatter = new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

function formatMoney(value: string) {
  return moneyFormatter.format(Number(value));
}

function formatUnitCost(value: string) {
  return unitCostFormatter.format(Number(value));
}

function stockStatusLabel(status: InventoryStockStatus) {
  if (status === "OUT_OF_STOCK") return "نفد المخزون";
  if (status === "LOW_STOCK") return "مخزون منخفض";
  return "متوفر";
}

function stockStatusClass(status: InventoryStockStatus) {
  if (status === "OUT_OF_STOCK") return "border-[#a33a32]/20 bg-[#a33a32]/10 text-[#a33a32]";
  if (status === "LOW_STOCK") return "border-[#8a5a16]/20 bg-[#8a5a16]/10 text-[#8a5a16]";
  return "border-[#2f6b4f]/20 bg-[#2f6b4f]/10 text-[#2f6b4f]";
}

export function WarehouseInventory({
  initialData,
  initialMovements,
  canManage,
}: {
  initialData: WarehouseInventoryData;
  initialMovements: StockMovementRow[];
  canManage: boolean;
}) {
  const [items, setItems] = useState(initialData.items);
  const [summaryData, setSummaryData] = useState(initialData.summary);
  const [movements, setMovements] = useState(initialMovements);
  const [movementType, setMovementType] = useState<"RECEIPT" | "ISSUE" | "ADJUSTMENT">("RECEIPT");
  const [movementDirection, setMovementDirection] = useState<"IN" | "OUT">("IN");
  const [movementVariantId, setMovementVariantId] = useState(initialData.items[0]?.variantId ?? "");
  const [movementQuantity, setMovementQuantity] = useState("1.000");
  const [movementReason, setMovementReason] = useState("");
  const [movementReference, setMovementReference] = useState("");
  const [savingMovement, setSavingMovement] = useState(false);
  const [movementMessage, setMovementMessage] = useState("");
  const [movementError, setMovementError] = useState("");
  const [reversingMovementId, setReversingMovementId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [savingReversal, setSavingReversal] = useState(false);
  const [minimumValues, setMinimumValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialData.items.map((item) => [item.variantId, item.minimumQuantity])),
  );
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const summary = useMemo(() => ({
    totalVariants: items.length,
    inStockCount: items.filter((item) => item.stockStatus === "IN_STOCK").length,
    lowStockCount: items.filter((item) => item.stockStatus === "LOW_STOCK").length,
    outOfStockCount: items.filter((item) => item.stockStatus === "OUT_OF_STOCK").length,
    totalOnHand: summaryData.totalOnHand,
    totalReserved: summaryData.totalReserved,
    totalAvailable: summaryData.totalAvailable,
    totalInventoryValue: summaryData.totalInventoryValue,
    unvaluedOnHand: summaryData.unvaluedOnHand,
    unvaluedVariantCount: summaryData.unvaluedVariantCount,
    valuationComplete: summaryData.valuationComplete,
  }), [items, summaryData]);

  async function saveMinimumQuantity(event: FormEvent<HTMLFormElement>, variantId: string) {
    event.preventDefault();
    if (!canManage) return;

    setSavingVariantId(variantId);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/admin/inventory/balances/${encodeURIComponent(variantId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ minimumQuantity: minimumValues[variantId] ?? "0.000" }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر حفظ حد المخزون الأدنى.");

      const balance = payload.data.balance as {
        minimumQuantity: string;
        stockStatus: InventoryStockStatus;
      };
      setItems((current) => current.map((item) => item.variantId === variantId
        ? { ...item, minimumQuantity: balance.minimumQuantity, stockStatus: balance.stockStatus }
        : item));
      setMinimumValues((current) => ({ ...current, [variantId]: balance.minimumQuantity }));
      setMessage("تم تحديث الحد الأدنى وتسجيل التغيير في سجل التدقيق.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "حدث خطأ غير متوقع.");
    } finally {
      setSavingVariantId(null);
    }
  }

  function applyBalance(balance: {
    variantId: string;
    onHand: string;
    reserved: string;
    available: string;
    minimumQuantity: string;
    movingAverageUnitCost: string | null;
    inventoryValue: string | null;
  }) {
    setItems((current) => current.map((item) => item.variantId === balance.variantId
      ? {
          ...item,
          onHand: balance.onHand,
          reserved: balance.reserved,
          available: balance.available,
          minimumQuantity: balance.minimumQuantity,
          movingAverageUnitCost: balance.movingAverageUnitCost,
          inventoryValue: balance.inventoryValue,
          stockStatus: getInventoryStockStatus(balance.available, balance.minimumQuantity),
        }
      : item));
    setSummaryData((current) => {
      const previous = items.find((item) => item.variantId === balance.variantId);
      if (!previous) return current;
      const direction = Number(balance.onHand) >= Number(previous.onHand) ? "IN" : "OUT";
      const amount = Math.abs(Number(balance.onHand) - Number(previous.onHand)).toFixed(3);
      const totalOnHand = addQuantity(current.totalOnHand, amount, direction);
      const totalAvailable = addQuantity(current.totalAvailable, amount, direction);
      const previousUnvaluedQuantity = previous && previous.inventoryValue === null ? previous.onHand : "0.000";
      const nextUnvaluedQuantity = balance.inventoryValue === null ? balance.onHand : "0.000";
      let unvaluedOnHand = addQuantity(current.unvaluedOnHand, previousUnvaluedQuantity, "OUT");
      unvaluedOnHand = addQuantity(unvaluedOnHand, nextUnvaluedQuantity, "IN");
      const wasUnvalued = previous !== undefined && previous.inventoryValue === null && Number(previous.onHand) > 0;
      const isUnvalued = balance.inventoryValue === null && Number(balance.onHand) > 0;
      const unvaluedVariantCount = current.unvaluedVariantCount - (wasUnvalued ? 1 : 0) + (isUnvalued ? 1 : 0);
      return {
        ...current,
        totalOnHand,
        totalAvailable,
        totalInventoryValue: addInventoryValue(current.totalInventoryValue, previous?.inventoryValue ?? null, balance.inventoryValue),
        unvaluedOnHand,
        unvaluedVariantCount,
        valuationComplete: unvaluedVariantCount === 0,
      };
    });
  }

  function appendMovement(movement: StockMovementRow) {
    setMovements((current) => {
      const updated = current
        .filter((item) => item.id !== movement.id)
        .map((item) => item.id === movement.reversalOfMovementId
          ? { ...item, reversedByMovementId: movement.id, canReverse: false }
          : item);
      return [movement, ...updated].slice(0, 100);
    });
  }

  async function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !movementVariantId) return;
    setSavingMovement(true);
    setMovementMessage("");
    setMovementError("");
    try {
      const body: Record<string, string> = {
        variantId: movementVariantId,
        type: movementType,
        quantity: movementQuantity,
        reason: movementReason,
        reference: movementReference,
      };
      if (movementType === "ADJUSTMENT") body.direction = movementDirection;
      const response = await fetch("/api/admin/inventory/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر تسجيل حركة المخزون.");
      applyBalance(payload.data.balance);
      appendMovement(payload.data.movement as StockMovementRow);
      setMovementReason("");
      setMovementReference("");
      setMovementQuantity("1.000");
      setMovementMessage("تم تسجيل الحركة وتحديث الرصيد وسجل التدقيق.");
    } catch (submitError) {
      setMovementError(submitError instanceof Error ? submitError.message : "حدث خطأ غير متوقع.");
    } finally {
      setSavingMovement(false);
    }
  }

  async function submitReversal(event: FormEvent<HTMLFormElement>, movementId: string) {
    event.preventDefault();
    if (!canManage) return;
    setSavingReversal(true);
    setMovementMessage("");
    setMovementError("");
    try {
      const response = await fetch(`/api/admin/inventory/movements/${encodeURIComponent(movementId)}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reversalReason }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "تعذر عكس حركة المخزون.");
      applyBalance(payload.data.balance);
      appendMovement(payload.data.movement as StockMovementRow);
      setReversingMovementId(null);
      setReversalReason("");
      setMovementMessage("تم إنشاء حركة عكسية مستقلة، مع الاحتفاظ بالحركة الأصلية.");
    } catch (submitError) {
      setMovementError(submitError instanceof Error ? submitError.message : "حدث خطأ غير متوقع.");
    } finally {
      setSavingReversal(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold text-[#8a7969]">الفرع الأساسي · {initialData.warehouse.branch.code}</p>
            <h2 className="mt-1 text-lg font-bold text-[#292724]">{initialData.warehouse.name}</h2>
            <p className="mt-1 text-xs text-[#75695d]">كود المخزن: <span dir="ltr">{initialData.warehouse.code}</span></p>
          </div>
          <span className="inline-flex min-h-9 items-center self-start rounded-full border border-[#2f6b4f]/20 bg-[#2f6b4f]/10 px-3 text-xs font-semibold text-[#2f6b4f] sm:self-center">
            مخزن أساسي نشط
          </span>
        </div>
      </section>

      <section aria-label="ملخص أرصدة المخزون" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs text-[#75695d]">إجمالي المتغيرات</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#292724]">{formatQuantity(String(summary.totalVariants))}</p>
        </article>
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs text-[#75695d]">متغيرات متوفرة</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#2f6b4f]">{formatQuantity(String(summary.inStockCount))}</p>
          <p className="mt-1 text-xs text-[#75695d]">المتاح: {formatQuantity(summary.totalAvailable)}</p>
        </article>
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs text-[#75695d]">مخزون منخفض</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#8a5a16]">{formatQuantity(String(summary.lowStockCount))}</p>
        </article>
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs text-[#75695d]">نفد المخزون</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#a33a32]">{formatQuantity(String(summary.outOfStockCount))}</p>
          <p className="mt-1 text-xs text-[#75695d]">On-hand: {formatQuantity(summary.totalOnHand)} · محجوز: {formatQuantity(summary.totalReserved)}</p>
        </article>
        <article className="rounded-xl border border-[#e8e1d8] bg-white p-4">
          <p className="text-xs text-[#75695d]">قيمة المخزون المسعّر (عملة النظام)</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#292724]">{formatMoney(summary.totalInventoryValue)}</p>
          <p className="mt-1 text-xs text-[#75695d]">{summary.valuationComplete ? "تم تسعير كل الرصيد" : `كمية غير مسعّرة: ${formatQuantity(summary.unvaluedOnHand)}`}</p>
        </article>
      </section>

      {!summary.valuationComplete ? (
        <section role="status" className="rounded-xl border border-[#8a5a16]/20 bg-[#8a5a16]/5 px-4 py-3 text-sm leading-7 text-[#75695d]">
          <p className="font-semibold text-[#8a5a16]">توجد أرصدة لم تُحدد تكلفتها</p>
          <p>الكمية غير المسعّرة: {formatQuantity(summary.unvaluedOnHand)} عبر {formatQuantity(String(summary.unvaluedVariantCount))} متغيرات. لا تدخل هذه الكميات في إجمالي قيمة المخزون حتى تتوفر تكلفة موثوقة.</p>
        </section>
      ) : null}

      {summary.lowStockCount + summary.outOfStockCount > 0 ? (
        <section role="status" className="rounded-xl border border-[#8a5a16]/20 bg-[#8a5a16]/5 px-4 py-3 text-sm leading-7 text-[#75695d]">
          <p className="font-semibold text-[#8a5a16]">تنبيه المخزون</p>
          <p>
            عدد المتغيرات عند الحد الأدنى أو أقل: {formatQuantity(String(summary.lowStockCount))}. وعدد المتغيرات التي نفد رصيدها المتاح: {formatQuantity(String(summary.outOfStockCount))}.
          </p>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
        <div className="border-b border-[#e8e1d8] px-5 py-4 sm:px-6">
          <h2 className="font-bold text-[#292724]">أرصدة المنتجات والمتغيرات</h2>
          <p className="mt-1 text-xs leading-6 text-[#75695d]">
            المتاح للبيع = On-hand − Reserved. يتم تحديث كميات On-hand والحجز من خلال حركات المخزون والحجوزات المعتمدة، وليس من هذه الشاشة.
          </p>
        </div>

        {message ? <p role="status" className="mx-5 mt-4 rounded-[10px] bg-[#2f6b4f]/10 px-4 py-3 text-sm text-[#2f6b4f] sm:mx-6">{message}</p> : null}
        {error ? <p role="alert" className="mx-5 mt-4 rounded-[10px] bg-[#a33a32]/10 px-4 py-3 text-sm text-[#a33a32] sm:mx-6">{error}</p> : null}

        {items.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h3 className="font-semibold text-[#292724]">لا توجد متغيرات لعرضها</h3>
            <p className="mt-2 text-sm text-[#75695d]">أنشئ المنتجات ومتغيراتها أولًا، وستظهر أرصدتها هنا.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1360px] border-collapse text-sm" dir="rtl">
              <thead className="bg-[#f6f3ee] text-xs text-[#62594f]">
                <tr>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">المنتج والمتغير</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">SKU / Barcode</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">On-hand</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Reserved</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Available</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">متوسط تكلفة الوحدة</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">قيمة المخزون</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">الحد الأدنى</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eee8e1]">
                {items.map((item) => (
                  <tr key={item.variantId} className="align-top hover:bg-[#fcfbf9]">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-[#292724]">{item.productName}</p>
                      <p className="mt-1 text-xs text-[#75695d]">{item.categoryName}</p>
                      <p className="mt-1 text-xs text-[#75695d]">
                        {item.attributes.length > 0
                          ? item.attributes.map((attribute) => `${attribute.name}: ${attribute.value}`).join(" · ")
                          : "متغير دون خصائص"}
                      </p>
                      {!item.productIsActive || !item.variantIsActive ? (
                        <span className="mt-2 inline-flex rounded-full bg-[#e8e1d8] px-2 py-1 text-[10px] text-[#62594f]">غير نشط</span>
                      ) : !item.productIsPublished ? (
                        <span className="mt-2 inline-flex rounded-full bg-[#e8e1d8] px-2 py-1 text-[10px] text-[#62594f]">غير منشور</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 text-xs text-[#62594f]">
                      <p dir="ltr" className="text-left font-semibold">{item.sku}</p>
                      <p dir="ltr" className="mt-1 text-left text-[#8a7d70]">{item.barcode ?? "—"}</p>
                    </td>
                    <td className="px-4 py-4 font-semibold tabular-nums text-[#292724]">{formatQuantity(item.onHand)}</td>
                    <td className="px-4 py-4 tabular-nums text-[#62594f]">{formatQuantity(item.reserved)}</td>
                    <td className="px-4 py-4 font-bold tabular-nums text-[#292724]">{formatQuantity(item.available)}</td>
                    <td className="px-4 py-4 tabular-nums">
                      {item.movingAverageUnitCost === null ? <span className="text-xs text-[#8a5a16]">غير متاح</span> : formatUnitCost(item.movingAverageUnitCost)}
                    </td>
                    <td className="px-4 py-4 tabular-nums">
                      {item.inventoryValue === null ? <span className="text-xs text-[#8a5a16]">غير مسعّر</span> : formatMoney(item.inventoryValue)}
                    </td>
                    <td className="px-4 py-4">
                      {canManage ? (
                        <form onSubmit={(event) => saveMinimumQuantity(event, item.variantId)} className="flex min-w-[190px] items-center gap-2">
                          <label className="sr-only" htmlFor={`minimum-${item.variantId}`}>الحد الأدنى للمخزون - {item.sku}</label>
                          <input
                            id={`minimum-${item.variantId}`}
                            type="number"
                            min="0"
                            max="999999999.999"
                            step="0.001"
                            required
                            inputMode="decimal"
                            value={minimumValues[item.variantId] ?? "0.000"}
                            onChange={(event) => setMinimumValues((current) => ({ ...current, [item.variantId]: event.target.value }))}
                            className="min-h-10 w-24 rounded-[9px] border border-[#d9cfc4] px-2 text-xs text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/30"
                          />
                          <button
                            type="submit"
                            disabled={savingVariantId === item.variantId}
                            className="min-h-10 rounded-[9px] bg-[#292724] px-3 text-xs font-semibold text-white transition hover:bg-[#45403a] disabled:opacity-50"
                          >
                            {savingVariantId === item.variantId ? "حفظ..." : "حفظ"}
                          </button>
                        </form>
                      ) : (
                        <span className="tabular-nums">{formatQuantity(item.minimumQuantity)}</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex min-h-7 items-center whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold ${stockStatusClass(item.stockStatus)}`}>
                        {stockStatusLabel(item.stockStatus)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canManage ? (
        <section className="rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="font-bold text-[#292724]">تسجيل حركة مخزون</h2>
            <p className="mt-1 text-xs leading-6 text-[#75695d]">كل حركة تُسجل باسم المستخدم وسببها ومرجعها، وتُحدّث الرصيد داخل معاملة واحدة. لا يمكن تعديل الحركة أو حذفها بعد التسجيل.</p>
          </div>
          <form onSubmit={submitMovement} className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <label className="grid gap-1.5 text-xs font-semibold text-[#62594f]">
              المتغير
              <select required value={movementVariantId} onChange={(event) => setMovementVariantId(event.target.value)} className="min-h-11 rounded-[9px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724]">
                {items.map((item) => <option key={item.variantId} value={item.variantId}>{item.productName} · {item.sku}{item.attributes.length ? ` · ${item.attributes.map((attribute) => attribute.value).join(" / ")}` : ""}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-[#62594f]">
              نوع الحركة
              <select value={movementType} onChange={(event) => setMovementType(event.target.value as typeof movementType)} className="min-h-11 rounded-[9px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724]">
                <option value="RECEIPT">استلام مخزون</option>
                <option value="ISSUE">صرف مخزون</option>
                <option value="ADJUSTMENT">تسوية جرد</option>
              </select>
            </label>
            {movementType === "ADJUSTMENT" ? (
              <label className="grid gap-1.5 text-xs font-semibold text-[#62594f]">
                اتجاه التسوية
                <select value={movementDirection} onChange={(event) => setMovementDirection(event.target.value as "IN" | "OUT")} className="min-h-11 rounded-[9px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724]">
                  <option value="IN">زيادة الرصيد</option>
                  <option value="OUT">نقص الرصيد</option>
                </select>
              </label>
            ) : null}
            <label className="grid gap-1.5 text-xs font-semibold text-[#62594f]">
              الكمية
              <input required inputMode="decimal" value={movementQuantity} onChange={(event) => setMovementQuantity(event.target.value)} placeholder="مثال: 5.000" className="min-h-11 rounded-[9px] border border-[#d9cfc4] px-3 text-sm font-normal text-[#292724]" dir="ltr" />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-[#62594f]">
              السبب
              <input required minLength={3} maxLength={250} value={movementReason} onChange={(event) => setMovementReason(event.target.value)} placeholder="مثال: استلام بضاعة من المورد" className="min-h-11 rounded-[9px] border border-[#d9cfc4] px-3 text-sm font-normal text-[#292724]" />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-[#62594f]">
              المرجع
              <input required minLength={2} maxLength={120} value={movementReference} onChange={(event) => setMovementReference(event.target.value)} placeholder="رقم إذن الاستلام أو الصرف أو الجرد" className="min-h-11 rounded-[9px] border border-[#d9cfc4] px-3 text-sm font-normal text-[#292724]" />
            </label>
            <div className="md:col-span-2 xl:col-span-3">
              <button type="submit" disabled={savingMovement || !movementVariantId || items.length === 0} className="min-h-11 rounded-[9px] bg-[#292724] px-5 text-sm font-semibold text-white transition hover:bg-[#45403a] disabled:opacity-50">
                {savingMovement ? "جارٍ تسجيل الحركة..." : "تسجيل الحركة"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-sm">
        <div className="border-b border-[#e8e1d8] px-5 py-4 sm:px-6">
          <h2 className="font-bold text-[#292724]">سجل حركات المخزون</h2>
          <p className="mt-1 text-xs leading-6 text-[#75695d]">يعرض آخر 100 حركة. السجل الأصلي غير قابل للتعديل أو الحذف؛ ويُسجل التصحيح كحركة عكسية مرتبطة به.</p>
        </div>
        {movementMessage ? <p className="mx-5 mt-4 rounded-[10px] bg-[#2f6b4f]/10 px-4 py-3 text-sm text-[#2f6b4f] sm:mx-6">{movementMessage}</p> : null}
        {movementError ? <p className="mx-5 mt-4 rounded-[10px] bg-[#a33a32]/10 px-4 py-3 text-sm text-[#a33a32] sm:mx-6">{movementError}</p> : null}
        {movements.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#75695d]">لا توجد حركات مخزون مسجلة حتى الآن.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1360px] border-collapse text-sm" dir="rtl">
              <thead className="bg-[#f6f3ee] text-xs text-[#62594f]"><tr>
                <th className="px-4 py-3 text-right">التاريخ</th><th className="px-4 py-3 text-right">المنتج / SKU</th><th className="px-4 py-3 text-right">الحركة</th><th className="px-4 py-3 text-right">الكمية</th><th className="px-4 py-3 text-right">تكلفة الوحدة / إجمالي التكلفة</th><th className="px-4 py-3 text-right">الرصيد قبل / بعد</th><th className="px-4 py-3 text-right">السبب والمرجع</th><th className="px-4 py-3 text-right">المستخدم</th><th className="px-4 py-3 text-right">الإجراء</th>
              </tr></thead>
              <tbody className="divide-y divide-[#eee8e1]">
                {movements.map((movement) => (
                  <tr key={movement.id} className="align-top hover:bg-[#fcfbf9]">
                    <td className="whitespace-nowrap px-4 py-4 text-xs text-[#75695d]">{new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short" }).format(new Date(movement.createdAt))}</td>
                    <td className="px-4 py-4"><p className="font-semibold text-[#292724]">{movement.productName}</p><p className="mt-1 text-xs text-[#75695d]" dir="ltr">{movement.sku}</p></td>
                    <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${movement.direction === "IN" ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#a33a32]/10 text-[#a33a32]"}`}>{movement.label}</span></td>
                    <td className="px-4 py-4 font-semibold tabular-nums" dir="ltr">{formatQuantity(movement.quantity)}</td>
                    <td className="px-4 py-4 text-xs tabular-nums">{movement.unitCost === null ? "غير مسعّر" : <><p>{formatUnitCost(movement.unitCost)} / وحدة</p><p className="mt-1 text-[#75695d]">الإجمالي: {movement.totalCost === null ? "—" : formatMoney(movement.totalCost)}</p></>}</td>
                    <td className="px-4 py-4 text-xs tabular-nums" dir="ltr">قبل: {formatQuantity(movement.balanceBefore)} · بعد: {formatQuantity(movement.balanceAfter)}</td>
                    <td className="max-w-[240px] px-4 py-4"><p className="text-xs text-[#292724]">{movement.reason}</p><p className="mt-1 text-[11px] text-[#75695d]" dir="ltr">{movement.reference}</p></td>
                    <td className="px-4 py-4 text-xs text-[#62594f]">{movement.actorName}</td>
                    <td className="px-4 py-4">
                      {movement.reversalOfMovementId ? <span className="text-xs text-[#75695d]">حركة عكسية</span> : movement.reversedByMovementId ? <span className="text-xs text-[#75695d]">تم عكسها</span> : canManage && movement.canReverse ? (
                        reversingMovementId === movement.id ? (
                          <form onSubmit={(event) => submitReversal(event, movement.id)} className="min-w-48 space-y-2">
                            <input required minLength={3} maxLength={250} value={reversalReason} onChange={(event) => setReversalReason(event.target.value)} placeholder="سبب العكس" className="min-h-9 w-full rounded-[8px] border border-[#d9cfc4] px-2 text-xs" />
                            <div className="flex gap-2"><button type="submit" disabled={savingReversal} className="min-h-8 rounded-md bg-[#a33a32] px-2 text-xs font-semibold text-white disabled:opacity-50">{savingReversal ? "جارٍ العكس..." : "تأكيد العكس"}</button><button type="button" onClick={() => { setReversingMovementId(null); setReversalReason(""); }} className="min-h-8 rounded-md border border-[#d9cfc4] px-2 text-xs">إلغاء</button></div>
                          </form>
                        ) : <button type="button" onClick={() => { setReversingMovementId(movement.id); setReversalReason(""); }} className="min-h-9 rounded-[8px] border border-[#a33a32]/30 px-3 text-xs font-semibold text-[#a33a32]">عكس الحركة</button>
                      ) : <span className="text-xs text-[#75695d]">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

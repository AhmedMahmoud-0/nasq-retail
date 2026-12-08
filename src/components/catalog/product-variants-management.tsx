"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { AttributeListItem, ProductVariantListItem, ProductVariantManagementData } from "@/modules/catalog/variant-types";

interface ProductVariantsManagementProps {
  initialData: ProductVariantManagementData;
  initialAttributes: AttributeListItem[];
}

async function getErrorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: { message?: string } };
    return body.error?.message ?? "تعذر تنفيذ العملية. حاول مرة أخرى.";
  } catch {
    return "تعذر تنفيذ العملية. حاول مرة أخرى.";
  }
}

function formatPrice(value: string) {
  return `${Number(value).toLocaleString("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م`;
}

function formatCreatedVariantsMessage(count: number) {
  if (count === 1) return "تم إنشاء متغير جديد";
  if (count === 2) return "تم إنشاء متغيرين جديدين";
  if (count >= 3 && count <= 10) return `تم إنشاء ${count} متغيرات جديدة`;
  return `تم إنشاء ${count} متغيرًا جديدًا`;
}

function VariantCard({
  productId,
  variant,
  onSaved,
}: {
  productId: string;
  variant: ProductVariantListItem;
  onSaved: (message: string) => void;
}) {
  const [barcode, setBarcode] = useState(variant.barcode ?? "");
  const [priceOverride, setPriceOverride] = useState(variant.priceOverride ?? "");
  const [isActive, setIsActive] = useState(variant.isActive);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/products/${productId}/variants/${variant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcode: barcode.trim() || null, priceOverride: priceOverride.trim() || null, isActive }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      onSaved("تم تحديث بيانات المتغير.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تحديث المتغير.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <article className="rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {variant.attributes.map((attribute) => (
              <span key={attribute.id} className="rounded-full bg-[#e8e1d8] px-3 py-1 text-xs font-semibold text-[#514a43]">
                {attribute.name}: {attribute.value}
              </span>
            ))}
          </div>
          <p className="font-mono text-sm font-bold tracking-wide text-[#292724]" dir="ltr">{variant.sku}</p>
          <p className="text-xs text-[#75695d]">السعر الفعلي: <strong className="text-[#292724]">{formatPrice(variant.effectivePrice)}</strong></p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${variant.isActive ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#a33a32]/10 text-[#a33a32]"}`}>
          {variant.isActive ? "نشط" : "غير نشط"}
        </span>
      </div>

      <form onSubmit={submit} className="mt-4 grid gap-3 border-t border-[#eee8e1] pt-4 sm:grid-cols-3">
        <label className="space-y-1.5 text-xs font-semibold text-[#514a43]">
          <span>الباركود (اختياري)</span>
          <input value={barcode} onChange={(event) => setBarcode(event.target.value)} maxLength={64} dir="ltr" className="min-h-10 w-full rounded-[10px] border border-[#d9cfc4] px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]" placeholder="Barcode" />
        </label>
        <label className="space-y-1.5 text-xs font-semibold text-[#514a43]">
          <span>سعر خاص (اختياري)</span>
          <input value={priceOverride} onChange={(event) => setPriceOverride(event.target.value)} type="number" min="0" max="9999999999.99" step="0.01" className="min-h-10 w-full rounded-[10px] border border-[#d9cfc4] px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]" placeholder={`السعر الأساسي ${variant.effectivePrice}`} />
        </label>
        <div className="flex items-end justify-between gap-3">
          <label className="flex min-h-10 items-center gap-2 text-xs font-semibold text-[#514a43]">
            <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="size-4 accent-[#292724]" />
            المتغير نشط
          </label>
          <button type="submit" disabled={isSaving} className="min-h-10 rounded-[10px] bg-[#292724] px-4 text-xs font-semibold text-white transition hover:bg-[#403c37] disabled:opacity-50">
            {isSaving ? "جارٍ الحفظ…" : "حفظ"}
          </button>
        </div>
      </form>
      {error ? <p role="alert" className="mt-3 text-xs leading-6 text-[#a33a32]">{error}</p> : null}
    </article>
  );
}

export function ProductVariantsManagement({ initialData, initialAttributes }: ProductVariantsManagementProps) {
  const [data, setData] = useState(initialData);
  const [attributes, setAttributes] = useState(initialAttributes);
  const [axisSelections, setAxisSelections] = useState<Record<string, string[]>>(() => Object.fromEntries(
    initialData.productAttributes.map((attribute) => [attribute.id, attribute.values.map((value) => value.id)]),
  ));
  const [attributeName, setAttributeName] = useState("");
  const [attributeValues, setAttributeValues] = useState("");
  const [additionalValues, setAdditionalValues] = useState<Record<string, string>>({});
  const [isCreatingAttribute, setIsCreatingAttribute] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const availableAttributes = useMemo(() => {
    if (data.variants.length === 0) return attributes;
    const linkedAttributeIds = new Set(data.productAttributes.map((attribute) => attribute.id));
    return attributes.filter((attribute) => linkedAttributeIds.has(attribute.id));
  }, [attributes, data.productAttributes, data.variants.length]);
  const selectedAxes = useMemo(() => availableAttributes
    .map((attribute) => ({ attributeId: attribute.id, valueIds: axisSelections[attribute.id] ?? [] }))
    .filter((axis) => axis.valueIds.length > 0), [availableAttributes, axisSelections]);
  const requestedCombinationCount = selectedAxes.reduce((total, axis) => total * axis.valueIds.length, 1);

  async function refreshData() {
    const [variantResponse, attributeResponse] = await Promise.all([
      fetch(`/api/admin/products/${data.product.id}/variants`, { cache: "no-store" }),
      fetch("/api/admin/attributes", { cache: "no-store" }),
    ]);
    if (!variantResponse.ok) throw new Error(await getErrorMessage(variantResponse));
    if (!attributeResponse.ok) throw new Error(await getErrorMessage(attributeResponse));
    const variantBody = await variantResponse.json() as { data: ProductVariantManagementData };
    const attributeBody = await attributeResponse.json() as { data: { attributes: AttributeListItem[] } };
    setData(variantBody.data);
    setAttributes(attributeBody.data.attributes);
  }

  function toggleValue(attributeId: string, valueId: string, checked: boolean) {
    setAxisSelections((current) => {
      const selected = new Set(current[attributeId] ?? []);
      if (checked) selected.add(valueId);
      else selected.delete(valueId);
      return { ...current, [attributeId]: Array.from(selected) };
    });
  }

  async function createAttribute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsCreatingAttribute(true);
    setError(null);
    setNotice(null);
    try {
      const values = attributeValues.split(/[،,\n]/).map((value) => value.trim()).filter(Boolean);
      const response = await fetch("/api/admin/attributes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: attributeName, values }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      const body = await response.json() as { data: { attribute: { id: string } } };
      await refreshData();
      const latest = await fetch("/api/admin/attributes", { cache: "no-store" });
      if (!latest.ok) throw new Error(await getErrorMessage(latest));
      const latestBody = await latest.json() as { data: { attributes: AttributeListItem[] } };
      const created = latestBody.data.attributes.find((attribute) => attribute.id === body.data.attribute.id);
      if (created) setAxisSelections((current) => ({ ...current, [created.id]: created.values.map((value) => value.id) }));
      setAttributeName("");
      setAttributeValues("");
      setNotice(data.variants.length > 0
        ? "تم إنشاء الخاصية العامة بنجاح. خصائص هذا المنتج ثابتة بعد توليد أول متغير، ويمكن استخدام الخاصية الجديدة مع منتجات أخرى."
        : "تم إنشاء الخاصية وقيمها. حدد القيم المطلوبة لتوليد المتغيرات.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر إنشاء الخاصية.");
    } finally {
      setIsCreatingAttribute(false);
    }
  }

  async function addValues(event: FormEvent<HTMLFormElement>, attribute: AttributeListItem) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const values = (additionalValues[attribute.id] ?? "").split(/[،,\n]/).map((value) => value.trim()).filter(Boolean);
    try {
      const response = await fetch(`/api/admin/attributes/${attribute.id}/values`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      const refreshResponse = await fetch("/api/admin/attributes", { cache: "no-store" });
      if (!refreshResponse.ok) throw new Error(await getErrorMessage(refreshResponse));
      const body = await refreshResponse.json() as { data: { attributes: AttributeListItem[] } };
      const updated = body.data.attributes.find((item) => item.id === attribute.id);
      if (updated) {
        setAttributes(body.data.attributes);
        setAxisSelections((current) => ({
          ...current,
          [attribute.id]: Array.from(new Set([...(current[attribute.id] ?? []), ...updated.values.filter((item) => values.includes(item.value)).map((item) => item.id)])),
        }));
      }
      setAdditionalValues((current) => ({ ...current, [attribute.id]: "" }));
      setNotice(`تمت إضافة ${values.length} قيمة إلى خاصية ${attribute.name}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذرت إضافة قيم الخاصية.");
    }
  }

  async function generateVariants(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/products/${data.product.id}/variants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ axes: selectedAxes }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response));
      const body = await response.json() as { data: { result: { createdCount: number; existingCount: number; totalRequested: number } } };
      await refreshData();
      const { createdCount, existingCount } = body.data.result;
      setNotice(createdCount > 0
        ? `${formatCreatedVariantsMessage(createdCount)}${existingCount ? `، وتجاهل ${existingCount} تركيبة موجودة مسبقًا` : ""}.`
        : "كل التركيبات المحددة موجودة بالفعل؛ لم يتم إنشاء تكرارات.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر توليد المتغيرات.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleVariantSaved(message: string) {
    setError(null);
    try {
      await refreshData();
      setNotice(message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تم الحفظ لكن تعذر تحديث القائمة.");
    }
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:grid-cols-3 sm:p-5">
        <div><p className="text-xs text-[#75695d]">السعر الأساسي</p><p className="mt-1 font-bold text-[#292724]">{formatPrice(data.product.basePrice)}</p></div>
        <div><p className="text-xs text-[#75695d]">عدد الخصائص المرتبطة</p><p className="mt-1 font-bold text-[#292724]">{data.productAttributes.length}</p></div>
        <div><p className="text-xs text-[#75695d]">إجمالي المتغيرات</p><p className="mt-1 font-bold text-[#292724]">{data.variants.length}</p></div>
      </section>

      {error ? <div role="alert" className="rounded-[10px] border border-[#a33a32]/25 bg-[#a33a32]/5 px-4 py-3 text-sm leading-6 text-[#8f302a]">{error}</div> : null}
      {notice ? <div role="status" className="rounded-[10px] border border-[#2f6b4f]/20 bg-[#2f6b4f]/5 px-4 py-3 text-sm leading-6 text-[#2f6b4f]">{notice}</div> : null}

      <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
        <div>
          <h2 className="font-bold text-[#292724]">خصائص المنتجات وقيمها</h2>
          <p className="mt-1 text-xs leading-6 text-[#75695d]">أنشئ خصائص قابلة لإعادة الاستخدام مثل اللون والمقاس، ثم أضف القيم المتاحة لكل خاصية. مثال: اللون: أسود، أبيض، أزرق.</p>
          {data.variants.length > 0 ? (
            <p className="mt-2 rounded-lg bg-[#f6f3ee] px-3 py-2 text-xs leading-6 text-[#62594f]">
              تم تثبيت مجموعة خصائص هذا المنتج بعد إنشاء أول متغير. يمكنك إضافة قيم جديدة للخصائص الحالية، لكن لا يمكن إضافة خاصية جديدة أو حذف خاصية مستخدمة حتى تظل جميع التركيبات متسقة.
            </p>
          ) : null}
        </div>

        <form onSubmit={createAttribute} className="grid gap-3 rounded-lg bg-[#f6f3ee] p-3 md:grid-cols-[1fr_2fr_auto] md:items-end">
          <label className="space-y-1.5 text-xs font-semibold text-[#514a43]">
            <span>اسم الخاصية</span>
            <input required minLength={2} maxLength={60} value={attributeName} onChange={(event) => setAttributeName(event.target.value)} className="min-h-10 w-full rounded-[10px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]" placeholder="مثال: اللون" />
          </label>
          <label className="space-y-1.5 text-xs font-semibold text-[#514a43]">
            <span>القيم (افصل بينها بفاصلة)</span>
            <input required value={attributeValues} onChange={(event) => setAttributeValues(event.target.value)} className="min-h-10 w-full rounded-[10px] border border-[#d9cfc4] bg-white px-3 text-sm font-normal text-[#292724] outline-none focus:border-[#75695d]" placeholder="أسود، أبيض، أزرق" />
          </label>
          <button type="submit" disabled={isCreatingAttribute} className="min-h-10 rounded-[10px] bg-[#292724] px-4 text-xs font-semibold text-white disabled:opacity-50">{isCreatingAttribute ? "جارٍ الإضافة…" : "إضافة خاصية"}</button>
        </form>

        {availableAttributes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#cfc3b7] px-4 py-8 text-center text-sm text-[#75695d]">لا توجد خصائص مرتبطة بهذا المنتج بعد. ابدأ بإضافة اللون أو المقاس أو اختر خاصية موجودة.</div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {availableAttributes.map((attribute) => {
              const selected = new Set(axisSelections[attribute.id] ?? []);
              return (
                <fieldset key={attribute.id} className="min-w-0 rounded-lg border border-[#e8e1d8] p-3">
                  <legend className="px-1 text-sm font-bold text-[#292724]">{attribute.name}</legend>
                  {attribute.values.length ? (
                    <div className="flex flex-wrap gap-2">
                      {attribute.values.map((value) => (
                        <label key={value.id} className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition ${selected.has(value.id) ? "border-[#75695d] bg-[#e8e1d8] text-[#292724]" : "border-[#e8e1d8] text-[#75695d] hover:bg-[#f6f3ee]"}`}>
                          <input type="checkbox" checked={selected.has(value.id)} onChange={(event) => toggleValue(attribute.id, value.id, event.target.checked)} className="size-3.5 accent-[#292724]" />
                          {value.value}
                        </label>
                      ))}
                    </div>
                  ) : <p className="text-xs text-[#9a8c7e]">لا توجد قيم نشطة لهذه الخاصية.</p>}
                  <form onSubmit={(event) => void addValues(event, attribute)} className="mt-3 flex flex-col gap-2 border-t border-[#eee8e1] pt-3 sm:flex-row">
                    <input
                      value={additionalValues[attribute.id] ?? ""}
                      onChange={(event) => setAdditionalValues((current) => ({ ...current, [attribute.id]: event.target.value }))}
                      className="min-h-9 min-w-0 flex-1 rounded-[10px] border border-[#d9cfc4] px-3 text-xs font-normal text-[#292724] outline-none focus:border-[#75695d]"
                      placeholder={`إضافة قيم إلى ${attribute.name}، مفصولة بفواصل`}
                    />
                    <button type="submit" disabled={!(additionalValues[attribute.id] ?? "").trim()} className="min-h-9 rounded-[10px] border border-[#d9cfc4] px-3 text-xs font-semibold text-[#514a43] hover:bg-[#f6f3ee] disabled:opacity-50">إضافة قيم</button>
                  </form>
                </fieldset>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5">
        <div>
          <h2 className="font-bold text-[#292724]">توليد المتغيرات</h2>
          <p className="mt-1 text-xs leading-6 text-[#75695d]">اختر القيم التي تريد دمجها. سيُنشئ النظام كل التركيبات الممكنة، ويتجاهل أي تركيبة سبق إنشاؤها.</p>
        </div>
        <form onSubmit={generateVariants} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f6f3ee] px-3 py-2.5">
            <span className="text-xs text-[#514a43]">عدد التركيبات المحددة</span>
            <strong className={`text-sm tabular-nums ${requestedCombinationCount > 200 ? "text-[#a33a32]" : "text-[#292724]"}`}>{selectedAxes.length ? requestedCombinationCount : 0}</strong>
          </div>
          <button type="submit" disabled={isGenerating || selectedAxes.length === 0 || requestedCombinationCount > 200} className="min-h-11 rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white transition hover:bg-[#403c37] disabled:cursor-not-allowed disabled:opacity-50">
            {isGenerating ? "جارٍ توليد المتغيرات…" : "توليد التركيبات المحددة"}
          </button>
          {requestedCombinationCount > 200 ? <p className="text-xs text-[#a33a32]">الحد الأقصى 200 تركيبة في العملية الواحدة.</p> : null}
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-[#292724]">متغيرات المنتج</h2>
          <span className="text-xs text-[#75695d]">{data.variants.length} متغير</span>
        </div>
        {data.variants.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cfc3b7] bg-white px-5 py-10 text-center">
            <p className="font-semibold text-[#292724]">لم يتم إنشاء متغيرات بعد</p>
            <p className="mt-2 text-sm text-[#75695d]">أضف خاصية مثل اللون أو المقاس، ثم حدد قيمها وولّد التركيبات.</p>
          </div>
        ) : data.variants.map((variant) => (
          <VariantCard key={variant.id} productId={data.product.id} variant={variant} onSaved={(message) => void handleVariantSaved(message)} />
        ))}
      </section>
    </div>
  );
}

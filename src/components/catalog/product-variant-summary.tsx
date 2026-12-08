"use client";

import { useState } from "react";
import type { ProductVariantListItem, ProductVariantManagementData } from "@/modules/catalog/variant-types";

interface ProductVariantSummaryProps {
  productId: string;
  productActive: boolean;
  productPublished: boolean;
  categoryActive: boolean;
}

async function responseError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: { message?: string } };
    return body.error?.message ?? "تعذر تحميل بيانات المتغيرات.";
  } catch {
    return "تعذر تحميل بيانات المتغيرات.";
  }
}

function formatPrice(value: string) {
  return `${Number(value).toLocaleString("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م`;
}

function VariantRow({ variant, storeAvailable }: { variant: ProductVariantListItem; storeAvailable: boolean }) {
  return (
    <tr className="border-t border-[#e8e1d8] align-top">
      <td className="px-3 py-3 font-mono text-xs text-[#292724]">{variant.sku}</td>
      <td className="px-3 py-3 text-xs leading-6 text-[#514a43]">
        {variant.attributes.length
          ? variant.attributes.map((attribute) => `${attribute.name}: ${attribute.value}`).join(" · ")
          : "بدون خصائص"}
      </td>
      <td className="px-3 py-3 font-mono text-xs text-[#75695d]">{variant.barcode ?? "—"}</td>
      <td className="whitespace-nowrap px-3 py-3 text-xs font-semibold text-[#292724]">{formatPrice(variant.effectivePrice)}</td>
      <td className="px-3 py-3">
        <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${variant.isActive ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#a33a32]/10 text-[#a33a32]"}`}>
          {variant.isActive ? "نشط" : "غير نشط"}
        </span>
      </td>
      <td className="px-3 py-3">
        <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${storeAvailable && variant.isActive ? "bg-[#2f6b4f]/10 text-[#2f6b4f]" : "bg-[#e8e1d8] text-[#62594f]"}`}>
          {storeAvailable && variant.isActive ? "ظاهر بالمتجر" : "غير ظاهر بالمتجر"}
        </span>
      </td>
    </tr>
  );
}

export function ProductVariantSummary({ productId, productActive, productPublished, categoryActive }: ProductVariantSummaryProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ProductVariantManagementData | null>(null);

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setError(null);
    if (data) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/admin/products/${productId}/variants`, { cache: "no-store" });
      if (!response.ok) throw new Error(await responseError(response));
      const body = await response.json() as { data: ProductVariantManagementData };
      setData(body.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تحميل بيانات المتغيرات.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-4 border-t border-[#e8e1d8] pt-3">
      <button type="button" onClick={() => void toggle()} aria-expanded={open} className="min-h-9 rounded-[9px] border border-[#d9cfc4] px-3 text-xs font-semibold text-[#514a43] transition hover:bg-[#f6f3ee]">
        {open ? "إخفاء بيانات المتغيرات" : "عرض بيانات المتغيرات وحالة النشر"}
      </button>
      {open ? (
        <div className="mt-3 space-y-3">
          {loading ? <p role="status" className="text-xs text-[#75695d]">جارٍ تحميل المتغيرات…</p> : null}
          {error ? <p role="alert" className="text-xs text-[#a33a32]">{error}</p> : null}
          {data && !loading ? (
            <>
              <p className="text-[11px] leading-5 text-[#75695d]">حالة النشر تُحدد من المنتج والتصنيف، بينما حالة التفعيل مستقلة لكل Variant. الجدول يوضح الظهور في الكتالوج فقط، ولا يمثل رصيد المخزون.</p>
              <div className="flex flex-wrap gap-2 text-[11px] text-[#75695d]">
                <span>المنتج: {productActive ? "نشط" : "غير نشط"}</span>
                <span>·</span>
                <span>النشر: {productPublished ? "منشور" : "مسودة"}</span>
                <span>·</span>
                <span>التصنيف: {categoryActive ? "نشط" : "غير نشط"}</span>
                <span>·</span>
                <span>عدد المتغيرات: {data.variants.length}</span>
                <span>·</span>
                <span>النشط: {data.variants.filter((variant) => variant.isActive).length}</span>
                <span>·</span>
                <span>غير النشط: {data.variants.filter((variant) => !variant.isActive).length}</span>
              </div>
              {data.variants.length ? (
                <div className="overflow-x-auto rounded-[10px] border border-[#e8e1d8]">
                  <table className="w-full min-w-[760px] border-collapse text-right">
                    <thead className="bg-[#f6f3ee] text-[11px] font-semibold text-[#62594f]">
                      <tr>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2">الخصائص</th>
                        <th className="px-3 py-2">الباركود</th>
                        <th className="px-3 py-2">السعر الفعلي</th>
                        <th className="px-3 py-2">حالة المتغير</th>
                        <th className="px-3 py-2">الظهور بالمتجر</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.variants.map((variant) => (
                        <VariantRow key={variant.id} variant={variant} storeAvailable={productActive && productPublished && categoryActive} />
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="rounded-[10px] bg-[#f6f3ee] px-3 py-4 text-xs text-[#75695d]">لم تُنشأ متغيرات لهذا المنتج بعد.</p>}
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

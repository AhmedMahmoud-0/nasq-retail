"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { useStorefrontCart, type StorefrontCartLine } from "./storefront-cart-provider";

function CartLine({ line, currencyCode, onChangeQuantity, onRemove, onReplaceVariant }: {
  line: StorefrontCartLine;
  currencyCode: string;
  onChangeQuantity: (variantId: string, quantity: number) => Promise<void>;
  onRemove: (variantId: string) => Promise<void>;
  onReplaceVariant: (variantId: string, newVariantId: string) => Promise<void>;
}) {
  const [draftQuantity, setDraftQuantity] = useState(String(line.quantity));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const variantDescription = line.attributes.map((attribute) => `${attribute.name}: ${attribute.value}`).join(" · ");

  async function saveQuantity(nextQuantity: number) {
    if (pending || !Number.isSafeInteger(nextQuantity) || nextQuantity < 1 || nextQuantity > 99) {
      setDraftQuantity(String(line.quantity));
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onChangeQuantity(line.variantId, nextQuantity);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحديث الكمية.");
      setDraftQuantity(String(line.quantity));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    setError(null);
    try { await onRemove(line.variantId); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذرت إزالة المنتج."); }
    finally { setPending(false); }
  }

  async function replaceVariant(newVariantId: string) {
    if (pending || newVariantId === line.variantId) return;
    setPending(true);
    setError(null);
    try { await onReplaceVariant(line.variantId, newVariantId); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر تغيير المقاس أو اللون."); }
    finally { setPending(false); }
  }

  const currentVariantOption = {
    variantId: line.variantId,
    label: variantDescription || line.sku,
    attributes: line.attributes,
    unitPrice: line.unitPrice,
    availableQuantity: line.availableQuantity,
    isAvailable: line.isAvailable,
  };
  const variantOptions = line.variantOptions.some((option) => option.variantId === line.variantId)
    ? line.variantOptions
    : [currentVariantOption, ...line.variantOptions];

  return (
    <article className="grid gap-4 rounded-2xl border border-[#e8e1d8] bg-white p-3 sm:grid-cols-[112px_minmax(0,1fr)] sm:p-4">
      <Link href={`/product/${line.productSlug}`} className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-[#eee8df] sm:w-28" aria-label={`عرض ${line.productName}`}>
        {line.imageUrl ? <Image src={line.imageUrl} alt={line.productName} fill sizes="112px" unoptimized className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-4xl font-bold text-[#b6a38f]">نَ</span>}
      </Link>
      <div className="flex min-w-0 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/product/${line.productSlug}`} className="font-bold leading-7 hover:text-[#75695d]">{line.productName}</Link>
            <p className="mt-1 text-xs text-[#75695d]">{line.categoryName}</p>
            {variantDescription ? <p className="mt-2 text-xs leading-6 text-[#75695d]">{variantDescription}</p> : null}
            {variantOptions.length > 1 ? (
              <label className="mt-3 inline-flex flex-wrap items-center gap-2 text-xs text-[#75695d]">
                تغيير المقاس أو اللون
                <select aria-label={`تغيير المقاس أو اللون لـ ${line.productName}`} value={line.variantId} disabled={pending} onChange={(event) => void replaceVariant(event.target.value)} className="h-9 max-w-full rounded-lg border border-[#e8e1d8] bg-white px-2 text-xs text-[#292724]">
                  {variantOptions.map((option) => <option key={option.variantId} value={option.variantId} disabled={!option.isAvailable}>{option.label}{option.isAvailable ? ` — ${formatStorefrontCurrency(option.unitPrice, currencyCode)}` : " — غير متاح"}</option>)}
                </select>
              </label>
            ) : null}
            <p className="mt-1 text-[11px] text-[#9a8f83]">SKU: {line.sku}</p>
          </div>
          <button type="button" onClick={() => void remove()} disabled={pending} aria-label={`إزالة ${line.productName}`} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-[#9a4b46] hover:bg-[#fbf2f0] disabled:opacity-50">إزالة</button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <p className="text-[11px] text-[#8b8074]">سعر الوحدة</p>
            <p className="mt-1 text-sm font-semibold">{formatStorefrontCurrency(line.unitPrice, currencyCode)}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#8b8074]">الكمية</p>
            <div className="mt-1 inline-flex h-9 items-center rounded-lg border border-[#e8e1d8] bg-[#fdfcfb]">
              <button type="button" aria-label={`زيادة كمية ${line.productName}`} disabled={pending || line.quantity >= line.availableQuantity} onClick={() => void saveQuantity(line.quantity + 1)} className="grid size-8 place-items-center text-base disabled:opacity-35">+</button>
              <input type="number" min={1} max={99} value={draftQuantity} disabled={pending} aria-label={`كمية ${line.productName}`} onChange={(event) => setDraftQuantity(event.target.value)} onBlur={() => void saveQuantity(Number(draftQuantity))} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} className="h-8 w-12 border-x border-[#e8e1d8] bg-transparent text-center text-sm font-semibold outline-none" />
              <button type="button" aria-label={`تقليل كمية ${line.productName}`} disabled={pending || line.quantity <= 1} onClick={() => void saveQuantity(line.quantity - 1)} className="grid size-8 place-items-center text-base disabled:opacity-35">−</button>
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[11px] text-[#8b8074]">إجمالي السطر</p>
            <p className="mt-1 text-sm font-bold text-[#292724]">{formatStorefrontCurrency(line.lineTotal, currencyCode)}</p>
          </div>
        </div>
        {!line.isQuantityAvailable ? (
          <p role="alert" className="mt-3 rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs leading-6 text-[#9a4b46]">
            {!line.isAvailable ? "هذا المنتج أو المتغير لم يعد متاحًا. احذفه من السلة للمتابعة." : `الكمية المطلوبة أكبر من المتاح حاليًا (${line.availableQuantity.toLocaleString("ar-EG")} قطعة).`}
          </p>
        ) : <p className="mt-3 text-[11px] text-[#75695d]">متاح حاليًا: {line.availableQuantity.toLocaleString("ar-EG")} قطعة</p>}
        {error ? <p role="alert" className="mt-2 text-xs text-[#9a4b46]">{error}</p> : null}
      </div>
    </article>
  );
}

export function StorefrontCartView() {
  const { cart, loading, updateQuantity, removeItem, replaceItem, clearCart, notice } = useStorefrontCart();
  const [pageError, setPageError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  async function handleClear() {
    if (clearing || !window.confirm("هل تريد إزالة جميع المنتجات من سلة التسوق؟")) return;
    setClearing(true);
    setPageError(null);
    try { await clearCart(); }
    catch (cause) { setPageError(cause instanceof Error ? cause.message : "تعذر إفراغ السلة."); }
    finally { setClearing(false); }
  }

  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#75695d]">اختياراتك من نَسَق</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">سلة التسوق</h1>
          <p className="mt-2 text-sm text-[#75695d]">{cart.itemCount.toLocaleString("ar-EG")} قطعة في {cart.lineCount.toLocaleString("ar-EG")} سطر</p>
        </div>
        {cart.lineCount > 0 ? <button type="button" onClick={() => void handleClear()} disabled={clearing} className="rounded-lg px-3 py-2 text-xs font-semibold text-[#9a4b46] hover:bg-[#fbf2f0] disabled:opacity-50">إفراغ السلة</button> : null}
      </div>

      {notice ? <p role="status" className="mb-5 rounded-xl bg-[#f6f3ee] p-3 text-sm leading-6 text-[#75695d]">{notice}</p> : null}
      {pageError ? <p role="alert" className="mb-5 rounded-xl bg-[#fbf2f0] p-3 text-sm text-[#9a4b46]">{pageError}</p> : null}
      {loading ? (
        <div role="status" className="rounded-2xl border border-[#e8e1d8] bg-white p-10 text-center text-sm text-[#75695d]">جارٍ تحميل سلة التسوق…</div>
      ) : cart.lineCount === 0 ? (
        <section className="rounded-2xl border border-[#e8e1d8] bg-white px-5 py-14 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-[#f6f3ee] text-[#75695d]">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2l2.1 10.1a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 1.9-1.5L20 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="17" cy="20" r="1" /></svg>
          </div>
          <h2 className="mt-5 text-lg font-bold">سلة التسوق فارغة</h2>
          <p className="mt-2 text-sm leading-7 text-[#75695d]">لم تضف أي منتجات بعد. تصفح المجموعة واختر القطع المناسبة لك.</p>
          <Link href="/shop" className="mt-6 inline-flex h-11 items-center justify-center rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white hover:bg-[#413d38]">العودة للتسوق</Link>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="space-y-3" aria-label="منتجات سلة التسوق">
            {cart.items.map((line) => <CartLine key={`${line.variantId}:${line.quantity}`} line={line} currencyCode={cart.currencyCode} onChangeQuantity={updateQuantity} onRemove={removeItem} onReplaceVariant={replaceItem} />)}
            <Link href="/shop" className="inline-flex items-center gap-2 pt-2 text-sm font-semibold text-[#75695d] hover:text-[#292724]">← متابعة التسوق</Link>
          </section>

          <aside className="rounded-2xl border border-[#e8e1d8] bg-white p-5 lg:sticky lg:top-28">
            <h2 className="text-base font-bold">ملخص السلة</h2>
            <div className="mt-5 space-y-4 text-sm">
              <div className="flex items-center justify-between gap-3"><span className="text-[#75695d]">مجموع المنتجات</span><strong>{formatStorefrontCurrency(cart.subtotal, cart.currencyCode)}</strong></div>
              <div className="flex items-center justify-between gap-3"><span className="text-[#75695d]">الخصومات</span><strong>{formatStorefrontCurrency(cart.discounts, cart.currencyCode)}</strong></div>
              <div className="border-t border-[#e8e1d8] pt-4">
                <div className="flex items-center justify-between gap-3"><span className="font-semibold">الإجمالي قبل الشحن</span><strong className="text-lg">{formatStorefrontCurrency(cart.total, cart.currencyCode)}</strong></div>
              </div>
            </div>
            <p className="mt-4 text-xs leading-6 text-[#75695d]">تُحدد تكلفة الشحن وعنوان التوصيل في خطوة إتمام الطلب.</p>
            {cart.hasUnavailableItems ? <p role="alert" className="mt-4 rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs leading-6 text-[#9a4b46]">راجع الكميات أو أزل المنتجات غير المتاحة قبل المتابعة.</p> : null}
            {cart.hasUnavailableItems ? (
              <button type="button" disabled className="mt-5 h-12 w-full cursor-not-allowed rounded-[10px] bg-[#b9b3ad] px-5 text-sm font-semibold text-white">راجع المنتجات غير المتاحة أولًا</button>
            ) : (
              <Link href="/checkout" className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white transition hover:bg-[#413d38]">إتمام الشراء</Link>
            )}
            <p className="mt-3 text-center text-[11px] leading-5 text-[#8b8074]">سيُعاد التحقق من الأسعار والتوفر قبل إنشاء الطلب وحجز الكميات.</p>
          </aside>
        </div>
      )}
    </main>
  );
}

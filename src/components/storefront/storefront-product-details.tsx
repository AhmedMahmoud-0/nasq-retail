"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { StorefrontProduct } from "@/modules/storefront/storefront";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { CustomerFavoriteButton } from "@/components/customers/customer-favorite-button";
import { useStorefrontCart } from "./storefront-cart-provider";

function getAttributeGroups(product: StorefrontProduct) {
  const groups = new Map<string, { id: string; name: string; key: string; values: Set<string> }>();
  for (const variant of product.variants) {
    for (const attribute of variant.attributes) {
      const group = groups.get(attribute.attributeId) ?? {
        id: attribute.attributeId,
        name: attribute.name,
        key: attribute.key,
        values: new Set<string>(),
      };
      group.values.add(attribute.value);
      groups.set(attribute.attributeId, group);
    }
  }
  return Array.from(groups.values()).map((group) => ({ ...group, values: Array.from(group.values) }));
}

function getInitialSelection(product: StorefrontProduct, groups: ReturnType<typeof getAttributeGroups>) {
  const variant = product.variants.find((item) => item.availableQuantity > 0) ?? product.variants[0];
  const selection: Record<string, string> = {};
  for (const group of groups) {
    const value = variant?.attributes.find((attribute) => attribute.attributeId === group.id)?.value;
    if (value) selection[group.id] = value;
  }
  return selection;
}

export function StorefrontProductDetails({ product, relatedProducts, currencyCode }: {
  product: StorefrontProduct;
  relatedProducts: StorefrontProduct[];
  currencyCode: string;
}) {
  const groups = useMemo(() => getAttributeGroups(product), [product]);
  const [selection, setSelection] = useState<Record<string, string>>(() => getInitialSelection(product, groups));
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { addItem } = useStorefrontCart();

  const selectedVariant = product.variants.find((variant) =>
    groups.every((group) => variant.attributes.some((attribute) =>
      attribute.attributeId === group.id && attribute.value === selection[group.id])),
  ) ?? (groups.length === 0 ? product.variants[0] : undefined);
  const available = selectedVariant?.availableQuantity ?? 0;
  const currentPrice = selectedVariant?.price ?? product.basePrice;
  const selectedProductImage = product.images[activeImage] ?? product.images[0];

  function updateAttribute(attributeId: string, value: string) {
    setSelection((current) => ({ ...current, [attributeId]: value }));
    setQuantity(1);
    setNotice(null);
  }

  async function addSelectedToCart() {
    if (!selectedVariant || adding) return;
    setAdding(true);
    setNotice(null);
    try {
      await addItem(selectedVariant.id, quantity);
      setNotice("تمت إضافة المنتج إلى سلة التسوق.");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "تعذرت إضافة المنتج إلى السلة.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <div className="min-w-0">
          <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-[#e8e1d8] bg-[#eee8df]">
            {selectedProductImage ? (
              <Image src={selectedProductImage.url} alt={product.name} fill priority sizes="(max-width: 1023px) 100vw, 52vw" unoptimized className="object-cover" />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(135deg,#eee8df,#e5ddd2)]">
                <span className="text-7xl font-bold text-[#b6a38f]" aria-hidden="true">نَ</span>
              </div>
            )}
            <div className="absolute left-3 top-3"><CustomerFavoriteButton productId={product.id} /></div>
          </div>
          {product.images.length > 1 ? (
            <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6">
              {product.images.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  aria-label={`عرض الصورة ${index + 1}`}
                  aria-pressed={activeImage === index}
                  className={`relative aspect-square overflow-hidden rounded-lg border bg-white ${activeImage === index ? "border-[#292724] ring-1 ring-[#292724]" : "border-[#e8e1d8]"}`}
                >
                  <Image src={image.url} alt="" fill sizes="100px" unoptimized className="object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="min-w-0">
          <nav className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[#75695d]" aria-label="مسار التنقل">
            <Link href="/" className="hover:text-[#292724]">الرئيسية</Link><span>/</span>
            <Link href="/shop" className="hover:text-[#292724]">المتجر</Link><span>/</span>
            <Link href={`/shop/category/${product.categorySlug}`} className="hover:text-[#292724]">{product.categoryName}</Link>
          </nav>
          <p className="text-sm font-medium text-[#75695d]">{product.categoryName}</p>
          <h1 className="mt-2 text-2xl font-bold leading-relaxed sm:text-3xl">{product.name}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-xl font-bold">{formatStorefrontCurrency(currentPrice, currencyCode)}</span>
            {product.maximumPrice !== product.price ? <span className="text-sm text-[#75695d]">تبدأ الأسعار من {formatStorefrontCurrency(product.price, currencyCode)}</span> : null}
          </div>
          {product.description ? <p className="mt-5 whitespace-pre-line text-sm leading-8 text-[#75695d]">{product.description}</p> : null}

          {groups.map((group) => (
            <fieldset key={group.id} className="mt-7">
              <legend className="mb-3 text-sm font-semibold text-[#292724]">{group.name}</legend>
              <div className="flex flex-wrap gap-2">
                {group.values.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => updateAttribute(group.id, value)}
                    aria-pressed={selection[group.id] === value}
                    className={`min-h-10 rounded-[10px] border px-4 text-sm transition ${selection[group.id] === value ? "border-[#292724] bg-[#292724] text-white" : "border-[#e8e1d8] bg-white text-[#292724] hover:border-[#b6a38f]"}`}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}

          <div className="mt-7 rounded-xl border border-[#e8e1d8] bg-white p-4">
            {selectedVariant ? (
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-[#75695d]">حالة التوفر</span>
                <span className={available > 0 ? "font-semibold text-[#2f6b4f]" : "font-semibold text-[#a33a32]"}>
                  {available > 0 ? `متاح (${available.toLocaleString("ar-EG")})` : "نفد هذا الاختيار"}
                </span>
              </div>
            ) : (
              <p className="text-sm font-medium text-[#a33a32]">هذا الاختيار غير متاح. اختر مقاسًا أو لونًا آخر.</p>
            )}
            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="text-sm font-medium">الكمية</span>
              <div className="flex h-10 items-center overflow-hidden rounded-[10px] border border-[#e8e1d8]">
                <button type="button" aria-label="زيادة الكمية" disabled={!selectedVariant || available <= quantity} onClick={() => setQuantity((value) => value + 1)} className="grid size-10 place-items-center text-lg disabled:opacity-35">+</button>
                <output className="min-w-10 text-center text-sm font-semibold" aria-live="polite">{quantity.toLocaleString("ar-EG")}</output>
                <button type="button" aria-label="تقليل الكمية" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid size-10 place-items-center text-lg disabled:opacity-35">−</button>
              </div>
            </div>
            <button type="button" disabled={!selectedVariant || available <= 0 || quantity > available || adding} onClick={() => void addSelectedToCart()} className="mt-5 h-12 w-full rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white transition hover:bg-[#413d38] disabled:cursor-not-allowed disabled:bg-[#b9b3ad]">
              {adding ? "جارٍ الإضافة…" : "أضف إلى السلة"}
            </button>
            <p className="mt-2 text-center text-xs leading-6 text-[#75695d]">السعر والتوفر يعاد التحقق منهما عند تحديث السلة وقبل إتمام الطلب.</p>
            {notice ? <p role="status" className="mt-3 rounded-lg bg-[#f6f3ee] px-3 py-2 text-center text-xs leading-6 text-[#75695d]">{notice}</p> : null}
          </div>

          <div className="mt-6 space-y-3 border-t border-[#e8e1d8] pt-5 text-sm leading-7 text-[#75695d]">
            <p>تُحدّث حالة التوفر بناءً على الكميات المتاحة في المخازن النشطة.</p>
            <p>يتم تحديد السعر النهائي حسب المتغير الذي تختاره.</p>
          </div>
        </div>
      </div>

      {relatedProducts.length > 0 ? (
        <section className="mt-16" aria-labelledby="related-products-title">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div><p className="text-xs font-semibold tracking-wide text-[#75695d]">قد يعجبك أيضًا</p><h2 id="related-products-title" className="mt-2 text-xl font-bold sm:text-2xl">منتجات ذات صلة</h2></div>
            <Link href={`/shop/category/${product.categorySlug}`} className="text-sm font-semibold text-[#75695d] hover:text-[#292724]">عرض التصنيف</Link>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 lg:grid-cols-4 lg:gap-x-6 xl:grid-cols-4">
            {relatedProducts.map((item) => (
              <Link key={item.id} href={`/product/${item.slug}`} className="group min-w-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-[#e8e1d8] bg-[#eee8df]">
                  {item.images[0] ? <Image src={item.images[0].url} alt={item.name} fill sizes="(max-width: 767px) 48vw, 25vw" unoptimized className="object-cover transition duration-500 group-hover:scale-[1.035]" /> : <div className="absolute inset-0 grid place-items-center text-5xl font-bold text-[#b6a38f]">نَ</div>}
                </div>
                <p className="mt-3 text-sm font-semibold leading-6">{item.name}</p>
                <p className="mt-1 text-sm font-bold">{formatStorefrontCurrency(item.price, currencyCode)}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

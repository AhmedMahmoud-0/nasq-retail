"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import Link from "next/link";
import { formatStorefrontCurrency } from "@/modules/storefront/storefront-formatting";
import { useStorefrontCart } from "./storefront-cart-provider";
import { writeGuestCartItems } from "@/lib/guest-cart";

type ShippingOption = { id: string; name: string; description: string | null; fee: string; coveredGovernorates: string[] };
type PaymentOption = { code: string; name: string; description: string | null; kind: "CASH_ON_DELIVERY" | "ONLINE" };
type CheckoutAddress = {
  id: string; label: string; recipientName: string; phone: string; governorate: string; city: string; district: string | null;
  streetAddress: string; buildingNumber: string | null; floor: string | null; apartment: string | null; landmark: string | null;
  deliveryNotes: string | null; isDefault: boolean;
};
type CheckoutCustomer = { id: string; name: string; email: string; phone: string; addresses: CheckoutAddress[] } | null;
type CheckoutOptions = { storeName: string; currencyCode: string; shippingOptions: ShippingOption[]; paymentOptions: PaymentOption[] };

type AddressForm = {
  customerName: string; phone: string; email: string; governorate: string; city: string; district: string;
  streetAddress: string; buildingNumber: string; floor: string; apartment: string; landmark: string; deliveryNotes: string;
};

const fieldClass = "mt-2 min-h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-2.5 text-sm text-[#292724] outline-none transition focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/25";
const emptyAddress = (customer: CheckoutCustomer): AddressForm => ({
  customerName: customer?.name ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "",
  governorate: "", city: "", district: "", streetAddress: "", buildingNumber: "", floor: "", apartment: "", landmark: "", deliveryNotes: "",
});

export function StorefrontCheckoutView({ options, customer }: { options: CheckoutOptions; customer: CheckoutCustomer }) {
  const router = useRouter();
  const { cart, loading: cartLoading, clearCart } = useStorefrontCart();
  const defaultAddress = customer?.addresses.find((address) => address.isDefault) ?? customer?.addresses[0] ?? null;
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddress?.id ?? "");
  const [address, setAddress] = useState<AddressForm>(() => defaultAddress ? {
    customerName: defaultAddress.recipientName, phone: defaultAddress.phone, email: customer?.email ?? "",
    governorate: defaultAddress.governorate, city: defaultAddress.city, district: defaultAddress.district ?? "",
    streetAddress: defaultAddress.streetAddress, buildingNumber: defaultAddress.buildingNumber ?? "",
    floor: defaultAddress.floor ?? "", apartment: defaultAddress.apartment ?? "", landmark: defaultAddress.landmark ?? "",
    deliveryNotes: defaultAddress.deliveryNotes ?? "",
  } : emptyAddress(customer));
  const [shippingOptionId, setShippingOptionId] = useState(() => {
    const governorate = defaultAddress?.governorate.trim() ?? "";
    return options.shippingOptions.find((option) =>
      !option.coveredGovernorates.length || option.coveredGovernorates.some((value) => value.trim() === governorate),
    )?.id ?? "";
  });
  const [paymentOptionCode, setPaymentOptionCode] = useState(options.paymentOptions[0]?.code ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const idempotencyKeyRef = useRef<string | null>(null);

  const matchingShippingOptions = useMemo(() => options.shippingOptions.filter((option) =>
    !option.coveredGovernorates.length || option.coveredGovernorates.some((value) => value.trim() === address.governorate.trim()),
  ), [address.governorate, options.shippingOptions]);
  const selectedShipping = matchingShippingOptions.find((option) => option.id === shippingOptionId) ?? null;
  const selectedPayment = options.paymentOptions.find((option) => option.code === paymentOptionCode) ?? null;
  const grandTotal = ((Math.round(Number(cart.total) * 100) + Math.round(Number(selectedShipping?.fee ?? 0) * 100)) / 100).toFixed(2);
  const usingSavedAddress = Boolean(selectedAddressId && customer?.addresses.some((item) => item.id === selectedAddressId));

  function touchForm() {
    idempotencyKeyRef.current = null;
  }

  function updateAddress<K extends keyof AddressForm>(key: K, value: AddressForm[K]) {
    touchForm();
    if (key !== "email") setSelectedAddressId("");
    setAddress((current) => ({ ...current, [key]: value }));
    if (key === "governorate") {
      const nextOptions = options.shippingOptions.filter((option) => !option.coveredGovernorates.length || option.coveredGovernorates.some((name) => name.trim() === String(value).trim()));
      setShippingOptionId((current) => nextOptions.some((option) => option.id === current) ? current : nextOptions[0]?.id ?? "");
    }
  }

  function chooseAddress(addressId: string) {
    touchForm();
    setSelectedAddressId(addressId);
    if (!addressId) {
      setAddress(emptyAddress(customer));
      setShippingOptionId("");
      return;
    }
    const saved = customer?.addresses.find((item) => item.id === addressId);
    if (!saved) return;
    setAddress({
      customerName: saved.recipientName, phone: saved.phone, email: customer?.email ?? "",
      governorate: saved.governorate, city: saved.city, district: saved.district ?? "",
      streetAddress: saved.streetAddress, buildingNumber: saved.buildingNumber ?? "", floor: saved.floor ?? "",
      apartment: saved.apartment ?? "", landmark: saved.landmark ?? "", deliveryNotes: saved.deliveryNotes ?? "",
    });
    const matching = options.shippingOptions.filter((option) => !option.coveredGovernorates.length || option.coveredGovernorates.some((name) => name.trim() === saved.governorate.trim()));
    setShippingOptionId(matching[0]?.id ?? "");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice("");
    if (cartLoading || submitting) return;
    if (!cart.lineCount) { setError("سلة التسوق فارغة."); return; }
    if (cart.hasUnavailableItems) { setError("توجد منتجات أو كميات غير متاحة. ارجع إلى السلة وحدّث اختياراتك."); return; }
    if (!selectedShipping) { setError("اختر خيار شحن متاحًا لمحافظتك قبل تأكيد الطلب."); return; }
    if (!selectedPayment) { setError("لا توجد طريقة دفع مفعلة حاليًا. يرجى التواصل مع المتجر."); return; }
    if (!address.customerName.trim() || !address.phone.trim() || !address.governorate.trim() || !address.city.trim() || !address.streetAddress.trim()) {
      setError("أكمل الاسم ورقم الهاتف والمحافظة والمدينة أو المنطقة والشارع."); return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = idempotencyKeyRef.current ?? crypto.randomUUID();
      idempotencyKeyRef.current = idempotencyKey;
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          items: cart.items.map((line) => ({ variantId: line.variantId, quantity: line.quantity, expectedUnitPrice: line.unitPrice })),
          addressId: selectedAddressId || null,
          customerName: address.customerName,
          phone: address.phone,
          email: address.email || null,
          governorate: address.governorate,
          city: address.city,
          district: address.district,
          streetAddress: address.streetAddress,
          buildingNumber: address.buildingNumber,
          floor: address.floor,
          apartment: address.apartment,
          landmark: address.landmark,
          deliveryNotes: address.deliveryNotes,
          shippingOptionId: selectedShipping.id,
          expectedShippingFee: selectedShipping.fee,
          paymentOptionCode: selectedPayment.code,
        }),
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null) as { data?: { order?: { confirmationToken: string } }; error?: { message?: string; code?: string } } | null;
      if (!response.ok || !payload?.data?.order) {
        const code = payload?.error?.code;
        if (code === "CHECKOUT_PRICE_CHANGED" || code === "CHECKOUT_STOCK_CHANGED" || code === "CHECKOUT_CART_CHANGED" || code === "CHECKOUT_SHIPPING_FEE_CHANGED") {
          setNotice("لم يتم إنشاء الطلب. حدّث السلة والأسعار والتوفر، ثم راجع بيانات الشحن مرة أخرى.");
        }
        throw new Error(payload?.error?.message ?? "تعذر إتمام الطلب. حاول مرة أخرى.");
      }
      writeGuestCartItems([]);
      await clearCart().catch(() => undefined);
      router.push(`/checkout/success?token=${encodeURIComponent(payload.data.order.confirmationToken)}` as Route);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع أثناء إتمام الطلب.");
    } finally {
      setSubmitting(false);
    }
  }

  if (cartLoading) {
    return <main className="mx-auto max-w-[1180px] px-4 py-12 text-center text-sm text-[#75695d]">جارٍ تحميل السلة والتحقق من التوفر…</main>;
  }

  if (!cart.lineCount) {
    return (
      <main className="mx-auto max-w-[900px] px-4 py-12">
        <section className="rounded-2xl border border-[#e8e1d8] bg-white p-8 text-center">
          <h1 className="text-2xl font-bold">لا توجد منتجات لإتمام الطلب</h1>
          <p className="mt-3 text-sm text-[#75695d]">أضف المنتجات إلى سلة التسوق أولًا.</p>
          <Link href="/shop" className="mt-6 inline-flex h-11 items-center rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white">العودة للتسوق</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-7">
        <p className="text-xs font-semibold text-[#75695d]">الخطوة الأخيرة</p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">إتمام الطلب</h1>
        <p className="mt-2 text-sm leading-6 text-[#75695d]">راجع عنوان التوصيل وخيار الشحن وطريقة الدفع قبل تأكيد طلبك.</p>
      </div>

      {error ? <p role="alert" className="mb-4 rounded-xl bg-[#fbf2f0] px-4 py-3 text-sm leading-6 text-[#9a4b46]">{error}</p> : null}
      {notice ? <p role="status" className="mb-4 rounded-xl bg-[#f6f3ee] px-4 py-3 text-sm leading-6 text-[#75695d]">{notice} <Link href="/cart" className="font-bold underline">العودة إلى السلة</Link></p> : null}

      <form onSubmit={(event) => void submit(event)} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_370px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-4 sm:p-6">
            <div className="mb-4">
              <h2 className="text-lg font-bold">بيانات التوصيل</h2>
              <p className="mt-1 text-xs leading-6 text-[#75695d]">يمكنك إتمام الشراء كزائر أو باستخدام عنوان محفوظ في حسابك.</p>
            </div>

            {customer?.addresses.length ? (
              <label className="block text-sm font-semibold">اختيار عنوان محفوظ
                <select value={selectedAddressId} onChange={(event) => chooseAddress(event.target.value)} className={fieldClass}>
                  <option value="">استخدام عنوان جديد</option>
                  {customer.addresses.map((saved) => <option key={saved.id} value={saved.id}>{saved.label} — {saved.governorate}، {saved.city}{saved.isDefault ? " (افتراضي)" : ""}</option>)}
                </select>
              </label>
            ) : null}

            {usingSavedAddress ? (
              <div className="mt-4 rounded-xl bg-[#f6f3ee] p-4">
                <p className="font-semibold">{address.customerName} · {address.phone}</p>
                <p className="mt-2 text-sm leading-7 text-[#75695d]">{address.governorate}، {address.city}{address.district ? `، ${address.district}` : ""}<br />{address.streetAddress}{address.buildingNumber ? `، عقار ${address.buildingNumber}` : ""}{address.floor ? `، الدور ${address.floor}` : ""}{address.apartment ? `، شقة ${address.apartment}` : ""}{address.landmark ? `، ${address.landmark}` : ""}</p>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">الاسم الكامل
                  <input required minLength={2} maxLength={100} autoComplete="name" value={address.customerName} onChange={(event) => updateAddress("customerName", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold">رقم الهاتف
                  <input required maxLength={24} autoComplete="tel" inputMode="tel" value={address.phone} onChange={(event) => updateAddress("phone", event.target.value)} className={fieldClass} dir="ltr" />
                </label>
                <label className="text-sm font-semibold sm:col-span-2">البريد الإلكتروني (اختياري)
                  <input type="email" maxLength={254} autoComplete="email" value={address.email} onChange={(event) => updateAddress("email", event.target.value)} className={fieldClass} dir="ltr" />
                </label>
                <label className="text-sm font-semibold">المحافظة
                  <input required maxLength={60} autoComplete="address-level1" value={address.governorate} onChange={(event) => updateAddress("governorate", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold">المدينة أو المنطقة
                  <input required maxLength={80} autoComplete="address-level2" value={address.city} onChange={(event) => updateAddress("city", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold">الحي (اختياري)
                  <input maxLength={80} value={address.district} onChange={(event) => updateAddress("district", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold sm:col-span-2">الشارع والعنوان بالتفصيل
                  <input required maxLength={200} autoComplete="street-address" value={address.streetAddress} onChange={(event) => updateAddress("streetAddress", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold">رقم العقار (اختياري)
                  <input maxLength={30} value={address.buildingNumber} onChange={(event) => updateAddress("buildingNumber", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold">الدور (اختياري)
                  <input maxLength={30} value={address.floor} onChange={(event) => updateAddress("floor", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold">الشقة (اختياري)
                  <input maxLength={30} value={address.apartment} onChange={(event) => updateAddress("apartment", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold">علامة مميزة (اختياري)
                  <input maxLength={160} value={address.landmark} onChange={(event) => updateAddress("landmark", event.target.value)} className={fieldClass} />
                </label>
                <label className="text-sm font-semibold sm:col-span-2">ملاحظات التوصيل (اختياري)
                  <textarea rows={2} maxLength={500} value={address.deliveryNotes} onChange={(event) => updateAddress("deliveryNotes", event.target.value)} className={fieldClass} />
                </label>
              </div>
            )}

            {usingSavedAddress ? (
              <label className="mt-4 block text-sm font-semibold">البريد الإلكتروني (اختياري)
                <input type="email" maxLength={254} autoComplete="email" value={address.email} onChange={(event) => updateAddress("email", event.target.value)} className={fieldClass} dir="ltr" />
              </label>
            ) : null}
          </section>

          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-4 sm:p-6">
            <div className="mb-4">
              <h2 className="text-lg font-bold">اختيار الشحن</h2>
              <p className="mt-1 text-xs leading-6 text-[#75695d]">تُعرض خيارات الشحن التي تغطي المحافظة المحددة فقط، وتظهر التكلفة قبل التأكيد.</p>
            </div>
            {!address.governorate.trim() ? (
              <p className="rounded-lg bg-[#f6f3ee] px-3 py-3 text-sm text-[#75695d]">أدخل المحافظة أولًا لعرض خيارات الشحن المتاحة.</p>
            ) : matchingShippingOptions.length ? (
              <div className="space-y-2">
                {matchingShippingOptions.map((option) => (
                  <label key={option.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${shippingOptionId === option.id ? "border-[#75695d] bg-[#f6f3ee]" : "border-[#e8e1d8] bg-white"}`}>
                    <input type="radio" name="shippingOption" value={option.id} checked={shippingOptionId === option.id} onChange={() => { touchForm(); setShippingOptionId(option.id); }} className="mt-1 size-4 accent-[#75695d]" />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{option.name}</span>{option.description ? <span className="mt-1 block text-xs text-[#75695d]">{option.description}</span> : null}</span>
                    <strong className="shrink-0 text-sm">{formatStorefrontCurrency(option.fee, options.currencyCode)}</strong>
                  </label>
                ))}
              </div>
            ) : (
              <p role="alert" className="rounded-lg bg-[#fbf2f0] px-3 py-3 text-sm leading-6 text-[#9a4b46]">لا توجد خيارات شحن مفعلة لهذه المحافظة حاليًا. تواصل مع المتجر أو اختر محافظة يغطيها أحد الخيارات المتاحة.</p>
            )}
          </section>

          <section className="rounded-2xl border border-[#e8e1d8] bg-white p-4 sm:p-6">
            <h2 className="text-lg font-bold">طريقة الدفع</h2>
            <div className="mt-4 space-y-2">
              {options.paymentOptions.map((option) => (
                <label key={option.code} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${paymentOptionCode === option.code ? "border-[#75695d] bg-[#f6f3ee]" : "border-[#e8e1d8]"}`}>
                  <input type="radio" name="paymentOption" value={option.code} checked={paymentOptionCode === option.code} onChange={() => { touchForm(); setPaymentOptionCode(option.code); }} className="mt-1 size-4 accent-[#75695d]" />
                  <span><span className="block text-sm font-semibold">{option.name}</span>{option.description ? <span className="mt-1 block text-xs leading-5 text-[#75695d]">{option.description}</span> : null}</span>
                </label>
              ))}
              {!options.paymentOptions.length ? <p role="alert" className="rounded-lg bg-[#fbf2f0] px-3 py-3 text-sm text-[#9a4b46]">لا توجد طرق دفع مفعلة حاليًا.</p> : null}
            </div>
            <p className="mt-3 text-xs leading-6 text-[#75695d]">الدفع عند الاستلام هو طريقة الإطلاق الحالية. لن يتم تحصيل أي مبلغ إلكتروني عند تأكيد الطلب.</p>
          </section>
        </div>

        <aside className="rounded-2xl border border-[#e8e1d8] bg-white p-5 lg:sticky lg:top-28">
          <h2 className="text-base font-bold">ملخص الطلب</h2>
          <div className="mt-4 max-h-72 space-y-3 overflow-y-auto">
            {cart.items.map((line) => (
              <div key={line.variantId} className="flex justify-between gap-3 text-sm">
                <div className="min-w-0"><p className="font-semibold">{line.productName}</p><p className="mt-1 text-xs text-[#75695d]">{line.attributes.map((attribute) => attribute.value).join(" / ")} · {line.quantity} قطعة</p></div>
                <strong className="shrink-0">{formatStorefrontCurrency(line.lineTotal, cart.currencyCode)}</strong>
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-3 border-t border-[#e8e1d8] pt-4 text-sm">
            <div className="flex justify-between gap-3"><span className="text-[#75695d]">مجموع المنتجات</span><strong>{formatStorefrontCurrency(cart.subtotal, cart.currencyCode)}</strong></div>
            <div className="flex justify-between gap-3"><span className="text-[#75695d]">الخصومات</span><strong>{formatStorefrontCurrency(cart.discounts, cart.currencyCode)}</strong></div>
            <div className="flex justify-between gap-3"><span className="text-[#75695d]">الشحن</span><strong>{selectedShipping ? formatStorefrontCurrency(selectedShipping.fee, cart.currencyCode) : "يُحدد بعد اختيار المحافظة"}</strong></div>
            <div className="flex justify-between gap-3 border-t border-[#e8e1d8] pt-4 text-base"><strong>الإجمالي النهائي</strong><strong>{formatStorefrontCurrency(grandTotal, cart.currencyCode)}</strong></div>
          </div>
          {cart.hasUnavailableItems ? <p role="alert" className="mt-4 rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs leading-6 text-[#9a4b46]">توجد كميات غير متاحة. ارجع للسلة لتحديثها قبل التأكيد.</p> : null}
          {!options.shippingOptions.length ? <p className="mt-4 rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs leading-6 text-[#9a4b46]">لم يضف المتجر خيارات شحن بعد، لذلك لن يمكن إرسال الطلب حاليًا.</p> : null}
          <button type="submit" disabled={submitting || cart.hasUnavailableItems || !selectedShipping || !selectedPayment || !options.shippingOptions.length} className="mt-5 min-h-12 w-full rounded-[10px] bg-[#292724] px-5 text-sm font-semibold text-white transition hover:bg-[#413d38] disabled:cursor-not-allowed disabled:bg-[#b9b3ad]">
            {submitting ? "جارٍ تأكيد الطلب..." : "تأكيد الطلب"}
          </button>
          <p className="mt-3 text-center text-[11px] leading-5 text-[#8b8074]">بالضغط على تأكيد الطلب، سنعيد التحقق من السعر والتوفر والعنوان قبل إنشاء الطلب وحجز الكميات.</p>
          <Link href="/cart" className="mt-4 block text-center text-xs font-semibold text-[#75695d] underline underline-offset-4">العودة لتعديل السلة</Link>
        </aside>
      </form>
    </main>
  );
}

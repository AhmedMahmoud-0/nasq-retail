"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type {
  PosBarcodeMatch,
  PosCatalogData,
  PosCatalogProduct,
  PosCatalogVariant,
} from "@/modules/pos/pos-catalog-types";
import {
  addPosCartLine,
  calculatePosCartLineAmounts,
  calculatePosCartTotals,
  removePosCartLine,
  updatePosCartDiscount,
  updatePosCartQuantity,
  type PosCartCandidate,
  type PosCartLine,
} from "@/modules/pos/pos-cart";

interface PosWorkspaceProps {
  initialCatalog: PosCatalogData;
  cashierName: string;
}

interface PosCheckoutOptions {
  currencyCode: string | null;
  cashAccounts: Array<{ id: string; name: string; type: "CASH" | "BANK"; isDefault: boolean }>;
  paymentMethods: Array<{ id: string; code: string; name: string; requiresReference: boolean }>;
}

interface PosCashierSession {
  id: string;
  number: string;
  status: "OPEN" | "CLOSED";
  cashier: { id: string; name: string };
  cashAccount: { id: string; name: string; type: "CASH" };
  openingFloat: string;
  expectedCash: string;
  countedCash: string | null;
  cashDifference: string | null;
  openedAt: string;
  closedAt: string | null;
  salesCount: number;
  salesTotal: string;
  collectedTotal: string;
  payments: Array<{ paymentMethodId: string; code: string; name: string; amount: string; count: number }>;
}

interface PosSessionCashAccount {
  id: string;
  name: string;
  isDefault: boolean;
}

interface PosSaleReceipt {
  id: string;
  number: string;
  subtotal: string;
  discountTotal: string;
  total: string;
  currencyCode: string;
  cashierName: string;
  soldAt: string;
  payment: {
    cashMovementNumber: string;
    cashAccount: { name: string; type: "CASH" | "BANK" };
    paymentMethod: { name: string };
  } | null;
}

function formatMoney(value: string, currencyCode: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currencyCode}`;
  }
}

function Icon({ name, className = "size-5" }: { name: "search" | "barcode" | "cart" | "close" | "trash" | "arrow" | "plus" | "minus"; className?: string }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true as const,
  };

  if (name === "search") return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>;
  if (name === "barcode") return <svg {...common}><path d="M4 5v14M7 5v14M10 5v14M14 5v14M16 5v14M20 5v14" /><path d="M2.5 8h2M19.5 16h2" /></svg>;
  if (name === "cart") return <svg {...common}><path d="M3 4h2l2.1 10.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 1.9-1.4L21 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>;
  if (name === "close") return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
  if (name === "trash") return <svg {...common}><path d="M4 7h16M10 11v6m4-6v6M5.5 7l.8 13h11.4l.8-13M9 7V4h6v3" /></svg>;
  if (name === "plus") return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
  if (name === "minus") return <svg {...common}><path d="M5 12h14" /></svg>;
  return <svg {...common}><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
}

function ProductPrice({ product, currencyCode }: { product: PosCatalogProduct; currencyCode: string }) {
  const prices = product.variants.map((variant) => Number(variant.effectivePrice)).filter(Number.isFinite);
  if (prices.length === 0) return <span>{formatMoney(product.basePrice, currencyCode)}</span>;
  const lowest = Math.min(...prices).toFixed(2);
  const highest = Math.max(...prices).toFixed(2);
  return <span>{lowest === highest ? formatMoney(lowest, currencyCode) : `من ${formatMoney(lowest, currencyCode)}`}</span>;
}

function toPosCartCandidate(
  productId: string,
  productName: string,
  variant: PosCatalogVariant,
): PosCartCandidate {
  return {
    productId,
    productName,
    variantId: variant.id,
    sku: variant.sku,
    unitPrice: variant.effectivePrice,
    attributes: variant.attributes,
    available: variant.available,
    isAvailable: variant.isAvailable,
  };
}

function getEligibleCashAccounts(options: PosCheckoutOptions | null, paymentMethodId: string) {
  if (!options) return [];
  const method = options.paymentMethods.find((item) => item.id === paymentMethodId);
  return options.cashAccounts.filter((account) => {
    if (method?.code === "CASH") return account.type === "CASH";
    if (method && ["BANK_TRANSFER", "CARD"].includes(method.code)) return account.type === "BANK";
    return true;
  });
}

export function PosWorkspace({ initialCatalog, cashierName }: PosWorkspaceProps) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [isCatalogLoading, setIsCatalogLoading] = useState(false);
  const [isBarcodeLoading, setIsBarcodeLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [variantProduct, setVariantProduct] = useState<PosCatalogProduct | null>(null);
  const [cartLines, setCartLines] = useState<PosCartLine[]>([]);
  const cartLinesRef = useRef<PosCartLine[]>([]);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);
  const [isCheckoutSubmitting, setIsCheckoutSubmitting] = useState(false);
  const [checkoutOutcomeUnknown, setCheckoutOutcomeUnknown] = useState(false);
  const [checkoutOptions, setCheckoutOptions] = useState<PosCheckoutOptions | null>(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState("");
  const [selectedCashAccountId, setSelectedCashAccountId] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [saleReceipt, setSaleReceipt] = useState<PosSaleReceipt | null>(null);
  const [posSessionLoading, setPosSessionLoading] = useState(true);
  const [posSession, setPosSession] = useState<PosCashierSession | null>(null);
  const [sessionCashAccounts, setSessionCashAccounts] = useState<PosSessionCashAccount[]>([]);
  const [selectedSessionCashAccountId, setSelectedSessionCashAccountId] = useState("");
  const [openingFloat, setOpeningFloat] = useState("0.00");
  const [openingSessionNotes, setOpeningSessionNotes] = useState("");
  const [isOpeningSession, setIsOpeningSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isCloseSessionOpen, setIsCloseSessionOpen] = useState(false);
  const [countedCash, setCountedCash] = useState("");
  const [closingSessionNotes, setClosingSessionNotes] = useState("");
  const [isClosingSession, setIsClosingSession] = useState(false);
  const checkoutIdempotencyKeyRef = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const skipInitialSearch = useRef(true);

  const cartTotals = useMemo(() => calculatePosCartTotals(cartLines), [cartLines]);
  const eligibleCashAccounts = useMemo(
    () => getEligibleCashAccounts(checkoutOptions, selectedPaymentMethodId),
    [checkoutOptions, selectedPaymentMethodId],
  );
  const selectedPaymentMethod = checkoutOptions?.paymentMethods.find((method) => method.id === selectedPaymentMethodId);
  const isSelectedCashAccountEligible = eligibleCashAccounts.some((account) => account.id === selectedCashAccountId);
  const currencyCode = catalog.currencyCode || "EGP";

  const loadPosSession = useCallback(() => {
    void fetch("/api/pos/session", { method: "GET", cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as {
          data?: { session: PosCashierSession | null; cashAccounts: PosSessionCashAccount[]; currencyCode: string };
          error?: { message?: string };
        };
        if (!response.ok || !body.data) {
          throw new Error(body.error?.message ?? "تعذر تحميل بيانات الوردية.");
        }
        return body.data;
      })
      .then((data) => {
        setSessionError(null);
        setPosSession(data.session);
        setSessionCashAccounts(data.cashAccounts);
        setSelectedSessionCashAccountId((current) => current || data.cashAccounts.find((account) => account.isDefault)?.id || data.cashAccounts[0]?.id || "");
      })
      .catch((caught: unknown) => {
        setSessionError(caught instanceof Error ? caught.message : "تعذر تحميل بيانات الوردية.");
      })
      .finally(() => {
        setPosSessionLoading(false);
      });
  }, []);

  useEffect(() => {
    void loadPosSession();
  }, [loadPosSession]);

  const requestCatalog = useCallback(async (options: { searchValue: string; categoryId: string | null; page: number; append: boolean }, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (options.searchValue.trim()) params.set("search", options.searchValue.trim());
    if (options.categoryId) params.set("categoryId", options.categoryId);
    params.set("page", String(options.page));

    const response = await fetch(`/api/pos/catalog?${params.toString()}`, {
      method: "GET",
      cache: "no-store",
      signal,
    });
    const body = await response.json() as { data?: PosCatalogData; error?: { message?: string } };
    if (!response.ok || !body.data) {
      throw new Error(body.error?.message ?? "تعذر تحميل المنتجات. حاول مرة أخرى.");
    }

    if (options.append) {
      setCatalog((current) => ({
        ...body.data!,
        products: [...current.products, ...body.data!.products],
      }));
    } else {
      setCatalog(body.data);
    }
  }, []);

  useEffect(() => {
    if (skipInitialSearch.current) {
      skipInitialSearch.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsCatalogLoading(true);
      setError(null);
      void requestCatalog(
        { searchValue: search, categoryId: selectedCategoryId, page: 1, append: false },
        controller.signal,
      )
        .catch((caught: unknown) => {
          if (caught instanceof Error && caught.name === "AbortError") return;
          setError(caught instanceof Error ? caught.message : "تعذر تحميل المنتجات.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsCatalogLoading(false);
        });
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, selectedCategoryId, requestCatalog]);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const categories = useMemo(() => catalog.categories, [catalog.categories]);

  function commitCartLines(nextLines: PosCartLine[]) {
    cartLinesRef.current = nextLines;
    setCartLines(nextLines);
  }

  function addToCart(item: PosCartCandidate | PosBarcodeMatch) {
    if (!posSession) {
      setError("افتح وردية الكاشير أولًا قبل إضافة الأصناف إلى سلة البيع.");
      return;
    }
    setError(null);
    setNotice(null);

    const candidate: PosCartCandidate = "effectivePrice" in item
      ? {
          productId: item.productId,
          productName: item.productName,
          variantId: item.variantId,
          sku: item.sku,
          unitPrice: item.effectivePrice,
          attributes: item.attributes,
          available: item.available,
          isAvailable: item.isAvailable,
        }
      : item;

    try {
      const currentLines = cartLinesRef.current;
      const existingLine = currentLines.find((line) => line.variantId === candidate.variantId);
      commitCartLines(addPosCartLine(currentLines, candidate));
      setNotice(existingLine
        ? `تمت زيادة كمية ${candidate.productName} في السلة.`
        : `تمت إضافة ${candidate.productName} إلى سلة البيع.`);
      setVariantProduct(null);
      searchRef.current?.focus();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذرت إضافة الصنف إلى السلة.");
    }
  }

  function changeCartQuantity(variantId: string, quantity: number) {
    setError(null);
    try {
      commitCartLines(updatePosCartQuantity(cartLinesRef.current, variantId, quantity));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "الكمية المحددة غير صالحة.");
    }
  }

  function changeCartDiscount(variantId: string, discountPercent: number) {
    setError(null);
    try {
      commitCartLines(updatePosCartDiscount(cartLinesRef.current, variantId, discountPercent));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "نسبة الخصم غير صالحة.");
    }
  }

  function handleProductSelect(product: PosCatalogProduct) {
    if (!posSession) {
      setError("افتح وردية الكاشير أولًا قبل اختيار المنتجات.");
      return;
    }
    setError(null);
    setNotice(null);
    if (product.variants.length === 0) {
      setError("لا يمكن اختيار هذا المنتج بعد؛ لم يتم إنشاء متغير مخزني له. أنشئ متغيرًا مخزنيًا واربطه بالمخزون أولًا.");
      return;
    }
    if (product.variants.length === 1) {
      addToCart(toPosCartCandidate(product.id, product.name, product.variants[0]));
      return;
    }
    setVariantProduct(product);
  }

  async function handleBarcodeEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    const barcode = search.trim();
    if (!barcode) return;

    event.preventDefault();
    setIsBarcodeLoading(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/pos/catalog?barcode=${encodeURIComponent(barcode)}`, {
        method: "GET",
        cache: "no-store",
      });
      const body = await response.json() as { data?: PosCatalogData; error?: { message?: string } };
      if (!response.ok || !body.data) throw new Error(body.error?.message ?? "تعذر التحقق من الباركود.");
      if (!body.data.barcodeMatch) {
        // Enter may also be used after typing a SKU; the debounced text search
        // already scheduled from the input change will show matching products.
        setNotice("لم يوجد باركود مطابق؛ يعرض البحث النصي نتائج الاسم أو SKU إن وجدت.");
      } else {
        addToCart(body.data.barcodeMatch);
        setSearch("");
        searchRef.current?.focus();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر قراءة الباركود.");
    } finally {
      setIsBarcodeLoading(false);
    }
  }

  async function loadMore() {
    if (!catalog.hasMore || isLoadingMore) return;
    setIsLoadingMore(true);
    setError(null);
    try {
      await requestCatalog({
        searchValue: search,
        categoryId: selectedCategoryId,
        page: catalog.page + 1,
        append: true,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تحميل المزيد من المنتجات.");
    } finally {
      setIsLoadingMore(false);
    }
  }

  function removeCartLine(variantId: string) {
    commitCartLines(removePosCartLine(cartLinesRef.current, variantId));
    setNotice("تمت إزالة الصنف من سلة البيع.");
  }

  function clearCart() {
    commitCartLines([]);
    setNotice("تم إفراغ سلة البيع.");
  }

  async function openCheckout() {
    if (!posSession) {
      setError("لا يمكن إتمام البيع قبل فتح وردية الكاشير.");
      return;
    }
    if (cartLinesRef.current.length === 0) return;
    setIsMobileCartOpen(false);
    setIsCheckoutOpen(true);
    setIsCheckoutLoading(true);
    setCheckoutError(null);
    setCheckoutOptions(null);
    setSelectedPaymentMethodId("");
    setSelectedCashAccountId("");
    setPaymentReference("");
    if (!checkoutIdempotencyKeyRef.current) checkoutIdempotencyKeyRef.current = crypto.randomUUID();

    try {
      const response = await fetch("/api/pos/payment-options", { method: "GET", cache: "no-store" });
      const body = await response.json() as { data?: PosCheckoutOptions; error?: { message?: string } };
      if (!response.ok || !body.data) throw new Error(body.error?.message ?? "تعذر تحميل طرق الدفع وحسابات التحصيل.");
      setCheckoutOptions(body.data);
      const preferredMethod = body.data.paymentMethods.find((method) => method.code === "CASH") ?? body.data.paymentMethods[0];
      const preferredAccounts = body.data.cashAccounts.filter((account) => {
        if (preferredMethod?.code === "CASH") return account.type === "CASH";
        if (preferredMethod && ["BANK_TRANSFER", "CARD"].includes(preferredMethod.code)) return account.type === "BANK";
        return true;
      });
      const preferredAccount = (preferredMethod?.code === "CASH" && posSession
        ? preferredAccounts.find((account) => account.id === posSession.cashAccount.id)
        : undefined)
        ?? preferredAccounts.find((account) => account.isDefault)
        ?? preferredAccounts[0];
      setSelectedPaymentMethodId(preferredMethod?.id ?? "");
      setSelectedCashAccountId(preferredAccount?.id ?? "");
      if (!body.data.paymentMethods.length || !body.data.cashAccounts.length || !preferredAccount) {
        setCheckoutError("لا يوجد حساب تحصيل مناسب لطريقة الدفع المختارة. راجع إعدادات الخزينة والبنك وطرق الدفع.");
      }
      if (!body.data.currencyCode) setCheckoutError("عملة النشاط غير محددة. حدّد العملة من إعدادات النشاط أولًا.");
    } catch (caught) {
      setCheckoutError(caught instanceof Error ? caught.message : "تعذر تحميل خيارات الدفع.");
    } finally {
      setIsCheckoutLoading(false);
    }
  }

  async function submitCheckout() {
    if (!checkoutOptions || !selectedPaymentMethodId || !selectedCashAccountId || !isSelectedCashAccountEligible) {
      setCheckoutError("اختر طريقة الدفع وحساب تحصيل متوافقًا معها أولًا.");
      return;
    }
    const selectedMethod = checkoutOptions.paymentMethods.find((method) => method.id === selectedPaymentMethodId);
    if (!selectedMethod) {
      setCheckoutError("طريقة الدفع المختارة لم تعد متاحة. أعد فتح شاشة الدفع.");
      return;
    }
    if (selectedMethod.requiresReference && !paymentReference.trim()) {
      setCheckoutError("مرجع الدفع مطلوب لطريقة الدفع المختارة.");
      return;
    }

    setIsCheckoutSubmitting(true);
    setCheckoutError(null);
    setCheckoutOutcomeUnknown(true);
    if (!checkoutIdempotencyKeyRef.current) checkoutIdempotencyKeyRef.current = crypto.randomUUID();
    try {
      const response = await fetch("/api/pos/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: checkoutIdempotencyKeyRef.current,
          financeCashAccountId: selectedCashAccountId,
          paymentMethodId: selectedPaymentMethodId,
          reference: paymentReference.trim() || null,
          items: cartLinesRef.current.map((line) => ({
            variantId: line.variantId,
            quantity: line.quantity,
            expectedUnitPrice: line.unitPrice,
            discountPercent: line.discountPercent,
          })),
        }),
      });
      const body = await response.json() as { data?: { sale: PosSaleReceipt }; error?: { message?: string } };
      if (!response.ok) {
        if (response.status < 500) {
          checkoutIdempotencyKeyRef.current = null;
          setCheckoutOutcomeUnknown(false);
        }
        if (response.status === 409) {
          setPosSessionLoading(true);
          void loadPosSession();
        }
        throw new Error(body.error?.message ?? "تعذر إتمام البيع. راجع الرسالة وحاول مرة أخرى.");
      }
      if (!body.data?.sale) {
        throw new Error("وصل رد غير مكتمل من الخادم. أعد المحاولة من نفس الشاشة بنفس السلة لتأكيد نتيجة البيع.");
      }

      setCheckoutOutcomeUnknown(false);
      commitCartLines([]);
      checkoutIdempotencyKeyRef.current = null;
      setIsCheckoutOpen(false);
      setSaleReceipt(body.data.sale);
      setNotice(`تم تسجيل البيع ${body.data.sale.number} بنجاح.`);
      setPosSessionLoading(true);
      void loadPosSession();
    } catch (caught) {
      setCheckoutError(caught instanceof Error ? caught.message : "تعذر إتمام البيع. حاول مرة أخرى.");
    } finally {
      setIsCheckoutSubmitting(false);
    }
  }

  async function handleOpenSession() {
    if (!selectedSessionCashAccountId) {
      setSessionError("اختر خزينة نقدية لفتح الوردية.");
      return;
    }
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(openingFloat.trim())) {
      setSessionError("أدخل رصيدًا افتتاحيًا صحيحًا وبحد أقصى منزلتين عشريتين.");
      return;
    }
    setIsOpeningSession(true);
    setSessionError(null);
    try {
      const response = await fetch("/api/pos/session/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cashAccountId: selectedSessionCashAccountId,
          openingFloat: openingFloat.trim(),
          openingNotes: openingSessionNotes.trim() || null,
        }),
      });
      const body = await response.json() as { data?: { session: PosCashierSession }; error?: { message?: string } };
      if (!response.ok || !body.data?.session) throw new Error(body.error?.message ?? "تعذر فتح الوردية.");
      setPosSession(body.data.session);
      setNotice(`تم فتح الوردية ${body.data.session.number} بنجاح.`);
      setOpeningSessionNotes("");
      setError(null);
    } catch (caught) {
      setSessionError(caught instanceof Error ? caught.message : "تعذر فتح الوردية.");
    } finally {
      setIsOpeningSession(false);
    }
  }

  async function handleCloseSession() {
    if (!posSession) return;
    if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(countedCash.trim())) {
      setSessionError("أدخل قيمة النقدية الفعلية وبحد أقصى منزلتين عشريتين.");
      return;
    }
    setIsClosingSession(true);
    setSessionError(null);
    try {
      const response = await fetch("/api/pos/session/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: posSession.id,
          countedCash: countedCash.trim(),
          closingNotes: closingSessionNotes.trim() || null,
        }),
      });
      const body = await response.json() as { data?: { session: PosCashierSession }; error?: { message?: string } };
      if (!response.ok || !body.data?.session) throw new Error(body.error?.message ?? "تعذر إغلاق الوردية.");
      const closed = body.data.session;
      setPosSession(null);
      commitCartLines([]);
      setIsCloseSessionOpen(false);
      setCountedCash("");
      setClosingSessionNotes("");
      setNotice(`تم إغلاق الوردية ${closed.number}. المتوقع: ${formatMoney(closed.expectedCash, currencyCode)} · الفعلي: ${formatMoney(closed.countedCash ?? "0.00", currencyCode)} · الفرق: ${formatMoney(closed.cashDifference ?? "0.00", currencyCode)}.`);
      setError(null);
      setSessionError(null);
    } catch (caught) {
      setSessionError(caught instanceof Error ? caught.message : "تعذر إغلاق الوردية.");
    } finally {
      setIsClosingSession(false);
    }
  }

  function openCloseSessionDialog() {
    if (!posSession) return;
    setCountedCash(posSession.expectedCash);
    setClosingSessionNotes("");
    setSessionError(null);
    setIsCloseSessionOpen(true);
  }

  function closeCheckout() {
    if (isCheckoutSubmitting || checkoutOutcomeUnknown) return;
    setIsCheckoutOpen(false);
    setCheckoutError(null);
  }

  function renderCartPanel(compact = false) {
    return (
      <section className={`overflow-hidden rounded-xl border border-[#e8e1d8] bg-white ${compact ? "h-full" : ""}`} aria-label="سلة البيع">
        <div className="flex items-center justify-between border-b border-[#e8e1d8] px-4 py-4 sm:px-5">
          <div>
            <h2 className="text-lg font-semibold text-[#292724]">سلة البيع</h2>
            <p className="mt-1 text-sm text-[#75695d]">{cartTotals.lineCount} صنف · {cartTotals.quantityCount} قطعة</p>
          </div>
          <div className="flex items-center gap-2">
            {cartLines.length > 0 ? (
              <button type="button" onClick={clearCart} className="rounded-lg px-3 py-2 text-xs font-medium text-[#a33a32] hover:bg-[#a33a32]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a33a32]">
                إفراغ السلة
              </button>
            ) : null}
            {compact ? (
              <button type="button" onClick={() => setIsMobileCartOpen(false)} className="rounded-lg border border-[#e8e1d8] p-2 text-[#75695d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]" aria-label="إغلاق سلة البيع">
                <Icon name="close" />
              </button>
            ) : null}
          </div>
        </div>

        {cartLines.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-[#f6f3ee] text-[#75695d]"><Icon name="cart" className="size-7" /></span>
            <h3 className="mt-4 font-semibold text-[#292724]">سلة البيع فارغة</h3>
            <p className="mt-2 max-w-56 text-sm leading-6 text-[#75695d]">ابحث عن منتج أو تصفح التصنيفات، ثم أضف المتغير المطلوب إلى السلة.</p>
          </div>
        ) : (
          <div className="max-h-[min(62vh,720px)] space-y-0 divide-y divide-[#e8e1d8] overflow-y-auto">
            {cartLines.map((line) => {
              const amounts = calculatePosCartLineAmounts(line);
              return (
                <article key={line.variantId} data-testid="pos-cart-line" data-variant-id={line.variantId} className="space-y-3 px-4 py-4 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[#292724]">{line.productName}</h3>
                      <p className="mt-1 text-xs text-[#75695d]">{line.attributes.length ? line.attributes.map((item) => `${item.name}: ${item.value}`).join(" · ") : "بدون خصائص"}</p>
                      <p className="mt-1 text-xs text-[#75695d]" dir="ltr">{line.sku}</p>
                      <p className="mt-2 text-sm text-[#75695d]">سعر الوحدة: <span className="font-semibold text-[#292724]">{formatMoney(line.unitPrice, currencyCode)}</span></p>
                    </div>
                    <button type="button" onClick={() => removeCartLine(line.variantId)} className="shrink-0 rounded-lg border border-[#e8e1d8] p-2 text-[#75695d] hover:border-[#a33a32] hover:text-[#a33a32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]" aria-label={`إزالة ${line.productName}`}>
                      <Icon name="trash" className="size-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="mb-2 text-xs font-medium text-[#75695d]">الكمية · المتاح {line.availableQuantity}</p>
                      <div role="group" aria-label={`كمية ${line.productName}`} className="flex h-10 items-center gap-2 rounded-lg border border-[#e8e1d8] px-2">
                        <button type="button" onClick={() => changeCartQuantity(line.variantId, line.quantity - 1)} disabled={line.quantity <= 1} className="rounded-md p-1.5 text-[#75695d] hover:bg-[#f6f3ee] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]" aria-label={`تقليل كمية ${line.productName}`}>
                          <Icon name="minus" className="size-4" />
                        </button>
                        <span data-testid="pos-cart-line-quantity" className="min-w-5 flex-1 text-center text-sm font-semibold text-[#292724]" aria-label={`كمية ${line.productName}`}>{line.quantity}</span>
                        <button type="button" onClick={() => changeCartQuantity(line.variantId, line.quantity + 1)} disabled={line.quantity >= line.availableQuantity} className="rounded-md p-1.5 text-[#75695d] hover:bg-[#f6f3ee] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]" aria-label={`زيادة كمية ${line.productName}`}>
                          <Icon name="plus" className="size-4" />
                        </button>
                      </div>
                    </div>
                    <label className="block">
                      <span className="mb-2 block text-xs font-medium text-[#75695d]">خصم الصنف (%)</span>
                      <input type="number" min="0" max="100" step="0.5" value={line.discountPercent} onChange={(event) => changeCartDiscount(line.variantId, Number(event.target.value))} aria-label={`خصم ${line.productName}`} className="h-10 w-full rounded-lg border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35" />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f6f3ee]/70 px-3 py-2 text-xs">
                    <span className="text-[#75695d]">قبل الخصم: {formatMoney(amounts.subtotal, currencyCode)}</span>
                    <span className="text-[#a33a32]">الخصم: {formatMoney(amounts.discount, currencyCode)}</span>
                    <strong className="text-sm text-[#292724]">الإجمالي: {formatMoney(amounts.total, currencyCode)}</strong>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="border-t border-[#e8e1d8] bg-[#f6f3ee]/70 px-4 py-4 sm:px-5">
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between text-[#75695d]"><span>الإجمالي قبل الخصم</span><span>{formatMoney(cartTotals.subtotal, currencyCode)}</span></div>
            <div className="flex items-center justify-between text-[#a33a32]"><span>إجمالي الخصومات</span><span>- {formatMoney(cartTotals.discount, currencyCode)}</span></div>
            <div className="flex items-center justify-between border-t border-[#e8e1d8] pt-3 text-base font-bold text-[#292724]"><span>صافي السلة</span><span>{formatMoney(cartTotals.total, currencyCode)}</span></div>
          </div>
          <button type="button" onClick={() => void openCheckout()} disabled={!posSession || isCheckoutLoading || isCheckoutSubmitting || cartLines.length === 0} className="mt-4 flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#292724] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#403c37] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]">
            <span>إتمام البيع والتحصيل</span><Icon name="arrow" className="size-4" />
          </button>
          <p className="mt-3 text-xs leading-6 text-[#75695d]">يعاد التحقق من السعر والمخزون عند التأكيد. تسجيل البيع والتحصيل والقيد المحاسبي وصرف المخزون يتمون معًا أو لا يتم أي منهم.</p>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4" dir="rtl">
      <header className="flex flex-col gap-3 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-[#292724] text-white">
            <Icon name="barcode" className="size-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#75695d]">نَسَق · المبيعات</p>
            <h1 className="mt-0.5 text-xl font-bold text-[#292724]">نقطة البيع</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="rounded-lg border border-[#e8e1d8] bg-[#f6f3ee] px-3 py-2">
            <span className="text-[#75695d]">الكاشير: </span>
            <span className="font-semibold text-[#292724]">{cashierName}</span>
          </div>
          <div className="rounded-lg border border-[#e8e1d8] px-3 py-2 text-[#75695d]">
            المخزن: <span className="font-semibold text-[#292724]">{catalog.warehouse.name}</span>
          </div>
          <div className={`rounded-lg px-3 py-2 text-xs font-medium ${posSession ? "border border-[#2f6b4f]/20 bg-[#2f6b4f]/5 text-[#2f6b4f]" : "border border-[#b6a38f]/40 bg-[#f6f3ee] text-[#75695d]"}`}>
            حالة الوردية: {posSessionLoading ? "جارٍ التحميل…" : posSession ? "مفتوحة" : "غير مفتوحة"}
          </div>
        </div>
      </header>

      {posSessionLoading ? (
        <div className="rounded-xl border border-[#e8e1d8] bg-white px-4 py-6 text-center text-sm text-[#75695d]" role="status">جارٍ تحميل بيانات وردية الكاشير…</div>
      ) : posSession ? (
        <section className="space-y-4 rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5" aria-label="ملخص الوردية" data-testid="pos-active-session">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-[#292724]">الوردية الحالية</h2><span className="rounded-full bg-[#2f6b4f]/10 px-3 py-1 text-xs font-semibold text-[#2f6b4f]">مفتوحة</span></div>
              <p className="mt-1 text-xs text-[#75695d]">رقم الوردية <span className="font-semibold text-[#292724]" dir="ltr">{posSession.number}</span> · خزينة النقدية: <span className="font-semibold text-[#292724]">{posSession.cashAccount.name}</span></p>
            </div>
            <button type="button" onClick={openCloseSessionDialog} className="rounded-[10px] border border-[#a33a32]/25 px-4 py-2.5 text-sm font-semibold text-[#a33a32] hover:bg-[#a33a32]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a33a32]">إغلاق الوردية</button>
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">الرصيد الافتتاحي</p><p className="mt-1 text-base font-bold text-[#292724]">{formatMoney(posSession.openingFloat, currencyCode)}</p></div>
            <div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">عدد المبيعات</p><p className="mt-1 text-base font-bold text-[#292724]">{posSession.salesCount}</p></div>
            <div className="rounded-lg bg-[#f6f3ee] p-3"><p className="text-xs text-[#75695d]">إجمالي المبيعات</p><p className="mt-1 text-base font-bold text-[#292724]">{formatMoney(posSession.salesTotal, currencyCode)}</p></div>
            <div className="rounded-lg border border-[#b6a38f]/45 bg-[#f6f3ee]/60 p-3"><p className="text-xs text-[#75695d]">النقدية المتوقعة في الخزينة</p><p className="mt-1 text-base font-bold text-[#292724]">{formatMoney(posSession.expectedCash, currencyCode)}</p></div>
          </div>
          {posSession.payments.length ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-[#e8e1d8] pt-3"><span className="text-xs font-semibold text-[#75695d]">التحصيل حسب طريقة الدفع:</span>{posSession.payments.map((payment) => <span key={payment.paymentMethodId} className="rounded-lg border border-[#e8e1d8] px-3 py-2 text-xs text-[#75695d]">{payment.name}: <strong className="text-[#292724]">{formatMoney(payment.amount, currencyCode)}</strong> · {payment.count} عملية</span>)}</div>
          ) : <p className="border-t border-[#e8e1d8] pt-3 text-xs text-[#75695d]">لم تُسجّل مبيعات في هذه الوردية حتى الآن.</p>}
          <p className="text-[11px] text-[#75695d]">بدأت الوردية: {new Date(posSession.openedAt).toLocaleString("ar-EG")}. النقدية المتوقعة تشمل الرصيد الافتتاحي والتحصيلات المسجلة في خزينة الوردية فقط.</p>
        </section>
      ) : (
        <section className="rounded-xl border border-[#e8e1d8] bg-white p-4 sm:p-5" aria-label="فتح وردية الكاشير" data-testid="pos-open-session">
          <div className="mb-4"><h2 className="text-lg font-bold text-[#292724]">لا توجد وردية مفتوحة</h2><p className="mt-1 text-sm leading-6 text-[#75695d]">افتح وردية وحدد خزينة النقدية والرصيد الافتتاحي قبل إضافة المنتجات أو تسجيل أي عملية بيع.</p></div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <label className="block"><span className="mb-2 block text-xs font-medium text-[#75695d]">خزينة الوردية</span><select aria-label="خزينة الوردية" value={selectedSessionCashAccountId} onChange={(event) => setSelectedSessionCashAccountId(event.target.value)} disabled={!sessionCashAccounts.length || isOpeningSession} className="h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35 disabled:bg-[#f6f3ee]"><option value="">اختر خزينة نقدية</option>{sessionCashAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}{account.isDefault ? " · افتراضية" : ""}</option>)}</select></label>
            <label className="block"><span className="mb-2 block text-xs font-medium text-[#75695d]">الرصيد الافتتاحي النقدي</span><input aria-label="الرصيد الافتتاحي النقدي" type="number" min="0" step="0.01" value={openingFloat} onChange={(event) => setOpeningFloat(event.target.value)} disabled={isOpeningSession} className="h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35" /></label>
            <label className="block"><span className="mb-2 block text-xs font-medium text-[#75695d]">ملاحظات الافتتاح (اختياري)</span><input value={openingSessionNotes} onChange={(event) => setOpeningSessionNotes(event.target.value)} maxLength={500} disabled={isOpeningSession} placeholder="ملاحظات إضافية" className="h-11 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35" /></label>
          </div>
          {sessionError ? <p className="mt-3 rounded-lg border border-[#a33a32]/20 bg-[#a33a32]/5 px-3 py-2.5 text-sm text-[#a33a32]" role="alert">{sessionError}</p> : null}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-[#75695d]">فتح الوردية إجراء تشغيلي ولا ينشئ قيدًا محاسبيًا أو حركة خزينة تلقائيًا.</p><button type="button" onClick={() => void handleOpenSession()} disabled={!sessionCashAccounts.length || !selectedSessionCashAccountId || isOpeningSession} className="h-11 rounded-[10px] bg-[#292724] px-6 text-sm font-semibold text-white hover:bg-[#403c37] disabled:cursor-not-allowed disabled:opacity-45">{isOpeningSession ? "جارٍ فتح الوردية…" : "فتح الوردية"}</button></div>
          {!sessionCashAccounts.length ? <p className="mt-3 text-sm text-[#a33a32]">لا توجد خزينة نقدية نشطة صالحة. راجع إعدادات الخزينة والحسابات المالية.</p> : null}
        </section>
      )}
      {sessionError && posSession && !isCloseSessionOpen ? <p className="rounded-lg border border-[#a33a32]/20 bg-[#a33a32]/5 px-3 py-2.5 text-sm text-[#a33a32]" role="alert">{sessionError}</p> : null}

      <div className="rounded-xl border border-[#e8e1d8] bg-white p-3 sm:p-4">
        <label htmlFor="pos-product-search" className="mb-2 block text-sm font-semibold text-[#292724]">البحث عن منتج</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[#75695d]"><Icon name="search" /></span>
            <input
              ref={searchRef}
              id="pos-product-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="ابحث باسم المنتج أو SKU، أو امسح الباركود ثم اضغط Enter"
              autoComplete="off"
              className="h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-[#f6f3ee] pr-11 pl-4 text-sm text-[#292724] outline-none transition placeholder:text-[#75695d]/80 focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35"
            />
          </div>
          <div className="flex items-center justify-center gap-2 rounded-[10px] border border-[#e8e1d8] px-4 py-3 text-xs text-[#75695d] sm:min-w-44">
            <Icon name="barcode" className="size-4" />
            {isBarcodeLoading ? "جارٍ قراءة الباركود…" : "قارئ USB اختياري"}
          </div>
          {search ? (
            <button type="button" onClick={() => setSearch("")} className="rounded-[10px] border border-[#e8e1d8] px-4 py-3 text-sm font-medium text-[#75695d] hover:bg-[#f6f3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]">مسح البحث</button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-[#75695d]">يمكن البحث بالاسم أو SKU. قارئ الباركود USB يعمل كلوحة مفاتيح عند ضبطه على إرسال Enter بعد القراءة.</p>
      </div>

      {error ? <div role="alert" className="rounded-lg border border-[#a33a32]/25 bg-[#a33a32]/5 px-4 py-3 text-sm leading-6 text-[#a33a32]">{error}</div> : null}
      {notice ? <div role="status" className="rounded-lg border border-[#2f6b4f]/25 bg-[#2f6b4f]/5 px-4 py-3 text-sm leading-6 text-[#2f6b4f]">{notice}</div> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.8fr)] 2xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,0.8fr)]">
        <section className="min-w-0 space-y-3" aria-label="كتالوج المنتجات">
          <div className="rounded-xl border border-[#e8e1d8] bg-white p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#292724]">المنتجات</h2>
                <p className="mt-1 text-xs text-[#75695d]">اختر منتجًا، ثم حدد اللون والمقاس المتاحين إن وجدا.</p>
              </div>
              <span className="rounded-full bg-[#f6f3ee] px-3 py-1.5 text-xs text-[#75695d]">{catalog.products.length} نتيجة</span>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="تصفية حسب التصنيف">
              <button
                type="button"
                onClick={() => setSelectedCategoryId(null)}
                aria-pressed={selectedCategoryId === null}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] ${selectedCategoryId === null ? "border-[#292724] bg-[#292724] text-white" : "border-[#e8e1d8] bg-white text-[#75695d] hover:bg-[#f6f3ee]"}`}
              >
                كل التصنيفات
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setSelectedCategoryId((current) => current === category.id ? null : category.id)}
                  aria-pressed={selectedCategoryId === category.id}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] ${selectedCategoryId === category.id ? "border-[#292724] bg-[#292724] text-white" : "border-[#e8e1d8] bg-white text-[#75695d] hover:bg-[#f6f3ee]"}`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          {isCatalogLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4" aria-label="جارٍ تحميل المنتجات">
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="h-56 animate-pulse rounded-xl border border-[#e8e1d8] bg-white" />)}
            </div>
          ) : catalog.products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#b6a38f] bg-white px-5 py-14 text-center">
              <h3 className="font-semibold text-[#292724]">لا توجد منتجات مطابقة</h3>
              <p className="mt-2 text-sm text-[#75695d]">غيّر عبارة البحث أو اختر تصنيفًا آخر.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
              {catalog.products.map((product) => {
                const availableVariantCount = product.variants.filter((variant) => variant.isAvailable).length;
                const isSelectable = availableVariantCount > 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={!isSelectable || !posSession}
                    onClick={() => handleProductSelect(product)}
                    className={`group min-w-0 overflow-hidden rounded-xl border bg-white text-right transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d] disabled:cursor-not-allowed disabled:opacity-55 ${isSelectable ? "border-[#e8e1d8] hover:border-[#b6a38f] hover:bg-[#fdfcfb]" : "border-[#e8e1d8] opacity-75"}`}
                    aria-label={`اختيار ${product.name}`}
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-[#f6f3ee]">
                      {product.imageUrl ? (
                        <Image src={product.imageUrl} alt={product.name} fill sizes="(max-width: 640px) 45vw, (max-width: 1280px) 28vw, 220px" className="object-cover transition duration-200 group-hover:scale-[1.02]" unoptimized />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[#b6a38f]"><Icon name="cart" className="size-9" /></div>
                      )}
                      <span className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-[10px] font-semibold ${isSelectable ? "bg-[#2f6b4f] text-white" : "bg-[#75695d] text-white"}`}>
                        {isSelectable ? `متغيرات متاحة: ${availableVariantCount}` : product.variants.length ? "نفد المخزون" : "لا يوجد متغير مخزني"}
                      </span>
                    </div>
                    <div className="space-y-2 p-3">
                      <p className="truncate text-[11px] text-[#75695d]">{product.categoryName}</p>
                      <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-[#292724]">{product.name}</h3>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-bold text-[#292724]"><ProductPrice product={product} currencyCode={currencyCode} /></span>
                        <span className="rounded-full bg-[#f6f3ee] p-1.5 text-[#75695d]"><Icon name="arrow" className="size-4" /></span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {catalog.hasMore && !isCatalogLoading ? (
            <div className="flex justify-center">
              <button type="button" onClick={loadMore} disabled={isLoadingMore} className="rounded-[10px] border border-[#e8e1d8] bg-white px-5 py-3 text-sm font-medium text-[#292724] hover:bg-[#f6f3ee] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]">
                {isLoadingMore ? "جارٍ تحميل المزيد…" : "تحميل المزيد من المنتجات"}
              </button>
            </div>
          ) : null}
        </section>

        <div className="hidden min-w-0 lg:block">
          {renderCartPanel()}
        </div>
      </div>

      <div className="fixed inset-x-4 bottom-4 z-30 lg:hidden">
        <button type="button" onClick={() => setIsMobileCartOpen(true)} className="flex w-full items-center justify-between rounded-xl bg-[#292724] px-5 py-4 text-white shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b6a38f]">
          <span className="flex items-center gap-3"><Icon name="cart" /><span className="font-semibold">سلة البيع</span></span>
          <span className="rounded-full bg-white/15 px-3 py-1 text-sm">{cartTotals.quantityCount}</span>
        </button>
      </div>

      {isMobileCartOpen ? (
        <div className="fixed inset-0 z-50 bg-[#292724]/45 p-0 lg:hidden" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsMobileCartOpen(false); }}>
          <div className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-2xl bg-[#f6f3ee] p-3 pt-4 shadow-2xl sm:inset-y-0 sm:left-0 sm:right-auto sm:max-h-none sm:w-[min(420px,92vw)] sm:rounded-none sm:p-4">
            {renderCartPanel(true)}
          </div>
        </div>
      ) : null}

      {variantProduct ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#292724]/45 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setVariantProduct(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="pos-variant-dialog-title" className="max-h-[88vh] w-full max-w-xl overflow-hidden rounded-xl border border-[#e8e1d8] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#e8e1d8] px-5 py-4">
              <div>
                <h2 id="pos-variant-dialog-title" className="text-lg font-bold text-[#292724]">اختيار اللون والمقاس</h2>
                <p className="mt-1 text-sm text-[#75695d]">{variantProduct.name}</p>
              </div>
              <button type="button" onClick={() => setVariantProduct(null)} className="rounded-lg border border-[#e8e1d8] p-2 text-[#75695d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]" aria-label="إغلاق اختيار المتغير"><Icon name="close" /></button>
            </div>
            <div className="max-h-[65vh] space-y-2 overflow-y-auto p-4">
              {variantProduct.variants.map((variant: PosCatalogVariant) => (
                <button
                  key={variant.id}
                  data-testid={`pos-variant-option-${variant.id}`}
                  type="button"
                  disabled={!variant.isAvailable || !posSession}
                  onClick={() => addToCart(toPosCartCandidate(variantProduct.id, variantProduct.name, variant))}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#e8e1d8] p-4 text-right transition hover:border-[#b6a38f] disabled:cursor-not-allowed disabled:bg-[#f6f3ee] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#75695d]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#292724]">{variant.attributes.length ? variant.attributes.map((item) => `${item.name}: ${item.value}`).join(" · ") : "المتغير الافتراضي"}</p>
                    <p className="mt-1 text-xs text-[#75695d]" dir="ltr">{variant.sku}</p>
                    <p className="mt-1 text-xs text-[#75695d]">المتاح: {variant.available}</p>
                  </div>
                  <div className="shrink-0 text-left">
                    <p className="font-bold text-[#292724]">{formatMoney(variant.effectivePrice, currencyCode)}</p>
                    <p className={`mt-1 text-xs font-medium ${variant.isAvailable ? "text-[#2f6b4f]" : "text-[#a33a32]"}`}>{variant.isAvailable ? "متاح للبيع" : "غير متاح"}</p>
                  </div>
                </button>
              ))}
            </div>
            <div className="border-t border-[#e8e1d8] bg-[#f6f3ee]/70 px-5 py-3 text-xs text-[#75695d]">المتغير غير المتاح لا يمكن اختياره، ولا يتغير المخزون أثناء فتح هذه النافذة.</div>
          </section>
        </div>
      ) : null}
      {isCloseSessionOpen && posSession ? (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-[#292724]/50 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isClosingSession) setIsCloseSessionOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="pos-session-close-title" className="w-full max-w-lg rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs font-medium text-[#75695d]">{posSession.number}</p><h2 id="pos-session-close-title" className="mt-1 text-xl font-bold text-[#292724]">إغلاق الوردية</h2><p className="mt-1 text-sm text-[#75695d]">أدخل النقدية الفعلية بعد عدّ محتويات خزينة الوردية.</p></div>
              <button type="button" disabled={isClosingSession} onClick={() => setIsCloseSessionOpen(false)} className="rounded-lg border border-[#e8e1d8] p-2 text-[#75695d] disabled:opacity-40" aria-label="إلغاء إغلاق الوردية"><Icon name="close" /></button>
            </div>
            <div className="mt-4 space-y-3 rounded-lg bg-[#f6f3ee] p-4 text-sm">
              <div className="flex justify-between gap-3"><span className="text-[#75695d]">الرصيد الافتتاحي</span><strong className="text-[#292724]">{formatMoney(posSession.openingFloat, currencyCode)}</strong></div>
              <div className="flex justify-between gap-3"><span className="text-[#75695d]">إجمالي المبيعات</span><strong className="text-[#292724]">{formatMoney(posSession.salesTotal, currencyCode)}</strong></div>
              <div className="flex justify-between gap-3 border-t border-[#e8e1d8] pt-3"><span className="font-semibold text-[#75695d]">النقدية المتوقعة</span><strong className="text-lg text-[#292724]">{formatMoney(posSession.expectedCash, currencyCode)}</strong></div>
            </div>
            <label className="mt-4 block"><span className="mb-2 block text-sm font-medium text-[#75695d]">النقدية الفعلية بعد العد</span><input aria-label="النقدية الفعلية" type="number" min="0" step="0.01" value={countedCash} onChange={(event) => setCountedCash(event.target.value)} disabled={isClosingSession} className="h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-base font-semibold text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35" /></label>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-[#e8e1d8] px-3 py-3"><span className="text-sm text-[#75695d]">الفرق المتوقع</span><strong className={`text-base ${Number(countedCash) - Number(posSession.expectedCash) === 0 ? "text-[#2f6b4f]" : "text-[#a33a32]"}`}>{countedCash.trim() && Number.isFinite(Number(countedCash)) ? formatMoney((Number(countedCash) - Number(posSession.expectedCash)).toFixed(2), currencyCode) : "—"}</strong></div>
            <label className="mt-3 block"><span className="mb-2 block text-xs font-medium text-[#75695d]">ملاحظات الإغلاق (اختياري)</span><textarea value={closingSessionNotes} onChange={(event) => setClosingSessionNotes(event.target.value)} maxLength={500} rows={2} disabled={isClosingSession} className="w-full resize-y rounded-[10px] border border-[#e8e1d8] bg-white px-3 py-2 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35" /></label>
            {sessionError ? <p className="mt-3 rounded-lg border border-[#a33a32]/20 bg-[#a33a32]/5 px-3 py-2.5 text-sm text-[#a33a32]" role="alert">{sessionError}</p> : null}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row"><button type="button" onClick={() => setIsCloseSessionOpen(false)} disabled={isClosingSession} className="h-11 flex-1 rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold text-[#75695d] disabled:opacity-50">متابعة الوردية</button><button type="button" onClick={() => void handleCloseSession()} disabled={isClosingSession || !/^\d{1,14}(?:\.\d{1,2})?$/.test(countedCash.trim())} className="h-11 flex-1 rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white hover:bg-[#403c37] disabled:cursor-not-allowed disabled:opacity-45">{isClosingSession ? "جارٍ إغلاق الوردية…" : "تأكيد إغلاق الوردية"}</button></div>
            <p className="mt-3 text-xs leading-5 text-[#75695d]">إغلاق الوردية يحفظ المطابقة النقدية وسجل التدقيق فقط، ولا ينشئ قيدًا محاسبيًا جديدًا للمبيعات المسجلة.</p>
          </section>
        </div>
      ) : null}

      {isCheckoutOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#292724]/50 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCheckout(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="pos-checkout-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#e8e1d8] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#e8e1d8] px-5 py-4">
              <div>
                <p className="text-xs font-medium text-[#75695d]">نَسَق · نقطة البيع</p>
                <h2 id="pos-checkout-title" className="mt-1 text-xl font-bold text-[#292724]">إتمام البيع والتحصيل</h2>
              </div>
              <button type="button" onClick={closeCheckout} disabled={isCheckoutSubmitting || checkoutOutcomeUnknown} className="rounded-lg border border-[#e8e1d8] p-2 text-[#75695d] disabled:opacity-40" aria-label="العودة إلى سلة البيع"><Icon name="close" /></button>
            </div>
            <div className="space-y-4 p-5">
              <div className="rounded-xl bg-[#f6f3ee] p-4">
                <div className="flex items-center justify-between text-sm text-[#75695d]"><span>عدد الأصناف</span><span>{cartTotals.lineCount} صنف · {cartTotals.quantityCount} قطعة</span></div>
                <div className="mt-2 flex items-center justify-between text-sm text-[#75695d]"><span>إجمالي الخصم</span><span>{formatMoney(cartTotals.discount, checkoutOptions?.currencyCode || currencyCode)}</span></div>
                <div className="mt-3 flex items-center justify-between border-t border-[#e8e1d8] pt-3 text-lg font-bold text-[#292724]"><span>المطلوب تحصيله</span><span>{formatMoney(cartTotals.total, checkoutOptions?.currencyCode || currencyCode)}</span></div>
              </div>

              {isCheckoutLoading ? (
                <div className="rounded-lg border border-[#e8e1d8] px-4 py-8 text-center text-sm text-[#75695d]" role="status">جارٍ تحميل طرق الدفع وحسابات التحصيل…</div>
              ) : (
                <>
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-[#292724]">طريقة الدفع</span>
                    <select aria-label="طريقة الدفع" value={selectedPaymentMethodId} disabled={checkoutOutcomeUnknown} onChange={(event) => {
                      const nextMethodId = event.target.value;
                      setSelectedPaymentMethodId(nextMethodId);
                      setPaymentReference("");
                      const eligibleAccounts = getEligibleCashAccounts(checkoutOptions, nextMethodId);
                      if (!eligibleAccounts.some((account) => account.id === selectedCashAccountId)) {
                        const nextMethod = checkoutOptions?.paymentMethods.find((method) => method.id === nextMethodId);
                        const sessionCashAccount = nextMethod?.code === "CASH"
                          ? eligibleAccounts.find((account) => account.id === posSession?.cashAccount.id)
                          : undefined;
                        setSelectedCashAccountId(sessionCashAccount?.id ?? eligibleAccounts.find((account) => account.isDefault)?.id ?? eligibleAccounts[0]?.id ?? "");
                      }
                    }} className="h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35">
                      <option value="">اختر طريقة الدفع</option>
                      {(checkoutOptions?.paymentMethods ?? []).map((method) => <option key={method.id} value={method.id}>{method.name}{method.requiresReference ? " · يتطلب مرجعًا" : ""}</option>)}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-[#292724]">حساب التحصيل</span>
                    <select aria-label="حساب التحصيل" value={selectedCashAccountId} disabled={checkoutOutcomeUnknown} onChange={(event) => setSelectedCashAccountId(event.target.value)} className="h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35">
                      <option value="">اختر الخزينة أو البنك</option>
                      {eligibleCashAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.type === "CASH" ? "خزينة" : "بنك"}{account.isDefault ? " · افتراضي" : ""}</option>)}
                    </select>
                  </label>
                  {selectedPaymentMethodId && eligibleCashAccounts.length === 0 ? (
                    <p className="text-xs leading-5 text-[#a33a32]">لا يوجد حساب تحصيل نشط متوافق مع طريقة الدفع المختارة. راجع إعدادات الخزينة والبنك.</p>
                  ) : null}

                  {checkoutOptions?.paymentMethods.find((method) => method.id === selectedPaymentMethodId)?.requiresReference ? (
                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold text-[#292724]">مرجع الدفع</span>
                      <input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} disabled={checkoutOutcomeUnknown} maxLength={120} placeholder="رقم العملية أو مرجع التحويل" className="h-12 w-full rounded-[10px] border border-[#e8e1d8] bg-white px-3 text-sm text-[#292724] outline-none focus:border-[#75695d] focus:ring-2 focus:ring-[#b6a38f]/35" />
                    </label>
                  ) : null}
                </>
              )}

              {checkoutError ? <p className="rounded-lg border border-[#a33a32]/20 bg-[#a33a32]/5 px-3 py-3 text-sm leading-6 text-[#a33a32]" role="alert">{checkoutError}</p> : null}
              {checkoutOutcomeUnknown ? <p className="rounded-lg border border-[#b6a38f] bg-[#f6f3ee] px-3 py-3 text-sm leading-6 text-[#75695d]">نتيجة المحاولة السابقة غير مؤكدة. أعد المحاولة من هنا بنفس السلة؛ لا تغلق الشاشة حتى تتأكد النتيجة.</p> : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button type="button" onClick={closeCheckout} disabled={isCheckoutSubmitting || checkoutOutcomeUnknown} className="h-12 flex-1 rounded-[10px] border border-[#e8e1d8] px-4 text-sm font-semibold text-[#75695d] disabled:opacity-50">العودة إلى السلة</button>
                <button type="button" onClick={() => void submitCheckout()} disabled={isCheckoutLoading || isCheckoutSubmitting || !checkoutOptions?.currencyCode || !checkoutOptions.cashAccounts.length || !checkoutOptions.paymentMethods.length || !isSelectedCashAccountEligible || (Boolean(selectedPaymentMethod?.requiresReference) && !paymentReference.trim()) || Number(cartTotals.total) <= 0} className="h-12 flex-1 rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white hover:bg-[#403c37] disabled:cursor-not-allowed disabled:opacity-45">
                  {isCheckoutSubmitting ? "جارٍ تسجيل البيع…" : "تأكيد الدفع وإتمام البيع"}
                </button>
              </div>
              <p className="text-xs leading-5 text-[#75695d]">سيعاد التحقق من السعر والكمية المتاحة على الخادم. لا يُسجّل التحصيل أو القيد أو صرف المخزون إلا عند نجاح العملية كاملة.</p>
            </div>
          </section>
        </div>
      ) : null}

      {saleReceipt ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#292724]/50 p-3 sm:p-6" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="pos-sale-receipt-title" className="w-full max-w-md rounded-xl border border-[#e8e1d8] bg-white p-5 shadow-2xl">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#2f6b4f]/10 text-[#2f6b4f]">
              <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
            </div>
            <div className="mt-4 text-center">
              <h2 id="pos-sale-receipt-title" className="text-xl font-bold text-[#292724]">تم تسجيل البيع بنجاح</h2>
              <p className="mt-2 text-sm text-[#75695d]">رقم العملية: <span className="font-semibold text-[#292724]" dir="ltr">{saleReceipt.number}</span></p>
              <p className="mt-4 text-2xl font-bold text-[#292724]">{formatMoney(saleReceipt.total, saleReceipt.currencyCode)}</p>
            </div>
            <div className="mt-5 space-y-3 rounded-lg bg-[#f6f3ee] p-4 text-sm">
              <div className="flex justify-between gap-3"><span className="text-[#75695d]">طريقة الدفع</span><strong className="text-[#292724]">{saleReceipt.payment?.paymentMethod.name ?? "—"}</strong></div>
              <div className="flex justify-between gap-3"><span className="text-[#75695d]">حساب التحصيل</span><strong className="text-[#292724]">{saleReceipt.payment?.cashAccount.name ?? "—"}</strong></div>
              <div className="flex justify-between gap-3"><span className="text-[#75695d]">رقم حركة التحصيل</span><strong className="text-[#292724]" dir="ltr">{saleReceipt.payment?.cashMovementNumber ?? "—"}</strong></div>
            </div>
            <button type="button" onClick={() => setSaleReceipt(null)} className="mt-5 h-12 w-full rounded-[10px] bg-[#292724] px-4 text-sm font-semibold text-white hover:bg-[#403c37]">بدء عملية بيع جديدة</button>
          </section>
        </div>
      ) : null}
    </div>
  );
}

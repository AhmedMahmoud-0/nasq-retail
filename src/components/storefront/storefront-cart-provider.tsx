"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CartItemInput } from "@/modules/storefront/cart-validation";
import {
  addGuestCartItem,
  readGuestCartItems,
  removeGuestCartItem,
  updateGuestCartItem,
  writeGuestCartItems,
  replaceGuestCartItem,
} from "@/lib/guest-cart";

export type StorefrontCartLine = {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  categoryName: string;
  imageUrl: string | null;
  sku: string;
  attributes: Array<{ name: string; key: string; value: string }>;
  unitPrice: string;
  quantity: number;
  availableQuantity: number;
  isAvailable: boolean;
  isQuantityAvailable: boolean;
  lineTotal: string;
  variantOptions: Array<{ variantId: string; label: string; attributes: Array<{ name: string; key: string; value: string }>; unitPrice: string; availableQuantity: number; isAvailable: boolean }>;
};

export type StorefrontCartSnapshot = {
  items: StorefrontCartLine[];
  itemCount: number;
  lineCount: number;
  subtotal: string;
  discounts: string;
  total: string;
  currencyCode: string;
  invalidVariantIds: string[];
  hasUnavailableItems: boolean;
};

type CartContextValue = {
  cart: StorefrontCartSnapshot;
  loading: boolean;
  addItem: (variantId: string, quantity: number) => Promise<void>;
  updateQuantity: (variantId: string, quantity: number) => Promise<void>;
  removeItem: (variantId: string) => Promise<void>;
  replaceItem: (variantId: string, newVariantId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  notice: string | null;
};

const EMPTY_CART: StorefrontCartSnapshot = {
  items: [], itemCount: 0, lineCount: 0, subtotal: "0.00", discounts: "0.00", total: "0.00",
  currencyCode: "EGP", invalidVariantIds: [], hasUnavailableItems: false,
};

const CartContext = createContext<CartContextValue | null>(null);

async function readCartResponse(response: Response): Promise<StorefrontCartSnapshot> {
  const result = await response.json().catch(() => null) as { data?: { cart?: StorefrontCartSnapshot }; error?: { message?: string } } | null;
  if (!response.ok || !result?.data?.cart) {
    throw new Error(result?.error?.message ?? "تعذر تحديث السلة. حاول مرة أخرى.");
  }
  return result.data.cart;
}

async function previewGuestCart(items: CartItemInput[]) {
  const response = await fetch("/api/cart/preview", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }), cache: "no-store",
  });
  const cart = await readCartResponse(response);
  if (cart.invalidVariantIds.length) {
    const invalid = new Set(cart.invalidVariantIds);
    writeGuestCartItems(items.filter((item) => !invalid.has(item.variantId)));
  }
  return cart;
}

export function StorefrontCartProvider({ isCustomer, children }: { isCustomer: boolean; children: ReactNode }) {
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      const guestItems = readGuestCartItems();
      if (isCustomer) {
        if (guestItems.length) {
          const mergeResponse = await fetch("/api/cart/merge", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: guestItems }), cache: "no-store",
          });
          if (mergeResponse.status === 401) return previewGuestCart(guestItems);
          const result = await mergeResponse.json().catch(() => null) as { data?: { cart?: StorefrontCartSnapshot; skippedVariantIds?: string[]; adjustedVariantIds?: string[] }; error?: { message?: string } } | null;
          if (!mergeResponse.ok || !result?.data?.cart) throw new Error(result?.error?.message ?? "تعذر دمج سلة التسوق.");
          writeGuestCartItems([]);
          if (result.data.skippedVariantIds?.length || result.data.adjustedVariantIds?.length) {
            setNotice("تم دمج المنتجات التي أمكن إضافتها، مع استبعاد المتغيرات غير المتاحة أو التي تجاوزت حد السلة وضبط الكميات حسب المخزون.");
          }
          return result.data.cart;
        }
        const response = await fetch("/api/cart", { cache: "no-store" });
        if (response.status === 401) return previewGuestCart(guestItems);
        return readCartResponse(response);
      }
      return previewGuestCart(guestItems);
    }).then((nextCart) => {
      if (active) setCart(nextCart);
    }).catch(() => {
      if (active) setCart(EMPTY_CART);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [isCustomer]);

  const addItem = useCallback(async (variantId: string, quantity: number) => {
    if (isCustomer) {
      const response = await fetch("/api/cart/items", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ variantId, quantity }),
      });
      if (response.status !== 401) {
        const nextCart = await readCartResponse(response);
        setCart(nextCart);
        return;
      }
    }
    const nextItems = addGuestCartItem({ variantId, quantity });
    if (!nextItems.some((line) => line.variantId === variantId)) throw new Error("وصلت السلة إلى الحد الأقصى من المتغيرات المختلفة.");
    const nextCart = await previewGuestCart(nextItems);
    const addedLine = nextCart.items.find((line) => line.variantId === variantId);
    if (!addedLine) throw new Error("هذا المتغير لم يعد متاحًا في المتجر.");
    if (!addedLine.isQuantityAvailable) throw new Error(`الكمية المطلوبة غير متاحة. المتاح حاليًا ${addedLine.availableQuantity.toLocaleString("ar-EG")} قطعة.`);
    writeGuestCartItems(nextItems);
    setCart(nextCart);
  }, [isCustomer]);

  const updateQuantity = useCallback(async (variantId: string, quantity: number) => {
    if (isCustomer) {
      const response = await fetch(`/api/cart/items/${encodeURIComponent(variantId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quantity }),
      });
      if (response.status !== 401) {
        const nextCart = await readCartResponse(response);
        setCart(nextCart);
        return;
      }
    }
    const nextItems = updateGuestCartItem(variantId, quantity);
    const nextCart = await previewGuestCart(nextItems);
    const line = nextCart.items.find((item) => item.variantId === variantId);
    if (!line) throw new Error("هذا المتغير لم يعد متاحًا. احذف الصنف من السلة.");
    if (!line.isQuantityAvailable) throw new Error(`الكمية المطلوبة غير متاحة. المتاح حاليًا ${line.availableQuantity.toLocaleString("ar-EG")} قطعة.`);
    writeGuestCartItems(nextItems);
    setCart(nextCart);
  }, [isCustomer]);

  const removeItem = useCallback(async (variantId: string) => {
    if (isCustomer) {
      const response = await fetch(`/api/cart/items/${encodeURIComponent(variantId)}`, { method: "DELETE" });
      if (response.status !== 401) {
        const nextCart = await readCartResponse(response);
        setCart(nextCart);
        return;
      }
    }
    const nextItems = removeGuestCartItem(variantId);
    const nextCart = await previewGuestCart(nextItems);
    writeGuestCartItems(nextItems);
    setCart(nextCart);
  }, [isCustomer]);

  const replaceItem = useCallback(async (variantId: string, newVariantId: string) => {
    if (isCustomer) {
      const response = await fetch(`/api/cart/items/${encodeURIComponent(variantId)}/replace`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ newVariantId }),
      });
      if (response.status !== 401) {
        const nextCart = await readCartResponse(response);
        setCart(nextCart);
        return;
      }
    }
    const nextItems = replaceGuestCartItem(variantId, newVariantId);
    const nextCart = await previewGuestCart(nextItems);
    const replacedLine = nextCart.items.find((line) => line.variantId === newVariantId);
    if (!replacedLine) throw new Error("المتغير البديل لم يعد متاحًا.");
    if (!replacedLine.isQuantityAvailable) throw new Error(`الكمية المطلوبة من المتغير البديل غير متاحة. المتاح حاليًا ${replacedLine.availableQuantity.toLocaleString("ar-EG")} قطعة.`);
    writeGuestCartItems(nextItems);
    setCart(nextCart);
  }, [isCustomer]);

  const clearCart = useCallback(async () => {
    if (isCustomer) {
      const response = await fetch("/api/cart", { method: "DELETE" });
      if (response.status !== 401) {
        const nextCart = await readCartResponse(response);
        setCart(nextCart);
        return;
      }
    }
    writeGuestCartItems([]);
    setCart(await previewGuestCart([]));
  }, [isCustomer]);

  const value = useMemo(() => ({ cart, loading, addItem, updateQuantity, removeItem, replaceItem, clearCart, notice }), [cart, loading, addItem, updateQuantity, removeItem, replaceItem, clearCart, notice]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useStorefrontCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("useStorefrontCart must be used inside StorefrontCartProvider.");
  return value;
}

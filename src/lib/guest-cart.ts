import type { CartItemInput } from "@/modules/storefront/cart-validation";

const STORAGE_KEY = "nasq:guest-cart:v1";
const MAX_CART_ITEMS = 50;
const MAX_CART_QUANTITY = 99;

export function parseGuestCartItems(raw: string | null): CartItemInput[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const merged = new Map<string, number>();
    for (const item of value) {
      if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
      const record = item as Record<string, unknown>;
      if (Object.keys(record).some((key) => key !== "variantId" && key !== "quantity")) continue;
      const variantId = record.variantId;
      const quantity = record.quantity;
      if (typeof variantId !== "string" || !variantId.trim() || variantId.length > 128) continue;
      if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_CART_QUANTITY) continue;
      if (merged.has(variantId)) continue;
      merged.set(variantId, quantity);
      if (merged.size >= MAX_CART_ITEMS) break;
    }
    return Array.from(merged, ([variantId, quantity]) => ({ variantId, quantity }));
  } catch {
    return [];
  }
}

export function readGuestCartItems(): CartItemInput[] {
  if (typeof window === "undefined") return [];
  try { return parseGuestCartItems(window.localStorage.getItem(STORAGE_KEY)); }
  catch { return []; }
}

export function writeGuestCartItems(items: CartItemInput[]) {
  if (typeof window === "undefined") return;
  try {
    const normalized = items.slice(0, MAX_CART_ITEMS);
    if (normalized.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be disabled by the browser; in-memory cart actions remain usable.
  }
}

export function buildGuestCartAddition(items: CartItemInput[], item: CartItemInput): CartItemInput[] {
  if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_CART_QUANTITY) {
    throw new Error("الكمية يجب أن تكون عددًا صحيحًا من 1 إلى 99.");
  }
  const existing = items.find((line) => line.variantId === item.variantId);
  if (existing) {
    const nextQuantity = existing.quantity + item.quantity;
    if (nextQuantity > MAX_CART_QUANTITY) throw new Error("لا يمكن أن تتجاوز كمية المتغير الواحد 99 قطعة.");
    return items.map((line) => line.variantId === item.variantId ? { ...line, quantity: nextQuantity } : line);
  }
  return items.length >= MAX_CART_ITEMS ? items : [...items, item];
}

export function addGuestCartItem(item: CartItemInput): CartItemInput[] {
  return buildGuestCartAddition(readGuestCartItems(), item);
}

export function updateGuestCartItem(variantId: string, quantity: number): CartItemInput[] {
  return readGuestCartItems().map((line) => line.variantId === variantId ? { ...line, quantity } : line);
}

export function removeGuestCartItem(variantId: string): CartItemInput[] {
  return readGuestCartItems().filter((line) => line.variantId !== variantId);
}

export function buildGuestCartReplacement(items: CartItemInput[], currentVariantId: string, newVariantId: string): CartItemInput[] {
  const source = items.find((line) => line.variantId === currentVariantId);
  if (!source || currentVariantId === newVariantId) return items;
  const target = items.find((line) => line.variantId === newVariantId);
  const replaced = items.filter((line) => line.variantId !== currentVariantId && line.variantId !== newVariantId);
  return [...replaced, { variantId: newVariantId, quantity: source.quantity + (target?.quantity ?? 0) }];
}

export function replaceGuestCartItem(currentVariantId: string, newVariantId: string): CartItemInput[] {
  return buildGuestCartReplacement(readGuestCartItems(), currentVariantId, newVariantId);
}

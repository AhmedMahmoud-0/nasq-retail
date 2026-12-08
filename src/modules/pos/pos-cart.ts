export interface PosCartLine {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  unitPrice: string;
  attributes: Array<{ name: string; value: string }>;
  availableQuantity: number;
  quantity: number;
  discountPercent: number;
}

export interface PosCartCandidate {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  unitPrice: string;
  attributes: Array<{ name: string; value: string }>;
  available: string;
  isAvailable: boolean;
}

export interface PosCartLineAmounts {
  subtotal: string;
  discount: string;
  total: string;
}

export interface PosCartTotals extends PosCartLineAmounts {
  lineCount: number;
  quantityCount: number;
}

function toMinorUnits(value: string): number {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error("سعر الصنف غير صالح.");
  }

  const [whole, fraction = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) throw new Error("قيمة الصنف أكبر من الحد المسموح.");
  return minor;
}

function fromMinorUnits(value: number): string {
  return (value / 100).toFixed(2);
}

function getAvailableUnitCount(value: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.floor(amount);
}

export function createPosCartLine(candidate: PosCartCandidate): PosCartLine {
  const availableQuantity = getAvailableUnitCount(candidate.available);
  if (!candidate.isAvailable || availableQuantity < 1) {
    throw new Error("لا توجد كمية متاحة من هذا المتغير.");
  }

  toMinorUnits(candidate.unitPrice);
  return {
    productId: candidate.productId,
    productName: candidate.productName,
    variantId: candidate.variantId,
    sku: candidate.sku,
    unitPrice: fromMinorUnits(toMinorUnits(candidate.unitPrice)),
    attributes: candidate.attributes,
    availableQuantity,
    quantity: 1,
    discountPercent: 0,
  };
}

export function addPosCartLine(
  lines: PosCartLine[],
  candidate: PosCartCandidate,
): PosCartLine[] {
  const availableQuantity = getAvailableUnitCount(candidate.available);
  if (!candidate.isAvailable || availableQuantity < 1) {
    throw new Error("لا توجد كمية متاحة من هذا المتغير.");
  }

  const existing = lines.find((line) => line.variantId === candidate.variantId);
  if (existing) {
    if (existing.quantity >= Math.min(existing.availableQuantity, availableQuantity)) {
      throw new Error("وصلت إلى الحد المتاح من هذا المتغير في المخزون.");
    }

    return lines.map((line) => line.variantId === candidate.variantId
      ? { ...line, availableQuantity: Math.min(line.availableQuantity, availableQuantity), quantity: line.quantity + 1 }
      : line);
  }

  return [...lines, createPosCartLine(candidate)];
}

export function updatePosCartQuantity(
  lines: PosCartLine[],
  variantId: string,
  quantity: number,
): PosCartLine[] {
  const line = lines.find((item) => item.variantId === variantId);
  if (!line) return lines;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > line.availableQuantity) {
    throw new Error(`الكمية يجب أن تكون من 1 إلى ${line.availableQuantity}.`);
  }

  return lines.map((item) => item.variantId === variantId ? { ...item, quantity } : item);
}

export function updatePosCartDiscount(
  lines: PosCartLine[],
  variantId: string,
  discountPercent: number,
): PosCartLine[] {
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new Error("نسبة الخصم يجب أن تكون بين 0% و100%.");
  }

  return lines.map((line) => line.variantId === variantId
    ? { ...line, discountPercent: Math.round(discountPercent * 100) / 100 }
    : line);
}

export function removePosCartLine(lines: PosCartLine[], variantId: string): PosCartLine[] {
  return lines.filter((line) => line.variantId !== variantId);
}

export function calculatePosCartLineAmounts(line: PosCartLine): PosCartLineAmounts {
  const subtotalMinor = toMinorUnits(line.unitPrice) * line.quantity;
  const discountMinor = Math.round(subtotalMinor * line.discountPercent / 100);
  return {
    subtotal: fromMinorUnits(subtotalMinor),
    discount: fromMinorUnits(discountMinor),
    total: fromMinorUnits(subtotalMinor - discountMinor),
  };
}

export function calculatePosCartTotals(lines: PosCartLine[]): PosCartTotals {
  let subtotalMinor = 0;
  let discountMinor = 0;
  let quantityCount = 0;

  for (const line of lines) {
    const amounts = calculatePosCartLineAmounts(line);
    subtotalMinor += toMinorUnits(amounts.subtotal);
    discountMinor += toMinorUnits(amounts.discount);
    quantityCount += line.quantity;
  }

  return {
    lineCount: lines.length,
    quantityCount,
    subtotal: fromMinorUnits(subtotalMinor),
    discount: fromMinorUnits(discountMinor),
    total: fromMinorUnits(subtotalMinor - discountMinor),
  };
}

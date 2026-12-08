export type InventoryStockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

/**
 * Quantities use three decimal places (DECIMAL(12,3)). Converting to integer
 * thousandths keeps comparisons exact and safely within Number.MAX_SAFE_INTEGER
 * for the supported nine integer digits.
 */
function toThousandths(value: string): number {
  const normalized = value.trim();
  const sign = normalized.startsWith("-") ? -1 : 1;
  const unsigned = normalized.replace(/^[+-]/, "");
  const [wholePart, fractionPart = ""] = unsigned.split(".");
  const whole = Number(wholePart || "0");
  const fraction = Number(fractionPart.padEnd(3, "0").slice(0, 3) || "0");
  return sign * (whole * 1_000 + fraction);
}

export function calculateAvailableQuantity(onHand: string, reserved: string): string {
  const available = toThousandths(onHand) - toThousandths(reserved);
  const sign = available < 0 ? "-" : "";
  const absolute = Math.abs(available);
  const whole = Math.floor(absolute / 1_000);
  const fraction = String(absolute % 1_000).padStart(3, "0");
  return `${sign}${whole}.${fraction}`;
}

export function getInventoryStockStatus(
  available: string,
  minimumQuantity: string,
): InventoryStockStatus {
  const availableValue = toThousandths(available);
  const minimumValue = toThousandths(minimumQuantity);

  if (availableValue <= 0) return "OUT_OF_STOCK";
  if (minimumValue > 0 && availableValue <= minimumValue) return "LOW_STOCK";
  return "IN_STOCK";
}

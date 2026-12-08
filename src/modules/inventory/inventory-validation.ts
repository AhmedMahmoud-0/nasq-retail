import { AppError } from "@/server/errors/app-error";

export interface UpdateMinimumQuantityInput {
  minimumQuantity: string;
}

function reject(message: string): never {
  throw new AppError(message, {
    code: "INVENTORY_VALIDATION_ERROR",
    statusCode: 400,
    exposeMessage: true,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Accepts non-negative quantities with up to 9 integer and 3 decimal digits. */
export function parseUpdateMinimumQuantityInput(value: unknown): UpdateMinimumQuantityInput {
  if (!isRecord(value)) return reject("بيانات الحد الأدنى للمخزون غير صحيحة.");
  if (Object.keys(value).some((key) => key !== "minimumQuantity")) {
    return reject("يحتوي الطلب على حقول غير مسموح بها.");
  }

  const raw = typeof value.minimumQuantity === "string" ? value.minimumQuantity.trim() : "";
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(raw)) {
    return reject("أدخل كمية غير سالبة، بحد أقصى 3 أرقام عشرية.");
  }

  const [whole, fraction = ""] = raw.split(".");
  const normalizedWhole = whole.replace(/^0+(?=\d)/, "");
  return { minimumQuantity: `${normalizedWhole}.${fraction.padEnd(3, "0")}` };
}

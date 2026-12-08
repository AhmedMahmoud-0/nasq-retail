export function formatStorefrontCurrency(amount: number | string, currencyCode: string): string {
  const value = typeof amount === "number" ? amount : Number(amount);
  const safeValue = Number.isFinite(value) ? value : 0;
  const normalizedCode = /^[A-Z]{3}$/.test(currencyCode.trim().toUpperCase())
    ? currencyCode.trim().toUpperCase()
    : "EGP";

  try {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: normalizedCode,
      maximumFractionDigits: 2,
    }).format(safeValue);
  } catch {
    return `${safeValue.toFixed(2)} ${normalizedCode}`;
  }
}

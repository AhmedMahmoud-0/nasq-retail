import { Prisma } from "@/generated/prisma/client";

type DecimalInput = string | number | Prisma.Decimal;

const ZERO = new Prisma.Decimal(0);

export function asDecimal(value: DecimalInput | null | undefined): Prisma.Decimal {
  if (value === null || value === undefined) return new Prisma.Decimal(0);
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

export function signedLedgerBalance(debit: DecimalInput, credit: DecimalInput): Prisma.Decimal {
  return asDecimal(debit).minus(asDecimal(credit));
}

export function splitBalance(netDebit: DecimalInput): { debit: Prisma.Decimal; credit: Prisma.Decimal } {
  const net = asDecimal(netDebit);
  return {
    debit: net.greaterThan(0) ? net : ZERO,
    credit: net.lessThan(0) ? net.abs() : ZERO,
  };
}

export function calculateProfitAndLoss(input: {
  revenueCredit: DecimalInput;
  revenueDebit: DecimalInput;
  expenseDebit: DecimalInput;
  expenseCredit: DecimalInput;
}) {
  const revenue = asDecimal(input.revenueCredit).minus(asDecimal(input.revenueDebit));
  const expenses = asDecimal(input.expenseDebit).minus(asDecimal(input.expenseCredit));
  return {
    revenue,
    expenses,
    netResult: revenue.minus(expenses),
  };
}

export function calculateSupplierBalance(input: {
  invoiceTotal: DecimalInput;
  paymentTotal: DecimalInput;
}): Prisma.Decimal {
  return asDecimal(input.invoiceTotal).minus(asDecimal(input.paymentTotal));
}

export function calculateCashClosingBalance(input: {
  openingBalance: DecimalInput;
  receipts: DecimalInput;
  payments: DecimalInput;
}): Prisma.Decimal {
  return asDecimal(input.openingBalance)
    .plus(asDecimal(input.receipts))
    .minus(asDecimal(input.payments));
}

export function calculateInventoryLineValue(input: {
  onHand: DecimalInput;
  movingAverageUnitCost: DecimalInput | null;
}): Prisma.Decimal | null {
  const quantity = asDecimal(input.onHand);
  if (quantity.isNegative()) throw new RangeError("Inventory quantity cannot be negative.");
  if (quantity.isZero()) return ZERO.toDecimalPlaces(2);
  if (input.movingAverageUnitCost === null) return null;
  const cost = asDecimal(input.movingAverageUnitCost);
  if (cost.isNegative()) throw new RangeError("Inventory unit cost cannot be negative.");
  return quantity.mul(cost).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function money(value: DecimalInput): string {
  return asDecimal(value).toFixed(2);
}

export function quantity(value: DecimalInput): string {
  return asDecimal(value).toFixed(3);
}

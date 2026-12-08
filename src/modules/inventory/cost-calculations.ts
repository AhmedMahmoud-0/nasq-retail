import { Prisma } from "../../generated/prisma/client";

const ZERO = new Prisma.Decimal(0);
const UNIT_COST_SCALE = 4;
const MONEY_SCALE = 2;

/**
 * Calculate the moving weighted-average cost after adding a priced receipt.
 * A non-zero legacy balance with an unknown cost remains unvalued: assigning
 * a cost only to the newly received units would misstate the whole balance.
 */
export function calculateMovingWeightedAverageCost(input: {
  existingQuantity: string | Prisma.Decimal;
  existingUnitCost: string | Prisma.Decimal | null;
  incomingQuantity: string | Prisma.Decimal;
  incomingUnitCost: string | Prisma.Decimal;
}): Prisma.Decimal | null {
  const existingQuantity = new Prisma.Decimal(input.existingQuantity);
  const incomingQuantity = new Prisma.Decimal(input.incomingQuantity);
  const incomingUnitCost = new Prisma.Decimal(input.incomingUnitCost);

  if (existingQuantity.isNegative() || incomingQuantity.lessThanOrEqualTo(0) || incomingUnitCost.isNegative()) {
    throw new RangeError("Invalid quantity or cost supplied to weighted-average calculation.");
  }
  if (existingQuantity.isZero()) {
    return incomingUnitCost.toDecimalPlaces(UNIT_COST_SCALE, Prisma.Decimal.ROUND_HALF_UP);
  }
  if (input.existingUnitCost === null) return null;

  const existingUnitCost = new Prisma.Decimal(input.existingUnitCost);
  if (existingUnitCost.isNegative()) throw new RangeError("Existing unit cost cannot be negative.");
  const totalQuantity = existingQuantity.plus(incomingQuantity);
  const totalValue = existingQuantity.mul(existingUnitCost).plus(incomingQuantity.mul(incomingUnitCost));
  return totalValue.div(totalQuantity).toDecimalPlaces(UNIT_COST_SCALE, Prisma.Decimal.ROUND_HALF_UP);
}

/** Allocate invoice-level discount and freight/other landed expenses pro-rata. */
export function calculateLandedUnitCost(input: {
  itemNetTotal: string | Prisma.Decimal;
  invoiceNetMerchandiseTotal: string | Prisma.Decimal;
  invoiceDiscount: string | Prisma.Decimal;
  invoiceExpenses: string | Prisma.Decimal;
  itemQuantity: string | Prisma.Decimal;
  invoiceTotalQuantity: string | Prisma.Decimal;
}): Prisma.Decimal {
  const itemNetTotal = new Prisma.Decimal(input.itemNetTotal);
  const invoiceNetMerchandiseTotal = new Prisma.Decimal(input.invoiceNetMerchandiseTotal);
  const invoiceDiscount = new Prisma.Decimal(input.invoiceDiscount);
  const invoiceExpenses = new Prisma.Decimal(input.invoiceExpenses);
  const itemQuantity = new Prisma.Decimal(input.itemQuantity);
  const invoiceTotalQuantity = new Prisma.Decimal(input.invoiceTotalQuantity);

  if (
    itemQuantity.lessThanOrEqualTo(0)
    || invoiceTotalQuantity.lessThanOrEqualTo(0)
    || itemNetTotal.isNegative()
    || invoiceNetMerchandiseTotal.isNegative()
    || invoiceDiscount.isNegative()
    || invoiceExpenses.isNegative()
  ) {
    throw new RangeError("Purchase quantities and monetary amounts must be non-negative, with positive quantities.");
  }

  const allocationRatio = invoiceNetMerchandiseTotal.greaterThan(0)
    ? itemNetTotal.div(invoiceNetMerchandiseTotal)
    : itemQuantity.div(invoiceTotalQuantity);
  const allocatedDiscount = invoiceDiscount.mul(allocationRatio);
  const allocatedExpenses = invoiceExpenses.mul(allocationRatio);
  const landedLineTotal = itemNetTotal.minus(allocatedDiscount).plus(allocatedExpenses);

  if (landedLineTotal.isNegative()) throw new RangeError("Allocated landed cost cannot be negative.");
  return landedLineTotal.div(itemQuantity).toDecimalPlaces(UNIT_COST_SCALE, Prisma.Decimal.ROUND_HALF_UP);
}

export function calculateInventoryValue(
  onHand: string | Prisma.Decimal,
  movingAverageUnitCost: string | Prisma.Decimal | null,
): Prisma.Decimal | null {
  const quantity = new Prisma.Decimal(onHand);
  if (quantity.isNegative()) throw new RangeError("Inventory quantity cannot be negative.");
  if (quantity.isZero()) return ZERO.toDecimalPlaces(MONEY_SCALE);
  if (movingAverageUnitCost === null) return null;
  return quantity.mul(new Prisma.Decimal(movingAverageUnitCost))
    .toDecimalPlaces(MONEY_SCALE, Prisma.Decimal.ROUND_HALF_UP);
}

export function calculateMovementTotalCost(
  quantity: string | Prisma.Decimal,
  unitCost: string | Prisma.Decimal | null,
): Prisma.Decimal | null {
  if (unitCost === null) return null;
  return new Prisma.Decimal(quantity).mul(new Prisma.Decimal(unitCost))
    .toDecimalPlaces(MONEY_SCALE, Prisma.Decimal.ROUND_HALF_UP);
}

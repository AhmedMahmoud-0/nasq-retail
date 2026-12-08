import { describe, expect, it } from "vitest";
import {
  calculateInventoryValue,
  calculateLandedUnitCost,
  calculateMovementTotalCost,
  calculateMovingWeightedAverageCost,
} from "../../src/modules/inventory/cost-calculations";

describe("moving weighted-average inventory costing", () => {
  it("uses the received unit cost when the warehouse balance is empty", () => {
    const average = calculateMovingWeightedAverageCost({
      existingQuantity: "0.000",
      existingUnitCost: null,
      incomingQuantity: "10.000",
      incomingUnitCost: "100.0000",
    });
    expect(average?.toFixed(4)).toBe("100.0000");
  });

  it("recalculates the weighted average when the same variant is received at a different cost", () => {
    const average = calculateMovingWeightedAverageCost({
      existingQuantity: "10.000",
      existingUnitCost: "100.0000",
      incomingQuantity: "10.000",
      incomingUnitCost: "120.0000",
    });
    expect(average?.toFixed(4)).toBe("110.0000");
  });

  it("keeps legacy positive stock unvalued when its historic cost is unknown", () => {
    const average = calculateMovingWeightedAverageCost({
      existingQuantity: "3.000",
      existingUnitCost: null,
      incomingQuantity: "5.000",
      incomingUnitCost: "120.0000",
    });
    expect(average).toBeNull();
    expect(calculateInventoryValue("8.000", average)).toBeNull();
  });

  it("allocates invoice discount and landed expenses across a line before deriving unit cost", () => {
    const landedUnitCost = calculateLandedUnitCost({
      itemNetTotal: "575.00",
      invoiceNetMerchandiseTotal: "575.00",
      invoiceDiscount: "50.00",
      invoiceExpenses: "20.00",
      itemQuantity: "5.000",
      invoiceTotalQuantity: "5.000",
    });
    expect(landedUnitCost.toFixed(4)).toBe("109.0000");
  });

  it("allocates invoice discounts and landed expenses proportionally across different lines", () => {
    const landedUnitCost = calculateLandedUnitCost({
      itemNetTotal: "500.00",
      invoiceNetMerchandiseTotal: "1000.00",
      invoiceDiscount: "100.00",
      invoiceExpenses: "50.00",
      itemQuantity: "10.000",
      invoiceTotalQuantity: "15.000",
    });
    expect(landedUnitCost.toFixed(4)).toBe("47.5000");
  });

  it("calculates inventory value and immutable movement cost snapshots using decimal arithmetic", () => {
    expect(calculateInventoryValue("10.000", "110.0000")?.toFixed(2)).toBe("1100.00");
    expect(calculateMovementTotalCost("2.000", "104.5000")?.toFixed(2)).toBe("209.00");
    expect(calculateMovementTotalCost("2.000", null)).toBeNull();
  });
});

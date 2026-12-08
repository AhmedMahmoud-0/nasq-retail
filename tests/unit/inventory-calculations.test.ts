import { describe, expect, it } from "vitest";
import {
  calculateAvailableQuantity,
  getInventoryStockStatus,
} from "../../src/modules/inventory/inventory-calculations";

describe("inventory quantity calculations", () => {
  it("calculates Available as On-hand minus Reserved without floating-point drift", () => {
    expect(calculateAvailableQuantity("10.125", "2.025")).toBe("8.100");
    expect(calculateAvailableQuantity("100000000.001", "0.002")).toBe("99999999.999");
  });

  it("classifies zero or negative availability as out of stock", () => {
    expect(getInventoryStockStatus("0.000", "5.000")).toBe("OUT_OF_STOCK");
    expect(getInventoryStockStatus("2.000", "0.000")).toBe("IN_STOCK");
  });

  it("classifies positive availability at or below a configured minimum as low stock", () => {
    expect(getInventoryStockStatus("5.000", "5.000")).toBe("LOW_STOCK");
    expect(getInventoryStockStatus("4.999", "5.000")).toBe("LOW_STOCK");
    expect(getInventoryStockStatus("5.001", "5.000")).toBe("IN_STOCK");
  });
});

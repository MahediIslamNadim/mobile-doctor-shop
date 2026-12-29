import { describe, expect, it } from "vitest";
import {
  adjustPartStock,
  computeInventorySummary,
  deductPartStock,
  filterInventoryParts,
  isLowStock,
  isOutOfStock,
} from "../inventory";
import { InventoryPart } from "../types";

const sampleParts: InventoryPart[] = [
  {
    id: "PT-101",
    part_name: "Redmi Note 11 Display (OG)",
    category: "display",
    model_compatibility: "Redmi Note 11 / 11S",
    qty_in_stock: 2,
    unit_buy_price: 1650,
    low_stock_threshold: 2,
    updated_at: "2026-12-29T00:00:00Z",
  },
  {
    id: "PT-102",
    part_name: "Charging IC PMI632",
    category: "ic",
    model_compatibility: "Redmi / Realme / Poco",
    qty_in_stock: 0,
    unit_buy_price: 220,
    low_stock_threshold: 3,
    updated_at: "2026-12-29T00:00:00Z",
  },
  {
    id: "PT-103",
    part_name: "Type-C Charging Sub-board",
    category: "charging",
    model_compatibility: "Samsung A12 / A13",
    qty_in_stock: 8,
    unit_buy_price: 180,
    low_stock_threshold: 2,
    updated_at: "2026-12-29T00:00:00Z",
  },
];

describe("inventory helpers", () => {
  it("detects low stock and out of stock accurately", () => {
    expect(isLowStock(sampleParts[0])).toBe(true);
    expect(isOutOfStock(sampleParts[0])).toBe(false);
    expect(isLowStock(sampleParts[1])).toBe(true);
    expect(isOutOfStock(sampleParts[1])).toBe(true);
    expect(isLowStock(sampleParts[2])).toBe(false);
  });

  it("computes inventory summary totals and sorts low stock parts", () => {
    const summary = computeInventorySummary(sampleParts);
    expect(summary.totalSkus).toBe(3);
    expect(summary.totalUnits).toBe(10);
    expect(summary.totalStockValue).toBe(2 * 1650 + 0 * 220 + 8 * 180);
    expect(summary.lowStockCount).toBe(2);
    expect(summary.outOfStockCount).toBe(1);
    expect(summary.lowStockParts[0].id).toBe("PT-102");
  });

  it("deducts and adjusts stock without going below zero", () => {
    const afterDeduct = deductPartStock(sampleParts, "PT-101", 5, "2026-12-29T01:00:00Z");
    expect(afterDeduct[0].qty_in_stock).toBe(0);
    expect(afterDeduct[0].updated_at).toBe("2026-12-29T01:00:00Z");

    const afterRestock = adjustPartStock(afterDeduct, "PT-101", 4, "2026-12-29T02:00:00Z");
    expect(afterRestock[0].qty_in_stock).toBe(4);
  });

  it("filters by search query, category, and low-stock toggle", () => {
    expect(filterInventoryParts(sampleParts, "pmi632")).toHaveLength(1);
    expect(filterInventoryParts(sampleParts, "", "charging")).toHaveLength(1);
    expect(filterInventoryParts(sampleParts, "", "ALL", true)).toHaveLength(2);
  });
});

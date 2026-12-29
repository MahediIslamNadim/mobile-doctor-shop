import { describe, expect, it } from "vitest";
import { computeInventoryValuation } from "../inventoryValuation";
import { InventoryPart } from "../types";

function makePart(overrides: Partial<InventoryPart>): InventoryPart {
  return {
    id: "PT-1",
    part_name: "Redmi Note 12 OLED Display",
    category: "display",
    model_compatibility: "Redmi Note 12 4G",
    qty_in_stock: 4,
    unit_buy_price: 1500,
    low_stock_threshold: 2,
    updated_at: "2026-12-29T10:00:00.000Z",
    ...overrides,
  };
}

describe("inventoryValuation helpers", () => {
  it("computes category capital breakdown, percentages, low-stock counts, and top capital parts", () => {
    const parts: InventoryPart[] = [
      makePart({
        id: "PT-1",
        category: "display",
        qty_in_stock: 4,
        unit_buy_price: 1500, // 6000
      }),
      makePart({
        id: "PT-2",
        part_name: "Samsung A52 Battery",
        category: "battery",
        qty_in_stock: 1,
        unit_buy_price: 800, // 800 (low stock)
        low_stock_threshold: 2,
      }),
      makePart({
        id: "PT-3",
        part_name: "PM6150 Power IC",
        category: "ic",
        qty_in_stock: 10,
        unit_buy_price: 320, // 3200
        low_stock_threshold: 3,
      }),
      makePart({
        id: "PT-4",
        part_name: "Type-C Sub Board",
        category: "charging",
        qty_in_stock: 0, // out of stock -> 0 value
        unit_buy_price: 250,
        low_stock_threshold: 2,
      }),
    ];

    const report = computeInventoryValuation(parts, 3);

    expect(report.totalStockValue).toBe(10000);
    expect(report.totalUnits).toBe(15);
    expect(report.totalSkus).toBe(4);
    expect(report.avgUnitCost).toBe(667);

    // Highest capital category is display (6000 = 60%)
    expect(report.topCategory?.category).toBe("display");
    expect(report.categories[0].totalValue).toBe(6000);
    expect(report.categories[0].sharePct).toBe(60);

    // Charging has 0 stock, 1 low/out
    const chargingCat = report.categories.find((c) => c.category === "charging");
    expect(chargingCat?.outOfStockCount).toBe(1);
    expect(chargingCat?.lowStockCount).toBe(1);

    // Top capital parts exclude 0-value items and sort descending
    expect(report.topCapitalParts.map((p) => p.part.id)).toEqual([
      "PT-1",
      "PT-3",
      "PT-2",
    ]);
    expect(report.topCapitalParts[0].sharePct).toBe(60);
    expect(report.topCapitalParts[2].isLow).toBe(true);
  });

  it("handles empty inventory cleanly", () => {
    const report = computeInventoryValuation([]);
    expect(report.totalStockValue).toBe(0);
    expect(report.avgUnitCost).toBe(0);
    expect(report.topCategory).toBeNull();
    expect(report.categories).toEqual([]);
    expect(report.topCapitalParts).toEqual([]);
  });
});

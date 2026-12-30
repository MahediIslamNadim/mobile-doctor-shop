import { describe, expect, it } from "vitest";
import { buildStockTakeCsv, computeStockTakeReport } from "../inventoryAudit";
import { InventoryPart } from "../types";

function makePart(overrides: Partial<InventoryPart>): InventoryPart {
  return {
    id: "PART-001",
    part_name: "Redmi Note 11 OLED Display",
    category: "display",
    model_compatibility: "Redmi Note 11 / 11S",
    qty_in_stock: 5,
    unit_buy_price: 2000,
    low_stock_threshold: 2,
    updated_at: "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

describe("inventoryAudit stock-take engine", () => {
  const parts: InventoryPart[] = [
    makePart({ id: "P-1", part_name: "Note 11 Display", qty_in_stock: 5, unit_buy_price: 2000 }),
    makePart({ id: "P-2", part_name: "Samsung A12 Battery", category: "battery", qty_in_stock: 4, unit_buy_price: 600 }),
    makePart({ id: "P-3", part_name: "PMI632 Charging IC", category: "ic", qty_in_stock: 10, unit_buy_price: 150 }),
    makePart({ id: "P-4", part_name: "Type-C Sub-Board", category: "charging", qty_in_stock: 6, unit_buy_price: 250 }),
  ];

  it("computes match, shortage, surplus, and uncounted variances accurately", () => {
    const report = computeStockTakeReport(parts, {
      "P-1": 3, // shortage of 2 (-4000)
      "P-2": 4, // exact match (0)
      "P-3": 12, // surplus of 2 (+300)
      // P-4 uncounted
    });

    expect(report.totalParts).toBe(4);
    expect(report.countedCount).toBe(3);
    expect(report.uncountedCount).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.shortageCount).toBe(1);
    expect(report.surplusCount).toBe(1);
    expect(report.changedCount).toBe(2);

    expect(report.totalShortageUnits).toBe(2);
    expect(report.totalShortageValue).toBe(4000);
    expect(report.totalSurplusUnits).toBe(2);
    expect(report.totalSurplusValue).toBe(300);
    expect(report.netVarianceValue).toBe(-3700);
  });

  it("clamps negative physical inputs to zero safely", () => {
    const report = computeStockTakeReport([parts[0]], { "P-1": -4 });
    expect(report.rows[0].physicalQty).toBe(0);
    expect(report.rows[0].delta).toBe(-5);
    expect(report.rows[0].varianceValue).toBe(-10000);
  });

  it("exports UTF-8 BOM CSV with header and variance columns", () => {
    const report = computeStockTakeReport(parts.slice(0, 2), {
      "P-1": 4,
      "P-2": 4,
    });
    const csv = buildStockTakeCsv(report);

    expect(csv.startsWith("\uFEFFPart ID,Part Name")).toBe(true);
    expect(csv).toContain("P-1,Note 11 Display");
    expect(csv).toContain("SHORTAGE");
    expect(csv).toContain("MATCH");
  });
});

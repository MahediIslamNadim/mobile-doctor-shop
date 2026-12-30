import { describe, expect, it } from "vitest";
import { computePartsVelocityReport } from "@/lib/partsVelocity";
import type { InventoryPart, RepairJob } from "@/lib/types";

function makePart(overrides: Partial<InventoryPart>): InventoryPart {
  return {
    id: overrides.id ?? "P-1",
    part_name: overrides.part_name ?? "Redmi Note 11 OLED",
    category: overrides.category ?? "display",
    model_compatibility: overrides.model_compatibility ?? "Note 11",
    qty_in_stock: overrides.qty_in_stock ?? 3,
    unit_buy_price: overrides.unit_buy_price ?? 1500,
    low_stock_threshold: overrides.low_stock_threshold ?? 2,
    notes: "",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: overrides.id ?? "MD-1",
    created_at: overrides.created_at ?? "2026-12-20T05:00:00.000Z",
    delivered_at: null,
    customer_name: "নাদিম",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Note 11",
    problem: "Display",
    imei: "",
    seal_code: "MD-1",
    device_color_mark: "",
    photo_url: "",
    status: overrides.status ?? "Delivered",
    service_charge: 3000,
    parts_cost: 1500,
    paid_amount: 3000,
    due_amount: 0,
    net_profit: 1500,
    warranty_days: 7,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    used_part_id: overrides.used_part_id ?? null,
    used_part_qty: overrides.used_part_qty ?? 1,
    ...overrides,
  };
}

describe("partsVelocity", () => {
  it("computes 30d/90d usage, days of stock left, urgent reorder count, and dead stock capital", () => {
    const parts: InventoryPart[] = [
      makePart({ id: "P-FAST", part_name: "Samsung A52 Display", qty_in_stock: 2, unit_buy_price: 2000 }),
      makePart({ id: "P-SLOW", part_name: "Charging IC PMI632", qty_in_stock: 10, unit_buy_price: 300 }),
      makePart({ id: "P-DEAD", part_name: "Nokia Old LCD", qty_in_stock: 5, unit_buy_price: 600 }),
    ];

    const jobs: RepairJob[] = [
      // P-FAST used 6 units in last 30 days -> monthly rate 6 -> 0.2/day -> 2 units = 10 days left (urgent!)
      makeJob({ id: "J1", used_part_id: "P-FAST", used_part_qty: 4, created_at: "2026-12-20T05:00:00.000Z" }),
      makeJob({ id: "J2", used_part_id: "P-FAST", used_part_qty: 2, created_at: "2026-12-25T05:00:00.000Z" }),
      // Returned job must not count
      makeJob({ id: "J3", status: "Returned", used_part_id: "P-DEAD", used_part_qty: 2, created_at: "2026-12-25T05:00:00.000Z" }),
      // P-SLOW used 3 units 50 days ago (inside 90d, outside 30d)
      makeJob({ id: "J4", used_part_id: "P-SLOW", used_part_qty: 3, created_at: "2026-11-10T05:00:00.000Z" }),
    ];

    const report = computePartsVelocityReport(parts, jobs, "2026-12-30", 6);
    expect(report.totalUsedUnits30d).toBe(6);
    expect(report.totalUsedUnits90d).toBe(9);
    expect(report.urgentReorderCount).toBe(1);

    expect(report.fastMovingParts).toHaveLength(2);
    expect(report.fastMovingParts[0].part.id).toBe("P-FAST");
    expect(report.fastMovingParts[0].used30d).toBe(6);
    expect(report.fastMovingParts[0].daysOfStockLeft).toBe(10);

    expect(report.fastMovingParts[1].part.id).toBe("P-SLOW");
    expect(report.fastMovingParts[1].used30d).toBe(0);
    expect(report.fastMovingParts[1].used90d).toBe(3);
    expect(report.fastMovingParts[1].daysOfStockLeft).toBe(300);

    expect(report.deadStockCount).toBe(1);
    expect(report.deadStockValue).toBe(3000);
    expect(report.deadStockParts[0].part.id).toBe("P-DEAD");
  });
});

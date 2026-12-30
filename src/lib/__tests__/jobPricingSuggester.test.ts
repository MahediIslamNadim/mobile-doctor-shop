import { describe, expect, it } from "vitest";
import {
  computeJobPricingSuggestions,
  inferPartCategoryFromProblem,
} from "../jobPricingSuggester";
import { InventoryPart, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-10T06:00:00.000Z",
    delivered_at: "2026-12-10T10:00:00.000Z",
    customer_name: "Karim",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2200,
    parts_cost: 1100,
    paid_amount: 2200,
    due_amount: 0,
    net_profit: 1100,
    warranty_days: 30,
    warranty_expires_at: "2027-01-09T10:00:00.000Z",
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

function makePart(overrides: Partial<InventoryPart> = {}): InventoryPart {
  return {
    id: "PT-001",
    part_name: "OLED Display Combo",
    category: "display",
    model_compatibility: "Redmi Note 11 / Note 11S",
    qty_in_stock: 4,
    unit_buy_price: 1150,
    low_stock_threshold: 2,
    notes: "",
    updated_at: "2026-12-20T06:00:00.000Z",
    ...overrides,
  };
}

describe("jobPricingSuggester", () => {
  it("infers part categories from English and Bengali problem keywords", () => {
    expect(inferPartCategoryFromProblem("ডিসপ্লে ভাঙা")).toBe("display");
    expect(inferPartCategoryFromProblem("Battery backup low")).toBe("battery");
    expect(inferPartCategoryFromProblem("PMI632 Charging IC short")).toBe("ic");
    expect(inferPartCategoryFromProblem("Type-C Charging Port")).toBe(
      "charging_port"
    );
  });

  it("computes historical median pricing and ranks in-stock compatible parts first", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-1", service_charge: 2000, parts_cost: 1000 }),
      makeJob({ id: "MD-2", service_charge: 2200, parts_cost: 1100 }),
      makeJob({ id: "MD-3", service_charge: 2600, parts_cost: 1200 }),
      makeJob({
        id: "MD-4",
        status: "Returned",
        service_charge: 9999,
        parts_cost: 0,
      }),
    ];

    const parts: InventoryPart[] = [
      makePart({
        id: "PT-OUT",
        part_name: "Redmi Note 11 OG Display",
        qty_in_stock: 0,
        unit_buy_price: 1500,
      }),
      makePart({
        id: "PT-IN",
        part_name: "OLED Display Combo",
        qty_in_stock: 4,
        unit_buy_price: 1150,
      }),
      makePart({
        id: "PT-BAT",
        part_name: "BN5D Battery",
        category: "battery",
        model_compatibility: "Redmi Note 11",
        qty_in_stock: 5,
        unit_buy_price: 600,
      }),
    ];

    const result = computeJobPricingSuggestions(
      "Redmi Note 11",
      "Display Change",
      jobs,
      parts
    );

    expect(result.benchmark).not.toBeNull();
    expect(result.benchmark!.matchCount).toBe(3);
    expect(result.benchmark!.exactModelMatch).toBe(true);
    expect(result.benchmark!.medianCharge).toBe(2200);
    expect(result.benchmark!.minCharge).toBe(2000);
    expect(result.benchmark!.maxCharge).toBe(2600);
    expect(result.benchmark!.avgPartsCost).toBe(1100);

    // In-stock display match should rank above battery and out-of-stock display
    expect(result.compatibleParts.length).toBeGreaterThanOrEqual(2);
    expect(result.compatibleParts[0].part.id).toBe("PT-IN");
    expect(result.compatibleParts[0].inStock).toBe(true);
  });

  it("returns empty suggestions for blank inputs", () => {
    const res = computeJobPricingSuggestions("", "", [makeJob()], [makePart()]);
    expect(res.benchmark).toBeNull();
    expect(res.compatibleParts).toHaveLength(0);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildRateCardCsv,
  buildRateCardShareText,
  computeServiceRateCard,
  roundToNearest50,
} from "../serviceRateCard";
import { RepairJob } from "../types";

const SHOP = {
  shop_name: "Mobile Doctor",
  shop_location: "কদমচাল বাজার",
  shop_phone: "01711000000",
  default_warranty_condition: "ভাঙা বা পানি লাগলে ওয়ারেন্টি বাতিল",
};

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-20T10:00:00.000Z",
    delivered_at: "2026-12-20T14:00:00.000Z",
    customer_name: "রহিম",
    customer_phone: "01711111111",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2000,
    parts_cost: 1200,
    paid_amount: 2000,
    due_amount: 0,
    net_profit: 800,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("roundToNearest50", () => {
  it("rounds prices cleanly to nearest 50 BDT", () => {
    expect(roundToNearest50(1230)).toBe(1250);
    expect(roundToNearest50(1220)).toBe(1200);
    expect(roundToNearest50(0)).toBe(0);
  });
});

describe("computeServiceRateCard", () => {
  it("groups historical non-returned jobs, computes median/min/max/B2B rates and top models", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-1", problem: "Display Change", device_model: "Redmi Note 12", service_charge: 1800, warranty_days: 30 }),
      makeJob({ id: "MD-2", problem: "display change", device_model: "Redmi Note 12", service_charge: 2200, warranty_days: 30 }),
      makeJob({ id: "MD-3", problem: "Display Change", device_model: "Samsung A14", service_charge: 2600, warranty_days: 15 }),
      makeJob({ id: "MD-4", problem: "CPU Reballing (IC Repair)", device_model: "Poco X3 Pro", service_charge: 3000, warranty_days: 15 }),
      // Returned job must be excluded
      makeJob({ id: "MD-5", status: "Returned", problem: "Display Change", service_charge: 5000 }),
    ];

    const report = computeServiceRateCard(jobs, {
      audience: "b2b",
      b2bDiscountPct: 20,
    });

    expect(report.totalSourceJobs).toBe(4);
    expect(report.rows.length).toBe(2);

    const displayRow = report.rows[0];
    expect(displayRow.serviceName).toBe("Display Change");
    expect(displayRow.sampleCount).toBe(3);
    expect(displayRow.minPrice).toBe(1800);
    expect(displayRow.medianPrice).toBe(2200);
    expect(displayRow.maxPrice).toBe(2600);
    expect(displayRow.b2bPrice).toBe(1750); // 2200 * 0.8 = 1760 -> nearest 50 = 1750
    expect(displayRow.typicalWarrantyDays).toBe(30);
    expect(displayRow.topModels).toEqual(["Redmi Note 12", "Samsung A14"]);

    const cpuRow = report.rows[1];
    expect(cpuRow.b2bPrice).toBe(2400);
  });

  it("formats share text for Retail and B2B and exports UTF-8 BOM CSV", () => {
    const jobs = [
      makeJob({ id: "MD-10", problem: 'Display, "OLED"', service_charge: 3500 }),
    ];

    const b2bReport = computeServiceRateCard(jobs, {
      audience: "b2b",
      b2bDiscountPct: 20,
    });
    const text = buildRateCardShareText(b2bReport, SHOP);
    expect(text).toContain("B2B পার্টনার হোলসেল রেট কার্ড (20% ছাড়)");
    expect(text).toContain("৳2,800");
    expect(text).toContain("Mobile Doctor");

    const csv = buildRateCardCsv(b2bReport);
    expect(csv.startsWith("\uFEFFService,Jobs,Min Retail (BDT)")).toBe(true);
    expect(csv).toContain('"Display, ""OLED"""');
    expect(csv).toContain("2800");
  });
});

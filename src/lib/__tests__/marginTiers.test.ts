import { describe, expect, it } from "vitest";
import { RepairJob } from "../types";
import {
  buildMarginTiersCsv,
  classifyTicketTier,
  computeMarginTiersReport,
} from "../marginTiers";

function makeJob(
  id: string,
  service_charge: number,
  parts_cost: number,
  status: RepairJob["status"] = "Delivered"
): RepairJob {
  return {
    id,
    seal_code: id,
    customer_name: "Test Customer",
    customer_phone: "01700000000",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display / IC",
    imei: "",
    device_color_mark: "",
    photo_url: "",
    status,
    service_charge,
    parts_cost,
    paid_amount: service_charge,
    due_amount: 0,
    net_profit: service_charge - parts_cost,
    warranty_days: 7,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    created_at: "2026-12-28T10:00:00.000Z",
    delivered_at: status === "Delivered" ? "2026-12-28T12:00:00.000Z" : null,
  };
}

describe("marginTiers analytics engine", () => {
  it("classifies service charges into 4 accurate BDT ticket tiers", () => {
    expect(classifyTicketTier(300)).toBe("micro");
    expect(classifyTicketTier(500)).toBe("micro");
    expect(classifyTicketTier(1200)).toBe("mid");
    expect(classifyTicketTier(2500)).toBe("high");
    expect(classifyTicketTier(4500)).toBe("premium");
  });

  it("computes tier revenue, profit share, top tier, and excludes Returned jobs", () => {
    const jobs = [
      makeJob("MD-1", 400, 50), // micro: profit 350 (88%)
      makeJob("MD-2", 1200, 300), // mid: profit 900 (75%)
      makeJob("MD-3", 2500, 2000), // high: profit 500 (20% -> low margin alert)
      makeJob("MD-4", 4200, 1200), // premium: profit 3000 (71%)
      makeJob("MD-5", 3500, 0, "Returned"), // excluded
    ];

    const report = computeMarginTiersReport(jobs, 25);
    expect(report.evaluatedJobCount).toBe(4);
    expect(report.totalRevenue).toBe(8300);
    expect(report.totalPartsCost).toBe(3550);
    expect(report.totalProfit).toBe(4750);
    expect(report.topProfitTier?.key).toBe("premium");
    expect(report.lowMarginJobs).toHaveLength(1);
    expect(report.lowMarginJobs[0].job.id).toBe("MD-3");
    expect(report.lowMarginJobs[0].marginPct).toBe(20);
  });

  it("handles empty job lists gracefully", () => {
    const report = computeMarginTiersReport([]);
    expect(report.evaluatedJobCount).toBe(0);
    expect(report.overallMarginPct).toBe(0);
    expect(report.topProfitTier).toBeNull();
    expect(report.tiers).toHaveLength(4);
  });

  it("exports UTF-8 BOM CSV with tier totals", () => {
    const report = computeMarginTiersReport([makeJob("MD-1", 1500, 500)]);
    const csv = buildMarginTiersCsv(report);
    expect(csv.startsWith("\uFEFFTier,Bill Range,Jobs,")).toBe(true);
    expect(csv).toContain("1500,500,1000,100,1500,67");
  });
});

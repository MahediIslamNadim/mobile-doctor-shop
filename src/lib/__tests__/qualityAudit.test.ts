import { describe, expect, it } from "vitest";
import { computeRepairQualityAudit } from "../qualityAudit";
import { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-2026-001",
    customer_name: "রহিম মিয়া",
    customer_phone: "01711000001",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2500,
    parts_cost: 1400,
    paid_amount: 2500,
    due_amount: 0,
    net_profit: 1100,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    created_at: "2026-12-01T10:00:00.000Z",
    delivered_at: "2026-12-01T15:00:00.000Z",
    ...overrides,
  };
}

describe("qualityAudit engine", () => {
  it("computes first-time fix rate, return rate, sunk parts loss, and category hotspots", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-1", problem: "OLED Display Change", status: "Delivered", parts_cost: 1500 }),
      makeJob({ id: "MD-2", problem: "Display Touch Problem", status: "Returned", parts_cost: 1200 }),
      makeJob({ id: "MD-3", problem: "Charging IC PMI632", status: "Delivered", parts_cost: 300 }),
      makeJob({ id: "MD-4", problem: "Battery Replacement", status: "Delivered", parts_cost: 600 }),
      makeJob({ id: "MD-5", problem: "FRP Unlock", status: "Working", parts_cost: 0 }),
    ];

    const report = computeRepairQualityAudit(jobs, "2026-12");

    expect(report.closedCount).toBe(4);
    expect(report.deliveredCount).toBe(3);
    expect(report.returnedCount).toBe(1);
    expect(report.firstTimeFixRatePct).toBe(75);
    expect(report.returnRatePct).toBe(25);
    expect(report.returnedPartsCost).toBe(1200);
    expect(report.grade).toBe("NEEDS_ATTENTION");

    expect(report.problemReturnRates[0].category).toBe("Display / Touch");
    expect(report.problemReturnRates[0].returnedCount).toBe(1);
    expect(report.problemReturnRates[0].returnRatePct).toBe(50);
  });

  it("detects repeat device comebacks within warranty window or 30 days", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-10",
        customer_phone: "01711223344",
        device_model: "Samsung A14",
        warranty_days: 30,
        created_at: "2026-12-01T10:00:00.000Z",
        delivered_at: "2026-12-02T10:00:00.000Z",
      }),
      makeJob({
        id: "MD-20",
        customer_phone: "+8801711223344",
        device_model: "samsung  a14 ",
        problem: "Display Flickering",
        created_at: "2026-12-12T10:00:00.000Z",
        delivered_at: "2026-12-12T14:00:00.000Z",
      }),
      // Different model for same phone should NOT trigger comeback
      makeJob({
        id: "MD-21",
        customer_phone: "01711223344",
        device_model: "iPhone 11",
        created_at: "2026-12-13T10:00:00.000Z",
      }),
    ];

    const report = computeRepairQualityAudit(jobs, "2026-12");

    expect(report.comebackCount).toBe(1);
    expect(report.warrantyComebackCount).toBe(1);
    expect(report.comebackCases[0].previousJobId).toBe("MD-10");
    expect(report.comebackCases[0].currentJobId).toBe("MD-20");
    expect(report.comebackCases[0].daysBetween).toBe(10);
    expect(report.comebackCases[0].withinWarranty).toBe(true);
  });

  it("returns NO_DATA gracefully for empty jobs", () => {
    const report = computeRepairQualityAudit([], "ALL");
    expect(report.closedCount).toBe(0);
    expect(report.grade).toBe("NO_DATA");
    expect(report.problemReturnRates).toHaveLength(0);
    expect(report.comebackCases).toHaveLength(0);
  });
});

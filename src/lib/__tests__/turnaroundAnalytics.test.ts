import { describe, expect, it } from "vitest";
import {
  classifyRepairCategory,
  computeTurnaroundAnalytics,
  formatTurnaroundDuration,
} from "@/lib/turnaroundAnalytics";
import type { RepairJob } from "@/lib/types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: overrides.id ?? "JOB-1",
    customer_name: overrides.customer_name ?? "রহিম",
    customer_phone: overrides.customer_phone ?? "01711000000",
    customer_type: overrides.customer_type ?? "Retail",
    device_model: overrides.device_model ?? "Samsung A52",
    problem: overrides.problem ?? "Display change",
    imei: overrides.imei ?? "",
    device_color_mark: overrides.device_color_mark ?? "",
    photo_url: overrides.photo_url ?? "",
    status: overrides.status ?? "Delivered",
    service_charge: overrides.service_charge ?? 2500,
    paid_amount: overrides.paid_amount ?? 500,
    due_amount: overrides.due_amount ?? 2000,
    parts_cost: overrides.parts_cost ?? 1200,
    net_profit: overrides.net_profit ?? 1300,
    warranty_days: overrides.warranty_days ?? 7,
    warranty_expires_at: overrides.warranty_expires_at ?? null,
    warranty_condition: overrides.warranty_condition ?? "",
    notes: overrides.notes ?? "",
    seal_code: overrides.seal_code ?? "MD-S1",
    created_at: overrides.created_at ?? "2026-12-20T04:00:00.000Z",
    delivered_at: overrides.delivered_at ?? "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

describe("turnaroundAnalytics", () => {
  it("classifies Bengali and English repair problems accurately", () => {
    expect(classifyRepairCategory("OLED Display Change")).toBe("Display / Touch");
    expect(classifyRepairCategory("মাদারবোর্ড ডেড শর্ট")).toBe("IC / Motherboard");
    expect(classifyRepairCategory("ব্যাটারি ব্যাকআপ কম")).toBe("Battery");
    expect(classifyRepairCategory("Type-C Charging Port")).toBe("Charging / Port");
    expect(classifyRepairCategory("FRP Unlock & Flash")).toBe("Software / FRP");
    expect(classifyRepairCategory("Speaker cleaning")).toBe("অন্যান্য (Other)");
  });

  it("computes average, median, same-day rate, category breakdown, and active workload", () => {
    const jobs: RepairJob[] = [
      // 6h (Display, same-day)
      makeJob({
        id: "1",
        problem: "LCD Display",
        created_at: "2026-12-28T04:00:00.000Z",
        delivered_at: "2026-12-28T10:00:00.000Z",
      }),
      // 18h (Display, same-day)
      makeJob({
        id: "2",
        problem: "Touch Glass",
        created_at: "2026-12-27T06:00:00.000Z",
        delivered_at: "2026-12-28T00:00:00.000Z",
      }),
      // 48h (IC Repair, within 48h)
      makeJob({
        id: "3",
        problem: "PMIC IC Short",
        created_at: "2026-12-25T04:00:00.000Z",
        delivered_at: "2026-12-27T04:00:00.000Z",
      }),
      // 96h (IC Repair, >72h)
      makeJob({
        id: "4",
        problem: "CPU Reball",
        created_at: "2026-12-24T04:00:00.000Z",
        delivered_at: "2026-12-28T04:00:00.000Z",
      }),
      // Active jobs
      makeJob({ id: "5", status: "Pending", delivered_at: null }),
      makeJob({ id: "6", status: "Working", delivered_at: null }),
      makeJob({ id: "7", status: "Ready", delivered_at: null }),
    ];

    const report = computeTurnaroundAnalytics(jobs, "ALL", "2026-12-29");
    expect(report.deliveredCount).toBe(4);
    expect(report.avgHours).toBe(42);
    expect(report.medianHours).toBe(33);
    expect(report.fastestHours).toBe(6);
    expect(report.slowestHours).toBe(96);
    expect(report.sameDayCount).toBe(2);
    expect(report.sameDayRatePct).toBe(50);
    expect(report.within48hCount).toBe(3);
    expect(report.within48hRatePct).toBe(75);
    expect(report.over72hCount).toBe(1);
    expect(report.activePendingCount).toBe(1);
    expect(report.activeWorkingCount).toBe(1);
    expect(report.activeReadyCount).toBe(1);

    expect(report.byCategory).toHaveLength(2);
    expect(report.byCategory[0].category).toBe("Display / Touch");
    expect(report.byCategory[0].avgHours).toBe(12);
    expect(report.byCategory[0].sameDayRatePct).toBe(100);
    expect(report.byCategory[1].category).toBe("IC / Motherboard");
    expect(report.byCategory[1].avgHours).toBe(72);
  });

  it("filters delivered jobs by LAST_7_DAYS and YYYY-MM periods", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "old",
        created_at: "2026-11-10T04:00:00.000Z",
        delivered_at: "2026-11-10T08:00:00.000Z",
      }),
      makeJob({
        id: "recent",
        created_at: "2026-12-27T04:00:00.000Z",
        delivered_at: "2026-12-27T10:00:00.000Z",
      }),
    ];

    const last7 = computeTurnaroundAnalytics(jobs, "LAST_7_DAYS", "2026-12-29");
    expect(last7.deliveredCount).toBe(1);
    expect(last7.avgHours).toBe(6);

    const nov = computeTurnaroundAnalytics(jobs, "2026-11", "2026-12-29");
    expect(nov.deliveredCount).toBe(1);
    expect(nov.avgHours).toBe(4);
  });

  it("formats turnaround durations cleanly in Bengali", () => {
    expect(formatTurnaroundDuration(null)).toBe("—");
    expect(formatTurnaroundDuration(0.5)).toBe("30 মি.");
    expect(formatTurnaroundDuration(5.25)).toBe("5.3 ঘণ্টা");
    expect(formatTurnaroundDuration(36)).toBe("1.5 দিন");
  });
});

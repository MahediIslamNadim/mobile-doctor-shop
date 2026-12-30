import { describe, expect, it } from "vitest";
import {
  computeWeekdayAnalytics,
  getWeekdayFromDateKey,
} from "@/lib/weekdayAnalytics";
import type { CashTransaction, RepairJob } from "@/lib/types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: overrides.id ?? "MD-1",
    created_at: overrides.created_at ?? "2026-12-26T05:00:00.000Z", // Saturday
    delivered_at: overrides.delivered_at ?? null,
    customer_name: "আরিফ",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Vivo Y20",
    problem: "Display",
    imei: "",
    seal_code: "MD-1",
    device_color_mark: "",
    photo_url: "",
    status: overrides.status ?? "Delivered",
    service_charge: overrides.service_charge ?? 2000,
    parts_cost: overrides.parts_cost ?? 800,
    paid_amount: 2000,
    due_amount: 0,
    net_profit: (overrides.service_charge ?? 2000) - (overrides.parts_cost ?? 800),
    warranty_days: 7,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

function makeTx(overrides: Partial<CashTransaction>): CashTransaction {
  return {
    id: overrides.id ?? "TX-1",
    date: overrides.date ?? "2026-12-26",
    type: overrides.type ?? "income",
    category: overrides.category ?? "repair",
    amount: overrides.amount ?? 2000,
    description: "Income",
    ...overrides,
  };
}

describe("weekdayAnalytics", () => {
  it("resolves exact UTC weekday index from YYYY-MM-DD", () => {
    expect(getWeekdayFromDateKey("2026-12-26")).toBe(6); // Saturday
    expect(getWeekdayFromDateKey("2026-12-27")).toBe(0); // Sunday
    expect(getWeekdayFromDateKey("2026-12-25")).toBe(5); // Friday
    expect(getWeekdayFromDateKey("invalid")).toBeNull();
  });

  it("aggregates Sat-Fri job volume, cash income, profit, and peak/quiet days", () => {
    const jobs: RepairJob[] = [
      // 2 jobs on Saturday 2026-12-26
      makeJob({ id: "1", created_at: "2026-12-26T04:00:00.000Z", service_charge: 3000, parts_cost: 1000 }),
      makeJob({ id: "2", created_at: "2026-12-26T08:00:00.000Z", service_charge: 1000, parts_cost: 200 }),
      // 1 job on Sunday 2026-12-27
      makeJob({ id: "3", created_at: "2026-12-27T06:00:00.000Z", service_charge: 4000, parts_cost: 1500 }),
      // Returned job must be excluded
      makeJob({ id: "4", status: "Returned", created_at: "2026-12-27T09:00:00.000Z", service_charge: 5000, parts_cost: 0 }),
    ];

    const txs: CashTransaction[] = [
      makeTx({ id: "t1", date: "2026-12-26", type: "income", amount: 4000 }),
      makeTx({ id: "t2", date: "2026-12-27", type: "income", amount: 6000 }),
      makeTx({ id: "t3", date: "2026-12-27", type: "expense", amount: 2000, category: "parts" }),
    ];

    const report = computeWeekdayAnalytics(jobs, txs, "ALL", "2026-12-29");
    expect(report.days).toHaveLength(7);
    expect(report.days[0].dayIndex).toBe(6); // Saturday first
    expect(report.days[6].dayIndex).toBe(5); // Friday last

    expect(report.totalJobs).toBe(3);
    expect(report.totalIncome).toBe(10000);
    expect(report.peakByJobs?.dayIndex).toBe(6);
    expect(report.peakByJobs?.jobCount).toBe(2);
    expect(report.peakByJobs?.avgJobValue).toBe(2000);
    expect(report.peakByJobs?.repairProfit).toBe(2800);

    expect(report.peakByIncome?.dayIndex).toBe(0);
    expect(report.peakByIncome?.cashIncome).toBe(6000);
    expect(report.quietestDay?.jobCount).toBe(0);
  });

  it("filters by LAST_7_DAYS and YYYY-MM periods", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "old", created_at: "2026-11-14T06:00:00.000Z" }),
      makeJob({ id: "recent", created_at: "2026-12-28T06:00:00.000Z" }), // Monday
    ];
    const txs: CashTransaction[] = [
      makeTx({ id: "t-old", date: "2026-11-14", amount: 1500 }),
      makeTx({ id: "t-recent", date: "2026-12-28", amount: 3500 }),
    ];

    const last7 = computeWeekdayAnalytics(jobs, txs, "LAST_7_DAYS", "2026-12-29");
    expect(last7.totalJobs).toBe(1);
    expect(last7.totalIncome).toBe(3500);
    expect(last7.peakByJobs?.dayIndex).toBe(1); // Monday

    const nov = computeWeekdayAnalytics(jobs, txs, "2026-11", "2026-12-29");
    expect(nov.totalJobs).toBe(1);
    expect(nov.totalIncome).toBe(1500);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildMonthlyCalendarCsv,
  computeMonthlyCalendarReport,
  shiftMonthKey,
  toBdWeekdayIndex,
} from "../monthlyCalendar";
import { CashTransaction, RepairJob } from "../types";

const sampleJobs: RepairJob[] = [
  {
    id: "MD-101",
    created_at: "2026-12-05T09:00:00.000Z",
    delivered_at: "2026-12-05T15:00:00.000Z",
    customer_name: "কামাল",
    customer_phone: "01711000011",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-101",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2500,
    parts_cost: 1500,
    paid_amount: 2500,
    due_amount: 0,
    net_profit: 1000,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
  },
];

const sampleTransactions: CashTransaction[] = [
  {
    id: "TX-1",
    date: "2026-12-05",
    type: "income",
    category: "repair",
    amount: 2500,
    description: "MD-101 বিল",
  },
  {
    id: "TX-2",
    date: "2026-12-10",
    type: "expense",
    category: "parts",
    amount: 1800,
    description: "পার্টস ক্রয়",
  },
];

describe("monthlyCalendar engine", () => {
  it("shifts month keys across year boundaries accurately", () => {
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(toBdWeekdayIndex(6)).toBe(0); // Saturday -> column 0
    expect(toBdWeekdayIndex(5)).toBe(6); // Friday -> column 6
  });

  it("aggregates daily cashflow, jobs, best/worst days, and CSV export", () => {
    const report = computeMonthlyCalendarReport(
      sampleJobs,
      sampleTransactions,
      "2026-12"
    );

    expect(report.daysInMonth).toBe(31);
    expect(report.activeDaysCount).toBe(2);
    expect(report.totalIncome).toBe(2500);
    expect(report.totalExpense).toBe(1800);
    expect(report.netCash).toBe(700);
    expect(report.totalRepairProfit).toBe(1000);
    expect(report.bestDay?.dateKey).toBe("2026-12-05");
    expect(report.worstDay?.dateKey).toBe("2026-12-10");

    const day5 = report.days[4];
    expect(day5.jobsCreatedCount).toBe(1);
    expect(day5.jobsDeliveredCount).toBe(1);
    expect(day5.netCash).toBe(2500);

    const csv = buildMonthlyCalendarCsv(report);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("2026-12-05");
    expect(csv).toContain("2500");
  });
});

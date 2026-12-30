import { describe, expect, it } from "vitest";
import {
  buildMomComparisonCsv,
  computeDeltaPct,
  computeMomComparison,
  getPreviousMonthKey,
  resolveDefaultComparisonMonths,
} from "../momAnalytics";
import { CashTransaction, RepairJob } from "../types";

const makeJob = (overrides: Partial<RepairJob>): RepairJob => ({
  id: "MD-1001",
  created_at: "2026-12-10T10:00:00.000Z",
  delivered_at: "2026-12-10T14:00:00.000Z",
  customer_name: "Test",
  customer_phone: "01711111111",
  customer_type: "Retail",
  device_model: "Redmi Note 11",
  problem: "Display change",
  imei: "",
  seal_code: "MD-1001",
  device_color_mark: "",
  photo_url: "",
  status: "Delivered",
  service_charge: 2500,
  parts_cost: 1500,
  paid_amount: 2500,
  due_amount: 0,
  net_profit: 1000,
  warranty_days: 7,
  warranty_expires_at: null,
  warranty_condition: "",
  notes: "",
  ...overrides,
});

const makeTx = (overrides: Partial<CashTransaction>): CashTransaction => ({
  id: "TX-1",
  date: "2026-12-10",
  type: "income",
  category: "repair",
  amount: 2500,
  description: "Repair payment",
  ...overrides,
});

describe("momAnalytics engine", () => {
  it("computes previous calendar month including year rollover", () => {
    expect(getPreviousMonthKey("2026-12")).toBe("2026-11");
    expect(getPreviousMonthKey("2026-01")).toBe("2025-12");
    expect(getPreviousMonthKey("ALL")).toBe("");
  });

  it("handles zero baseline safely in computeDeltaPct", () => {
    expect(computeDeltaPct(500, 0)).toBeNull();
    expect(computeDeltaPct(1250, 1000)).toBe(25);
    expect(computeDeltaPct(800, 1000)).toBe(-20);
  });

  it("resolves default comparison months from selected period", () => {
    const resolved = resolveDefaultComparisonMonths(
      ["2026-12", "2026-11", "2026-10"],
      "ALL"
    );
    expect(resolved).toEqual({
      currentMonth: "2026-12",
      previousMonth: "2026-11",
    });
  });

  it("compares two months accurately with expense polarity and service shifts", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1",
        created_at: "2026-11-12T10:00:00.000Z",
        problem: "Display broken",
        service_charge: 2000,
        parts_cost: 1200,
        net_profit: 800,
      }),
      makeJob({
        id: "MD-2",
        created_at: "2026-12-05T10:00:00.000Z",
        problem: "Display broken",
        service_charge: 2500,
        parts_cost: 1300,
        net_profit: 1200,
      }),
      makeJob({
        id: "MD-3",
        created_at: "2026-12-15T10:00:00.000Z",
        problem: "Charging IC reballing",
        service_charge: 3000,
        parts_cost: 500,
        net_profit: 2500,
      }),
    ];

    const txs: CashTransaction[] = [
      makeTx({ id: "T1", date: "2026-11-12", type: "income", amount: 2000 }),
      makeTx({ id: "T2", date: "2026-11-14", type: "expense", category: "rent", amount: 4000 }),
      makeTx({ id: "T3", date: "2026-12-05", type: "income", amount: 5500 }),
      makeTx({ id: "T4", date: "2026-12-10", type: "expense", category: "rent", amount: 3000 }),
    ];

    const report = computeMomComparison(jobs, txs, [], "2026-12", "2026-11");

    const income = report.metrics.find((m) => m.key === "income")!;
    expect(income.currentValue).toBe(5500);
    expect(income.previousValue).toBe(2000);
    expect(income.delta).toBe(3500);
    expect(income.trend).toBe("positive");

    // Lower expense in Dec (3000 vs 4000) should be classified as positive
    const expense = report.metrics.find((m) => m.key === "expense")!;
    expect(expense.delta).toBe(-1000);
    expect(expense.trend).toBe("positive");

    const profit = report.metrics.find((m) => m.key === "repairProfit")!;
    expect(profit.currentValue).toBe(3700);
    expect(profit.previousValue).toBe(800);
    expect(profit.delta).toBe(2900);

    expect(report.topGrowthCategory?.category).toBe("ic_repair");
    expect(report.insightBn).toContain("2026-12");

    const csv = buildMomComparisonCsv(report);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("2026-11,2026-12");
    expect(csv).toContain("KPI");
  });
});

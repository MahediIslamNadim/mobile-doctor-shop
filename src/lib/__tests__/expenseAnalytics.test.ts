import { describe, expect, it } from "vitest";
import {
  computeExpenseAnalytics,
  getPreviousMonthKey,
} from "../expenseAnalytics";
import { CashTransaction, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-10T06:00:00.000Z",
    delivered_at: "2026-12-10T10:00:00.000Z",
    customer_name: "Rahim",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2000,
    parts_cost: 1000,
    paid_amount: 2000,
    due_amount: 0,
    net_profit: 1000,
    warranty_days: 30,
    warranty_expires_at: "2027-01-09T10:00:00.000Z",
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

function makeTx(overrides: Partial<CashTransaction> = {}): CashTransaction {
  return {
    id: "TX-1",
    date: "2026-12-05",
    type: "expense",
    category: "rent",
    amount: 5000,
    description: "দোকান ভাড়া",
    ...overrides,
  };
}

describe("expenseAnalytics", () => {
  it("computes previous month keys including January rollover", () => {
    expect(getPreviousMonthKey("2026-12")).toBe("2026-11");
    expect(getPreviousMonthKey("2026-01")).toBe("2025-12");
    expect(getPreviousMonthKey("ALL")).toBeNull();
    expect(getPreviousMonthKey("LAST_7_DAYS")).toBeNull();
  });

  it("computes operating overhead, break-even coverage, and MoM deltas", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-1", service_charge: 3000, parts_cost: 1000 }), // profit 2000
      makeJob({ id: "MD-2", service_charge: 2500, parts_cost: 500 }), // profit 2000
      makeJob({
        id: "MD-3",
        status: "Returned",
        service_charge: 4000,
        parts_cost: 0,
      }), // excluded
    ];

    const transactions: CashTransaction[] = [
      makeTx({ id: "TX-1", date: "2026-12-01", category: "rent", amount: 5000 }),
      makeTx({ id: "TX-2", date: "2026-12-04", category: "tools", amount: 1000 }),
      makeTx({ id: "TX-3", date: "2026-12-06", category: "parts", amount: 3000 }),
      makeTx({
        id: "TX-4",
        date: "2026-12-08",
        type: "income",
        category: "repair",
        amount: 10000,
      }),
      // Previous month (Nov 2026)
      makeTx({ id: "TX-5", date: "2026-11-01", category: "rent", amount: 4000 }),
      makeTx({ id: "TX-6", date: "2026-11-10", category: "parts", amount: 2000 }),
    ];

    const report = computeExpenseAnalytics(
      jobs,
      transactions,
      "2026-12",
      2,
      "2026-12-30"
    );

    expect(report.prevPeriod).toBe("2026-11");
    expect(report.totalExpense).toBe(9000);
    expect(report.prevTotalExpense).toBe(6000);
    expect(report.expenseChangePct).toBe(50);
    expect(report.expenseToIncomePct).toBe(90);

    // Operating overhead excludes parts (5000 + 1000 = 6000)
    expect(report.operatingOverhead).toBe(6000);
    expect(report.grossRepairProfit).toBe(4000);
    expect(report.activeJobCount).toBe(2);
    expect(report.avgProfitPerJob).toBe(2000);
    expect(report.isBreakEvenReached).toBe(false);
    expect(report.remainingToBreakEven).toBe(2000);
    expect(report.breakEvenCoveragePct).toBe(67);
    expect(report.estimatedJobsToBreakEven).toBe(1);

    // Categories sorted descending by amount
    expect(report.categories[0].category).toBe("rent");
    expect(report.categories[0].amount).toBe(5000);
    expect(report.categories[0].prevAmount).toBe(4000);
    expect(report.categories[0].deltaPct).toBe(25);

    // Top 2 single expenses
    expect(report.topExpenses).toHaveLength(2);
    expect(report.topExpenses[0].id).toBe("TX-1");
    expect(report.topExpenses[1].id).toBe("TX-3");
  });

  it("supports LAST_7_DAYS window filtering", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-NEW", created_at: "2026-12-28T06:00:00.000Z" }),
      makeJob({ id: "MD-OLD", created_at: "2026-12-10T06:00:00.000Z" }),
    ];
    const transactions: CashTransaction[] = [
      makeTx({ id: "TX-NEW", date: "2026-12-29", category: "tools", amount: 800 }),
      makeTx({ id: "TX-OLD", date: "2026-12-10", category: "rent", amount: 5000 }),
    ];

    const report = computeExpenseAnalytics(
      jobs,
      transactions,
      "LAST_7_DAYS",
      5,
      "2026-12-30"
    );

    expect(report.prevPeriod).toBeNull();
    expect(report.totalExpense).toBe(800);
    expect(report.activeJobCount).toBe(1);
    expect(report.grossRepairProfit).toBe(1000);
    expect(report.isBreakEvenReached).toBe(true);
  });

  it("handles empty inputs and break-even reached state cleanly", () => {
    const empty = computeExpenseAnalytics([], [], "ALL");
    expect(empty.totalExpense).toBe(0);
    expect(empty.prevTotalExpense).toBeNull();
    expect(empty.breakEvenCoveragePct).toBe(0);
    expect(empty.isBreakEvenReached).toBe(true);
    expect(empty.estimatedJobsToBreakEven).toBe(0);

    const reached = computeExpenseAnalytics(
      [makeJob({ service_charge: 5000, parts_cost: 1000 })],
      [makeTx({ category: "rent", amount: 3000 })],
      "2026-12"
    );
    expect(reached.isBreakEvenReached).toBe(true);
    expect(reached.remainingToBreakEven).toBe(0);
    expect(reached.breakEvenCoveragePct).toBe(133);
    expect(reached.estimatedJobsToBreakEven).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { computeMonthlyGoalProgress, getDaysInMonth } from "@/lib/monthlyGoal";
import type { CashTransaction, RepairJob } from "@/lib/types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: overrides.id ?? "MD-101",
    created_at: overrides.created_at ?? "2026-12-05T04:00:00.000Z",
    delivered_at: overrides.delivered_at ?? "2026-12-05T10:00:00.000Z",
    customer_name: "করিম",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display",
    imei: "",
    seal_code: "MD-101",
    device_color_mark: "",
    photo_url: "",
    status: overrides.status ?? "Delivered",
    service_charge: overrides.service_charge ?? 3000,
    parts_cost: overrides.parts_cost ?? 1200,
    paid_amount: 3000,
    due_amount: 0,
    net_profit: (overrides.service_charge ?? 3000) - (overrides.parts_cost ?? 1200),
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
    date: overrides.date ?? "2026-12-05",
    type: overrides.type ?? "income",
    category: overrides.category ?? "repair",
    amount: overrides.amount ?? 5000,
    description: overrides.description ?? "Repair income",
    ...overrides,
  };
}

describe("monthlyGoal", () => {
  it("calculates days in month accurately including leap years", () => {
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2026, 4)).toBe(30);
    expect(getDaysInMonth(2026, 12)).toBe(31);
  });

  it("computes AHEAD pace, daily averages, and month-end projections", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "1", service_charge: 10000, parts_cost: 4000, delivered_at: "2026-12-03T08:00:00.000Z" }),
      makeJob({ id: "2", service_charge: 12000, parts_cost: 4000, delivered_at: "2026-12-10T08:00:00.000Z" }),
      // Returned job must be excluded
      makeJob({ id: "3", status: "Returned", service_charge: 5000, parts_cost: 0, delivered_at: "2026-12-10T08:00:00.000Z" }),
      // Previous month job must be excluded
      makeJob({ id: "4", service_charge: 8000, parts_cost: 2000, delivered_at: "2026-11-28T08:00:00.000Z" }),
    ];
    const txs: CashTransaction[] = [
      makeTx({ id: "t1", date: "2026-12-04", type: "income", amount: 20000 }),
      makeTx({ id: "t2", date: "2026-12-12", type: "income", amount: 20000 }),
      makeTx({ id: "t3", date: "2026-12-12", type: "expense", amount: 8000, category: "parts" }),
      makeTx({ id: "t4", date: "2026-11-29", type: "income", amount: 50000 }),
    ];

    const res = computeMonthlyGoalProgress(
      jobs,
      txs,
      { incomeTarget: 60000, profitTarget: 30000 },
      "2026-12-15"
    );

    expect(res.monthKey).toBe("2026-12");
    expect(res.daysInMonth).toBe(31);
    expect(res.daysElapsed).toBe(15);
    expect(res.daysRemaining).toBe(16);
    expect(res.expectedPacePct).toBe(48);
    expect(res.monthCashIncome).toBe(40000);
    expect(res.monthCashExpense).toBe(8000);
    expect(res.monthNetCashflow).toBe(32000);
    expect(res.monthRepairProfit).toBe(14000);
    expect(res.monthJobCount).toBe(2);
    expect(res.incomeProgressPct).toBe(67);
    expect(res.incomeRemaining).toBe(20000);
    expect(res.requiredDailyIncomeRemaining).toBe(1250);
    expect(res.paceStatus).toBe("AHEAD");
  });

  it("flags BEHIND pace and handles zero targets safely", () => {
    const behind = computeMonthlyGoalProgress(
      [],
      [makeTx({ date: "2026-12-02", type: "income", amount: 5000 })],
      { incomeTarget: 60000, profitTarget: 30000 },
      "2026-12-20"
    );
    expect(behind.paceStatus).toBe("BEHIND");
    expect(behind.incomeProgressPct).toBe(8);
    expect(behind.daysRemaining).toBe(11);
    expect(behind.requiredDailyIncomeRemaining).toBe(5000);

    const zeroTarget = computeMonthlyGoalProgress(
      [],
      [],
      { incomeTarget: 0, profitTarget: 0 },
      "2026-12-10"
    );
    expect(zeroTarget.incomeProgressPct).toBe(0);
    expect(zeroTarget.profitProgressPct).toBe(0);
    expect(zeroTarget.paceStatus).toBe("ON_TRACK");
  });
});

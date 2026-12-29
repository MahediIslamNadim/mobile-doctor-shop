import { describe, expect, it } from "vitest";
import {
  classifyServiceCategory,
  computeBalanceSheet,
  computePeriodTrends,
  computeServiceProfitBreakdown,
  getAvailableAnalyticsMonths,
  getWeekStartDateKey,
} from "../analytics";
import { CashTransaction, InventoryPart, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  const service_charge = overrides.service_charge ?? 1000;
  const parts_cost = overrides.parts_cost ?? 300;
  const paid_amount = overrides.paid_amount ?? service_charge;
  return {
    id: overrides.id ?? "MD-1001",
    created_at: overrides.created_at ?? "2026-12-20T06:00:00.000Z",
    delivered_at: overrides.delivered_at ?? "2026-12-20T10:00:00.000Z",
    customer_name: overrides.customer_name ?? "Test Customer",
    customer_phone: overrides.customer_phone ?? "01711000000",
    customer_type: overrides.customer_type ?? "Retail",
    device_model: overrides.device_model ?? "Redmi Note 12",
    problem: overrides.problem ?? "Display Change",
    imei: "",
    seal_code: overrides.id ?? "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: overrides.status ?? "Delivered",
    service_charge,
    parts_cost,
    paid_amount,
    due_amount: overrides.due_amount ?? Math.max(0, service_charge - paid_amount),
    net_profit: overrides.net_profit ?? service_charge - parts_cost,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
  };
}

describe("classifyServiceCategory", () => {
  it("classifies Display, IC Repair, FRP, Battery, Accessories and Other accurately", () => {
    expect(classifyServiceCategory("Display Change")).toBe("display");
    expect(classifyServiceCategory("Touch Glass Change")).toBe("display");
    expect(classifyServiceCategory("Charging IC Repair")).toBe("ic_repair");
    expect(classifyServiceCategory("CPU Reballing (IC Repair)")).toBe("ic_repair");
    expect(classifyServiceCategory("Power IC / Dead Boot")).toBe("ic_repair");
    expect(classifyServiceCategory("FRP Unlock")).toBe("frp_software");
    expect(classifyServiceCategory("Software Flashing")).toBe("frp_software");
    expect(classifyServiceCategory("Battery Change")).toBe("battery_charging");
    expect(classifyServiceCategory("Type-C Charging Port")).toBe("battery_charging");
    expect(classifyServiceCategory("Original Charger & Cover")).toBe("accessories");
    expect(classifyServiceCategory("Custom Cleaning")).toBe("other");
  });
});

describe("computeServiceProfitBreakdown", () => {
  const jobs: RepairJob[] = [
    makeJob({
      id: "MD-2001",
      created_at: "2026-12-22T06:00:00.000Z",
      problem: "CPU Reballing (IC Repair)",
      service_charge: 3500,
      parts_cost: 200,
    }),
    makeJob({
      id: "MD-2002",
      created_at: "2026-12-23T06:00:00.000Z",
      problem: "Display Change",
      service_charge: 2800,
      parts_cost: 1600,
    }),
    makeJob({
      id: "MD-2003",
      created_at: "2026-12-24T06:00:00.000Z",
      problem: "FRP Unlock",
      service_charge: 800,
      parts_cost: 0,
    }),
    makeJob({
      id: "MD-2004",
      created_at: "2026-12-25T06:00:00.000Z",
      problem: "Display Change",
      service_charge: 2000,
      parts_cost: 1000,
      status: "Returned",
    }),
  ];

  const transactions: CashTransaction[] = [
    {
      id: "TX-1",
      date: "2026-12-24",
      type: "income",
      category: "accessories",
      amount: 1500,
      description: "Chargers & tempered glass",
    },
  ];

  it("ranks service categories by net profit and excludes returned jobs", () => {
    const rows = computeServiceProfitBreakdown(jobs, transactions, "2026-12", "2026-12-29");
    expect(rows[0].category).toBe("ic_repair");
    expect(rows[0].netProfit).toBe(3300);

    const acc = rows.find((r) => r.category === "accessories")!;
    expect(acc.count).toBe(1);
    expect(acc.netProfit).toBe(1500);

    const disp = rows.find((r) => r.category === "display")!;
    // MD-2004 is Returned so only MD-2002 counts
    expect(disp.count).toBe(1);
    expect(disp.netProfit).toBe(1200);
  });
});

describe("computePeriodTrends & computeBalanceSheet", () => {
  const jobs: RepairJob[] = [
    makeJob({
      id: "MD-3001",
      created_at: "2026-11-15T06:00:00.000Z",
      customer_type: "Retail",
      problem: "Display Change",
      service_charge: 2500,
      parts_cost: 1500,
      paid_amount: 2000,
      due_amount: 500,
    }),
    makeJob({
      id: "MD-3002",
      created_at: "2026-12-28T06:00:00.000Z",
      customer_type: "B2B",
      problem: "Power IC / Dead Boot",
      service_charge: 3000,
      parts_cost: 400,
      paid_amount: 1000,
      due_amount: 2000,
    }),
  ];

  const transactions: CashTransaction[] = [
    {
      id: "TX-10",
      date: "2026-11-15",
      type: "income",
      category: "repair",
      amount: 2000,
      linked_job_id: "MD-3001",
      description: "Job MD-3001",
    },
    {
      id: "TX-11",
      date: "2026-12-28",
      type: "income",
      category: "repair",
      amount: 1000,
      linked_job_id: "MD-3002",
      description: "Job MD-3002",
    },
    {
      id: "TX-12",
      date: "2026-12-28",
      type: "expense",
      category: "rent",
      amount: 500,
      description: "Electricity bill",
    },
  ];

  const parts: InventoryPart[] = [
    {
      id: "PT-101",
      part_name: "Redmi Note 12 Display",
      category: "display",
      model_compatibility: "Redmi Note 12",
      qty_in_stock: 4,
      unit_buy_price: 1500,
      low_stock_threshold: 2,
      updated_at: "2026-12-28T06:00:00.000Z",
    },
  ];

  it("computes monthly and weekly trends cleanly", () => {
    const months = getAvailableAnalyticsMonths(jobs, transactions);
    expect(months).toEqual(["2026-12", "2026-11"]);

    const monthly = computePeriodTrends(jobs, transactions, "monthly");
    expect(monthly).toHaveLength(2);
    expect(monthly[0].periodKey).toBe("2026-12");
    expect(monthly[0].netCashflow).toBe(500);

    expect(getWeekStartDateKey("2026-12-28")).toBe("2026-12-28"); // Monday
    const weekly = computePeriodTrends(jobs, transactions, "weekly");
    expect(weekly[0].periodKey).toBe("2026-12-28");
  });

  it("computes monthly balance sheet with all-time equity snapshot", () => {
    const report = computeBalanceSheet(
      jobs,
      transactions,
      parts,
      "2026-12",
      "2026-12-29"
    );
    expect(report.totalIncome).toBe(1000);
    expect(report.totalExpense).toBe(500);
    expect(report.netCashflow).toBe(500);
    expect(report.grossRepairProfit).toBe(2600);
    expect(report.topProfitService?.category).toBe("ic_repair");
    // All-time snapshot
    expect(report.allTimeCashInHand).toBe(2500); // 3000 income - 500 expense
    expect(report.retailReceivables).toBe(500);
    expect(report.b2bReceivables).toBe(2000);
    expect(report.inventoryStockValue).toBe(6000); // 4 * 1500
    expect(report.totalEstimatedEquity).toBe(11000); // 2500 + 2500 + 6000
  });
});

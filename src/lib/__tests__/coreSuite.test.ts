import { describe, expect, it } from "vitest";
import {
  computeBudgetBuckets,
  computeDashboardKPIs,
  computeJobFinancials,
  computeMicroscopeFund,
  isBudgetRulesValid,
} from "../calculations";
import {
  adjustPartStock,
  computeInventorySummary,
  deductPartStock,
  isLowStock,
} from "../inventory";
import { createDefaultSettings } from "../seed";
import { CashTransaction, InventoryPart, RepairJob } from "../types";
import { computeWarrantyExpiresAt, evaluateWarranty } from "../warranty";

function sampleJob(overrides: Partial<RepairJob> = {}): RepairJob {
  const fin = computeJobFinancials(
    overrides.service_charge ?? 2500,
    overrides.parts_cost ?? 1200,
    overrides.paid_amount ?? 1500
  );
  return {
    id: overrides.id ?? "MD-5001",
    created_at: overrides.created_at ?? "2026-12-10T06:00:00.000Z",
    delivered_at: overrides.delivered_at ?? null,
    customer_name: overrides.customer_name ?? "Customer A",
    customer_phone: overrides.customer_phone ?? "01711000111",
    customer_type: overrides.customer_type ?? "Retail",
    device_model: overrides.device_model ?? "Poco X5",
    problem: overrides.problem ?? "Display Change",
    imei: "",
    seal_code: overrides.id ?? "MD-5001",
    device_color_mark: "",
    photo_url: "",
    status: overrides.status ?? "Working",
    service_charge: overrides.service_charge ?? 2500,
    parts_cost: overrides.parts_cost ?? 1200,
    paid_amount: overrides.paid_amount ?? 1500,
    due_amount: overrides.due_amount ?? fin.due_amount,
    net_profit: overrides.net_profit ?? fin.net_profit,
    warranty_days: overrides.warranty_days ?? 30,
    warranty_expires_at: overrides.warranty_expires_at ?? null,
    warranty_condition: "",
    notes: "",
  };
}

describe("Core Calculations Suite", () => {
  it("computes job financials, KPIs, budget buckets, and microscope fund accurately", () => {
    const fin = computeJobFinancials(3000, 1100, 2000);
    expect(fin.due_amount).toBe(1000);
    expect(fin.net_profit).toBe(1900);

    const settings = createDefaultSettings();
    expect(isBudgetRulesValid(settings.rules).valid).toBe(true);

    const jobs: RepairJob[] = [
      sampleJob({ id: "MD-1", status: "Delivered", service_charge: 3000, parts_cost: 1000, paid_amount: 3000 }),
      sampleJob({ id: "MD-2", status: "Working", service_charge: 2000, parts_cost: 800, paid_amount: 500 }),
    ];
    const txs: CashTransaction[] = [
      { id: "TX-1", date: "2026-12-10", type: "income", category: "repair", amount: 3500, description: "Repair" },
      { id: "TX-2", date: "2026-12-11", type: "expense", category: "parts", amount: 1200, description: "Parts" },
      { id: "TX-3", date: "2026-12-12", type: "expense", category: "tools", amount: 500, description: "Flux" },
    ];

    const kpis = computeDashboardKPIs(jobs, txs);
    expect(kpis.totalIncome).toBe(3500);
    expect(kpis.totalExpense).toBe(1700);
    expect(kpis.cashInHand).toBe(1800);
    expect(kpis.totalCustomerDue).toBe(1500);
    expect(kpis.activeJobsCount).toBe(1);
    expect(kpis.deliveredJobsCount).toBe(1);

    const buckets = computeBudgetBuckets(txs, settings.rules);
    const partsBucket = buckets.find((b) => b.category === "parts")!;
    expect(partsBucket.allocated).toBeCloseTo(3500 * (settings.rules.parts / 100), 2);
    expect(partsBucket.spent).toBe(1200);

    const fund = computeMicroscopeFund(txs, settings);
    expect(fund.toolsSpent).toBe(500);
    expect(fund.goal).toBe(settings.microscope_goal);
  });
});

describe("Core Warranty Engine Suite", () => {
  it("computes warranty expiry strictly from delivered_at and evaluates active vs expired", () => {
    expect(computeWarrantyExpiresAt(null, 30)).toBeNull();
    expect(computeWarrantyExpiresAt("2026-12-01T06:00:00.000Z", 0)).toBeNull();

    const expires = computeWarrantyExpiresAt("2026-12-01T06:00:00.000Z", 30);
    expect(expires).toBeTruthy();

    const activeJob = sampleJob({
      status: "Delivered",
      delivered_at: "2026-12-01T06:00:00.000Z",
      warranty_days: 30,
      warranty_expires_at: expires,
    });

    const evalActive = evaluateWarranty(activeJob, new Date("2026-12-15T06:00:00.000Z"));
    expect(evalActive.state).toBe("active");

    const evalExpired = evaluateWarranty(activeJob, new Date("2027-01-10T06:00:00.000Z"));
    expect(evalExpired.state).toBe("expired");
  });
});

describe("Core Inventory Suite", () => {
  it("deducts and adjusts stock safely and flags low-stock thresholds", () => {
    const parts: InventoryPart[] = [
      {
        id: "PT-1",
        part_name: "Samsung A54 OLED",
        category: "display",
        model_compatibility: "Samsung A54",
        qty_in_stock: 2,
        unit_buy_price: 2500,
        low_stock_threshold: 2,
        updated_at: "2026-12-20T06:00:00.000Z",
      },
      {
        id: "PT-2",
        part_name: "Charging IC PMI632",
        category: "ic",
        model_compatibility: "Redmi / Poco",
        qty_in_stock: 10,
        unit_buy_price: 180,
        low_stock_threshold: 3,
        updated_at: "2026-12-20T06:00:00.000Z",
      },
    ];

    expect(isLowStock(parts[0])).toBe(true);
    expect(isLowStock(parts[1])).toBe(false);

    const afterDeduct = deductPartStock(parts, "PT-1", 1);
    expect(afterDeduct.find((p) => p.id === "PT-1")?.qty_in_stock).toBe(1);

    const afterAdjust = adjustPartStock(afterDeduct, "PT-1", 5);
    expect(afterAdjust.find((p) => p.id === "PT-1")?.qty_in_stock).toBe(6);
    expect(isLowStock(afterAdjust.find((p) => p.id === "PT-1")!)).toBe(false);

    const summary = computeInventorySummary(parts);
    expect(summary.totalParts).toBe(2);
    expect(summary.lowStockCount).toBe(1);
    expect(summary.totalStockValue).toBe(2 * 2500 + 10 * 180);
  });
});

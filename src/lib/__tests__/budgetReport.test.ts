import { describe, expect, it } from "vitest";
import {
  buildBudgetLedgerCsv,
  computeBudgetPeriodSummary,
  escapeBudgetCsvCell,
  filterTransactionsByBudgetPeriod,
  getBudgetPeriodBounds,
} from "../budgetReport";
import { computeMicroscopeFund } from "../calculations";
import { computeMicroscopeAndRunwayForecast } from "../microscopeForecast";
import { CashTransaction, DEFAULT_BUDGET_RULES, ShopSettings } from "../types";

const sampleSettings: ShopSettings = {
  rules: { ...DEFAULT_BUDGET_RULES },
  microscope_goal: 20000,
  microscope_starting_fund: 5000,
  next_job_number: 1001,
  next_tx_number: 2001,
  shop_name: "Mobile Doctor",
  shop_location: "Kodomchal Bazar, Austagram, Kishoreganj",
  shop_phone: "01700000000",
  default_warranty_condition: "পানি বা ভাঙা বাদে ওয়ারেন্টি প্রযোজ্য",
};

const sampleTransactions: CashTransaction[] = [
  {
    id: "tx-1",
    date: "2026-11-15",
    type: "income",
    category: "repair",
    amount: 10000,
    description: "Nov repair",
  },
  {
    id: "tx-2",
    date: "2026-11-20",
    type: "expense",
    category: "parts",
    amount: 4000, // 40% of 10000 (> 35% parts rule -> overspent in last_month)
    description: "Nov parts",
  },
  {
    id: "tx-3",
    date: "2026-12-10",
    type: "income",
    category: "repair",
    amount: 20000,
    description: "Dec repair",
  },
  {
    id: "tx-4",
    date: "2026-12-12",
    type: "expense",
    category: "parts",
    amount: 5000, // 5000 / 7000 = 71.4% (safe)
    description: "Dec parts",
  },
  {
    id: "tx-5",
    date: "2026-12-15",
    type: "expense",
    category: "rent",
    amount: 3600, // 3600 / 4000 = 90% (warning >= 85%)
    description: "Dec rent",
  },
  {
    id: "tx-6",
    date: "2026-12-18",
    type: "expense",
    category: "emergency",
    amount: 1500, // 1500 / 1000 = 150% (overspent)
    description: "Dec emergency",
  },
];

describe("budgetReport", () => {
  it("computes accurate date bounds including January year rollover for last_month", () => {
    expect(getBudgetPeriodBounds("all", "2026-12-20")).toEqual({
      startDate: null,
      endDate: null,
    });
    expect(getBudgetPeriodBounds("this_month", "2026-12-20")).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-20",
    });
    expect(getBudgetPeriodBounds("last_month", "2026-01-14")).toEqual({
      startDate: "2025-12-01",
      endDate: "2025-12-31",
    });
    expect(getBudgetPeriodBounds("last_30_days", "2026-12-31")).toEqual({
      startDate: "2026-12-02",
      endDate: "2026-12-31",
    });
  });

  it("filters transactions strictly by selected budget period", () => {
    const thisMonth = filterTransactionsByBudgetPeriod(
      sampleTransactions,
      "this_month",
      "2026-12-20"
    );
    expect(thisMonth.map((t) => t.id)).toEqual(["tx-3", "tx-4", "tx-5", "tx-6"]);

    const lastMonth = filterTransactionsByBudgetPeriod(
      sampleTransactions,
      "last_month",
      "2026-12-20"
    );
    expect(lastMonth.map((t) => t.id)).toEqual(["tx-1", "tx-2"]);
  });

  it("computes period-scoped compliance counts and overspent totals", () => {
    const summary = computeBudgetPeriodSummary(
      sampleTransactions,
      DEFAULT_BUDGET_RULES,
      "this_month",
      "2026-12-20"
    );

    expect(summary.totalIncome).toBe(20000);
    expect(summary.totalAllocated).toBe(20000);
    expect(summary.totalSpent).toBe(10100);
    expect(summary.netRemaining).toBe(9900);
    expect(summary.overspentCount).toBe(1);
    expect(summary.warningCount).toBe(1);
    expect(summary.safeCount).toBe(3);
    expect(summary.overspentCategories.map((b) => b.category)).toEqual(["emergency"]);
    expect(summary.totalOverspentAmount).toBe(500);
  });

  it("neutralizes spreadsheet formula prefixes in CSV cells", () => {
    expect(escapeBudgetCsvCell("=SUM(A1:A5)")).toBe(`"'=SUM(A1:A5)"`);
    expect(escapeBudgetCsvCell("+123")).toBe(`"'+123"`);
    expect(escapeBudgetCsvCell("-500")).toBe(`"'-500"`);
    expect(escapeBudgetCsvCell("@cmd")).toBe(`"'@cmd"`);
    expect(escapeBudgetCsvCell('Normal "quoted"')).toBe(`"Normal ""quoted"""`);
  });

  it("builds UTF-8 BOM CSV containing category ledger and microscope forecast", () => {
    const summary = computeBudgetPeriodSummary(
      sampleTransactions,
      sampleSettings.rules,
      "this_month",
      "2026-12-20"
    );
    const fund = computeMicroscopeFund(sampleTransactions, sampleSettings);
    const forecast = computeMicroscopeAndRunwayForecast(
      sampleTransactions,
      sampleSettings,
      "2026-12-20"
    );

    const csv = buildBudgetLedgerCsv(summary, fund, forecast);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("খাত (Category)");
    expect(csv).toContain("মোট (Total)");
    expect(csv).toContain("Microscope Fund Metric");
    expect(csv).toContain("সম্ভাব্য লক্ষ্য অর্জনের তারিখ (ETA)");
  });
});

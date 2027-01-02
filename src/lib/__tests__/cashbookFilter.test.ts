import { describe, expect, it } from "vitest";
import {
  buildCashbookCsv,
  computeCashbookSummary,
  filterCashbookTransactions,
  resolveCashbookDateRange,
} from "../cashbookFilter";
import { CashTransaction } from "../types";

const SAMPLE_TXS: CashTransaction[] = [
  {
    id: "TX-1",
    date: "2026-11-25",
    type: "income",
    category: "repair",
    amount: 2000,
    linked_job_id: "MD-1001",
    description: "Display repair payment",
  },
  {
    id: "TX-2",
    date: "2026-12-26",
    type: "expense",
    category: "parts",
    amount: 1200,
    linked_job_id: "MD-1002",
    description: "OLED panel purchase",
  },
  {
    id: "TX-3",
    date: "2026-12-31",
    type: "income",
    category: "accessories",
    amount: 500,
    linked_job_id: null,
    description: "=SUM(A1:A2) Type-C cable",
  },
];

describe("cashbookFilter", () => {
  it("resolves TODAY, LAST_7_DAYS, THIS_MONTH, LAST_MONTH, and CUSTOM ranges", () => {
    expect(resolveCashbookDateRange("TODAY", "", "", "2026-12-31")).toEqual({
      from: "2026-12-31",
      to: "2026-12-31",
    });
    expect(
      resolveCashbookDateRange("LAST_7_DAYS", "", "", "2026-12-31")
    ).toEqual({
      from: "2026-12-25",
      to: "2026-12-31",
    });
    expect(resolveCashbookDateRange("THIS_MONTH", "", "", "2026-12-31")).toEqual(
      {
        from: "2026-12-01",
        to: "2026-12-31",
      }
    );
    expect(resolveCashbookDateRange("LAST_MONTH", "", "", "2026-12-31")).toEqual(
      {
        from: "2026-11-01",
        to: "2026-11-30",
      }
    );
    expect(
      resolveCashbookDateRange("LAST_MONTH", "", "", "2027-01-15")
    ).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    // Swaps reversed custom bounds automatically
    expect(
      resolveCashbookDateRange("CUSTOM", "2026-12-31", "2026-12-01", "2026-12-31")
    ).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });

  it("filters by date preset, type, category, and search query", () => {
    const todayOnly = filterCashbookTransactions(SAMPLE_TXS, {
      periodPreset: "TODAY",
      today: "2026-12-31",
    });
    expect(todayOnly.map((t) => t.id)).toEqual(["TX-3"]);

    const last7 = filterCashbookTransactions(SAMPLE_TXS, {
      periodPreset: "LAST_7_DAYS",
      today: "2026-12-31",
    });
    expect(last7.map((t) => t.id)).toEqual(["TX-2", "TX-3"]);

    const lastMonth = filterCashbookTransactions(SAMPLE_TXS, {
      periodPreset: "LAST_MONTH",
      today: "2026-12-31",
    });
    expect(lastMonth.map((t) => t.id)).toEqual(["TX-1"]);

    const partsOnly = filterCashbookTransactions(SAMPLE_TXS, {
      typeFilter: "expense",
      catFilter: "parts",
      query: "oled",
      today: "2026-12-31",
    });
    expect(partsOnly.map((t) => t.id)).toEqual(["TX-2"]);
  });

  it("supports Bengali numeral search for ID, linked job, and amount, and 4-mode sorting", () => {
    expect(
      filterCashbookTransactions(SAMPLE_TXS, { query: "১০০২" }).map((t) => t.id)
    ).toEqual(["TX-2"]);
    expect(
      filterCashbookTransactions(SAMPLE_TXS, { query: "১২০০" }).map((t) => t.id)
    ).toEqual(["TX-2"]);
    expect(
      filterCashbookTransactions(SAMPLE_TXS, { query: "৫০০" }).map((t) => t.id)
    ).toEqual(["TX-3"]);

    expect(
      filterCashbookTransactions(SAMPLE_TXS, { sortBy: "newest" }).map((t) => t.id)
    ).toEqual(["TX-3", "TX-2", "TX-1"]);
    expect(
      filterCashbookTransactions(SAMPLE_TXS, { sortBy: "oldest" }).map((t) => t.id)
    ).toEqual(["TX-1", "TX-2", "TX-3"]);
    expect(
      filterCashbookTransactions(SAMPLE_TXS, { sortBy: "amount_desc" }).map(
        (t) => t.id
      )
    ).toEqual(["TX-1", "TX-2", "TX-3"]);
    expect(
      filterCashbookTransactions(SAMPLE_TXS, { sortBy: "amount_asc" }).map(
        (t) => t.id
      )
    ).toEqual(["TX-3", "TX-2", "TX-1"]);
  });

  it("computes income, expense, net balance, and entry counts", () => {
    const summary = computeCashbookSummary(SAMPLE_TXS);
    expect(summary).toEqual({
      income: 2500,
      expense: 1200,
      net: 1300,
      incomeCount: 2,
      expenseCount: 1,
      totalCount: 3,
    });
  });

  it("exports UTF-8 BOM CSV with formula-injection protection", () => {
    const csv = buildCashbookCsv(SAMPLE_TXS);
    expect(
      csv.startsWith("\uFEFFID,Date,Type,Category,Amount (BDT),Linked Job,Description")
    ).toBe(true);
    expect(csv).toContain("'=SUM(A1:A2) Type-C cable");
  });
});

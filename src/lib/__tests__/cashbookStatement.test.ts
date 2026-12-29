import { describe, expect, it } from "vitest";
import {
  buildCashbookStatement,
  exportCashbookStatementCsv,
} from "../cashbookStatement";
import { CashTransaction } from "../types";

const SAMPLE_TXS: CashTransaction[] = [
  {
    id: "tx-1",
    date: "2026-11-28",
    type: "income",
    category: "repair",
    amount: 5000,
    linked_job_id: "MD-101",
    description: "ডিসপ্লে রিপেয়ার বিল",
  },
  {
    id: "tx-2",
    date: "2026-11-30",
    type: "expense",
    category: "parts",
    amount: 2000,
    description: "হোলসেল পার্টস ক্রয়",
  },
  {
    id: "tx-3",
    date: "2026-12-05",
    type: "income",
    category: "repair",
    amount: 3200,
    linked_job_id: "MD-205",
    description: "আইসি রিপেয়ার বিল",
  },
  {
    id: "tx-4",
    date: "2026-12-10",
    type: "expense",
    category: "rent",
    amount: 1500,
    description: 'দোকান ভাড়া, "কদমচাল"',
  },
  {
    id: "tx-5",
    date: "2026-12-15",
    type: "income",
    category: "accessories",
    amount: 800,
    description: "চার্জার ও কেবল বিক্রি",
  },
];

describe("cashbookStatement helpers", () => {
  it("computes opening balance before fromDate and chronological running balances", () => {
    const report = buildCashbookStatement(SAMPLE_TXS, {
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
    });

    // Opening balance from Nov: +5000 - 2000 = 3000
    expect(report.openingBalance).toBe(3000);
    expect(report.rowCount).toBe(3);
    expect(report.periodIncome).toBe(4000);
    expect(report.periodExpense).toBe(1500);
    expect(report.periodNet).toBe(2500);
    expect(report.closingBalance).toBe(5500);

    expect(report.rows.map((r) => r.runningBalance)).toEqual([
      6200, 4700, 5500,
    ]);
  });

  it("filters by type, category, and search query including linked job ID", () => {
    const incOnly = buildCashbookStatement(SAMPLE_TXS, {
      fromDate: "2026-12-01",
      type: "income",
    });
    expect(incOnly.rowCount).toBe(2);
    expect(incOnly.periodIncome).toBe(4000);
    expect(incOnly.periodExpense).toBe(0);

    const jobSearch = buildCashbookStatement(SAMPLE_TXS, {
      query: "MD-205",
    });
    expect(jobSearch.rowCount).toBe(1);
    expect(jobSearch.rows[0].tx.id).toBe("tx-3");
  });

  it("exports UTF-8 BOM CSV with escaped quotes, opening balance, and totals row", () => {
    const filter = { fromDate: "2026-12-01", toDate: "2026-12-31" };
    const report = buildCashbookStatement(SAMPLE_TXS, filter);
    const csv = exportCashbookStatementCsv(report, filter);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("OPENING,Opening Balance");
    expect(csv).toContain('"দোকান ভাড়া, ""কদমচাল"""');
    expect(csv).toContain("2026-12-31,TOTAL,Period Totals & Closing,,3 entries,4000,1500,5500");
  });
});

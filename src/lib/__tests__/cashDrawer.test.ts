import { describe, expect, it } from "vitest";
import {
  buildCashDrawerCsv,
  buildCashDrawerPrintHtml,
  buildCashDrawerWhatsAppSummary,
  computeCashDrawerReport,
  createEmptyDenominationCounts,
} from "../cashDrawer";
import { CashTransaction } from "../types";

const sampleTransactions: CashTransaction[] = [
  {
    id: "TX-1",
    date: "2026-12-30",
    type: "income",
    category: "repair",
    amount: 4500,
    linked_job_id: "MD-101",
    description: "Display replacement",
  },
  {
    id: "TX-2",
    date: "2026-12-30",
    type: "income",
    category: "accessories",
    amount: 1200,
    linked_job_id: null,
    description: "Charger & glass",
  },
  {
    id: "TX-3",
    date: "2026-12-30",
    type: "expense",
    category: "parts",
    amount: 2200,
    linked_job_id: null,
    description: "Wholesale LCD purchase",
  },
  {
    id: "TX-4",
    date: "2026-12-29",
    type: "income",
    category: "repair",
    amount: 9999,
    linked_job_id: null,
    description: "Previous day income should be ignored",
  },
];

describe("cashDrawer reconciliation engine", () => {
  it("computes exact MATCHED reconciliation across BDT notes and MFS balances", () => {
    // Expected = 2000 (opening) + 5700 (income) - 2200 (expense) = 5500
    const counts = createEmptyDenominationCounts();
    counts[1000] = 3; // 3000
    counts[500] = 2; // 1000
    counts[100] = 4; // 400
    counts[50] = 2; // 100 -> Physical = 4500

    const report = computeCashDrawerReport(sampleTransactions, {
      dateKey: "2026-12-30",
      openingFloat: 2000,
      counts,
      mfs: { bkash: 700, nagad: 300, rocket: 0 }, // MFS = 1000 -> Grand = 5500
    });

    expect(report.ledgerIncome).toBe(5700);
    expect(report.ledgerExpense).toBe(2200);
    expect(report.ledgerNet).toBe(3500);
    expect(report.transactionCount).toBe(3);
    expect(report.expectedClosingTotal).toBe(5500);
    expect(report.physicalCashTotal).toBe(4500);
    expect(report.totalNotesCount).toBe(11);
    expect(report.mfsTotal).toBe(1000);
    expect(report.grandCountedTotal).toBe(5500);
    expect(report.variance).toBe(0);
    expect(report.status).toBe("MATCHED");
  });

  it("detects SHORTAGE and SURPLUS accurately and sanitizes invalid counts", () => {
    const shortageReport = computeCashDrawerReport(sampleTransactions, {
      dateKey: "2026-12-30",
      openingFloat: 1000, // Expected = 1000 + 3500 = 4500
      counts: { 1000: 4, 500: -2, 100: 2.9 }, // 4000 + 0 + 200 = 4200
      mfs: { bkash: -100, nagad: 0, rocket: 0 },
    });

    expect(shortageReport.physicalCashTotal).toBe(4200);
    expect(shortageReport.variance).toBe(-300);
    expect(shortageReport.absVariance).toBe(300);
    expect(shortageReport.status).toBe("SHORTAGE");

    const surplusReport = computeCashDrawerReport(sampleTransactions, {
      dateKey: "2026-12-30",
      openingFloat: 1000, // Expected = 4500
      counts: { 1000: 4, 500: 1 }, // 4500
      mfs: { bkash: 250 }, // Grand = 4750
    });

    expect(surplusReport.variance).toBe(250);
    expect(surplusReport.status).toBe("SURPLUS");
  });

  it("formats WhatsApp summary, CSV export, and XSS-safe print HTML", () => {
    const report = computeCashDrawerReport(sampleTransactions, {
      dateKey: "2026-12-30",
      openingFloat: 1000,
      counts: { 1000: 4, 500: 1 },
      mfs: { bkash: 250 },
      note: "<script>alert(1)</script> Extra tip",
    });

    const wa = buildCashDrawerWhatsAppSummary(report, "Mobile Doctor");
    expect(wa).toContain("Mobile Doctor");
    expect(wa).toContain("৳1000 × 4");
    expect(wa).toContain("ক্যাশ উদ্বৃত্ত");

    const csv = buildCashDrawerCsv(report);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Variance (SURPLUS)");

    const html = buildCashDrawerPrintHtml(report, "Mobile <Doctor>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Mobile &lt;Doctor&gt;");
  });
});

import { describe, expect, it } from "vitest";
import { buildSafeCsv, sanitizeCsvCell } from "../csvSafe";
import { exportB2BPartnersCsv } from "../b2bInsights";
import { buildRecurringBillsCsv } from "../recurringBills";
import { buildSuppliersCsv } from "../suppliers";

describe("csvSafe", () => {
  it("neutralizes spreadsheet formula-injection prefixes", () => {
    expect(sanitizeCsvCell("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(sanitizeCsvCell("+8801712345678")).toBe("'+8801712345678");
    expect(sanitizeCsvCell("@SUM(1+1)")).toBe("'@SUM(1+1)");
    expect(sanitizeCsvCell("-1+1")).toBe("'-1+1");
    expect(sanitizeCsvCell("-cmd|'/C calc'!A0")).toBe("'-cmd|'/C calc'!A0");
    expect(sanitizeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeCsvCell("=HYPERLINK(\"http://evil.test\",\"Click\")")).toBe(
      "\"'=HYPERLINK(\"\"http://evil.test\"\",\"\"Click\"\")\""
    );
  });

  it("preserves plain negative numbers and percentages for numeric columns", () => {
    expect(sanitizeCsvCell(-500)).toBe("-500");
    expect(sanitizeCsvCell("-500")).toBe("-500");
    expect(sanitizeCsvCell("-12.5%")).toBe("-12.5%");
    expect(sanitizeCsvCell(0)).toBe("0");
    expect(sanitizeCsvCell(Number.NaN)).toBe("");
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
  });

  it("builds UTF-8 BOM CSV with RFC 4180 quoting", () => {
    const csv = buildSafeCsv([
      ["Name", "Note"],
      ["Rahim, Store", "=1+1"],
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe('\uFEFFName,Note\n"Rahim, Store",\'=1+1');
  });

  it("hardens B2B, Recurring Bills, and Suppliers CSV exports against formula injection", () => {
    const b2bCsv = exportB2BPartnersCsv(
      [
        {
          key: "p1",
          shopName: "=BAD_SHOP()",
          phone: "+8801700000000",
          totalJobs: 1,
          activeJobs: 0,
          deliveredJobs: 1,
          totalBilled: 1000,
          totalPaid: 1000,
          totalDue: 0,
          netProfit: 800,
          lastJobAt: "2027-01-01T00:00:00.000Z",
          jobs: [],
        },
      ],
      {
        overallCollectionRatePct: 100,
        totalB2BNetProfit: 800,
        avgProfitPerJob: 800,
        highRiskCount: 0,
        watchCount: 0,
        healthyCount: 1,
        byKey: {},
        priorityCollection: [],
      }
    );
    expect(b2bCsv).toContain("'=BAD_SHOP()");
    expect(b2bCsv).toContain("'+8801700000000");

    const billsCsv = buildRecurringBillsCsv({
      monthKey: "2027-01",
      activeCount: 1,
      totalMonthlyCommitment: 5000,
      paidCount: 0,
      paidThisMonthTotal: 0,
      unpaidCount: 1,
      unpaidThisMonthTotal: 5000,
      overdueCount: 0,
      overdueAmount: 0,
      dueSoonCount: 0,
      items: [
        {
          bill: {
            id: "b1",
            title: "=RENT_FORMULA",
            category: "rent",
            amount: 5000,
            dueDay: 5,
            active: true,
          },
          dueDateKey: "2027-01-05",
          status: "UPCOMING",
          daysUntilDue: 4,
          paidDate: null,
          paidAmount: 0,
          paidTransactionId: null,
        },
      ],
    });
    expect(billsCsv).toContain("'=RENT_FORMULA");

    const suppliersCsv = buildSuppliersCsv([
      {
        supplier: {
          id: "s1",
          name: "@EVIL_SUPPLIER",
          marketLocation: "Motalib Plaza",
          phone: "+8801811111111",
          specialties: ["display"],
          paymentTerms: "Cash",
          courierSupport: true,
          notes: "=CMD()",
        },
        matchedLowStockParts: [],
        matchedCount: 0,
        estimatedOrderTotal: 0,
      },
    ]);
    expect(suppliersCsv).toContain("'@EVIL_SUPPLIER");
    expect(suppliersCsv).toContain("'+8801811111111");
    expect(suppliersCsv).toContain("'=CMD()");
  });
});

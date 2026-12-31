import { describe, expect, it } from "vitest";
import {
  RepairQuotation,
  buildQuotationWhatsAppUrl,
  buildQuotationsCsv,
  computeQuotationSummary,
  createRepairQuotation,
  filterRepairQuotations,
  getQuoteMarginPct,
  resolveEffectiveQuoteStatus,
} from "../repairQuotations";

const sampleQuotes: RepairQuotation[] = [
  {
    id: "QT-001",
    created_date: "2026-12-28",
    customer_name: "রহমান টেলিকম",
    customer_phone: "01711000111",
    channel: "b2b",
    device_model: "Poco X3 Pro",
    problem_summary: "Dead / CPU + RAM Reball",
    estimated_parts_cost: 300,
    quoted_charge: 2500,
    warranty_days: 15,
    valid_days: 7,
    status: "sent",
    notes: "B2B partner rate",
    updated_at: "2026-12-28T10:00:00.000Z",
  },
  {
    id: "QT-002",
    created_date: "2026-12-20",
    customer_name: "কামাল হোসেন",
    customer_phone: "01811000222",
    channel: "retail",
    device_model: "Samsung A52",
    problem_summary: "OLED Display Replacement",
    estimated_parts_cost: 2800,
    quoted_charge: 3800,
    warranty_days: 7,
    valid_days: 5,
    status: "sent",
    notes: "Auto-expires after 5 days",
    updated_at: "2026-12-20T10:00:00.000Z",
  },
  {
    id: "QT-003",
    created_date: "2026-12-27",
    customer_name: "বিসমিল্লাহ মোবাইল",
    customer_phone: "01911000333",
    channel: "b2b",
    device_model: "iPhone 11",
    problem_summary: "Baseband PMIC Reball",
    estimated_parts_cost: 400,
    quoted_charge: 3200,
    warranty_days: 30,
    valid_days: 7,
    status: "approved",
    notes: "Confirmed over call",
    updated_at: "2026-12-27T12:00:00.000Z",
  },
];

describe("repairQuotations engine", () => {
  it("generates sequential QT-XXX IDs and computes margin accurately", () => {
    const created = createRepairQuotation(
      {
        customer_name: "হক টেলিকম",
        customer_phone: "01755000444",
        channel: "b2b",
        device_model: "Redmi Note 11",
        problem_summary: "Charging IC PMI632",
        estimated_parts_cost: 250,
        quoted_charge: 1000,
      },
      sampleQuotes,
      "2026-12-31"
    );
    expect(created.id).toBe("QT-004");
    expect(getQuoteMarginPct(created)).toBe(75);
  });

  it("auto-resolves expired status for overdue sent quotes", () => {
    expect(resolveEffectiveQuoteStatus(sampleQuotes[1], "2026-12-31")).toBe("expired");
    expect(resolveEffectiveQuoteStatus(sampleQuotes[0], "2026-12-31")).toBe("sent");
  });

  it("computes pending value, approved value, and conversion rate", () => {
    const summary = computeQuotationSummary(sampleQuotes, "2026-12-31");
    expect(summary.totalQuotes).toBe(3);
    expect(summary.pendingCount).toBe(1);
    expect(summary.pendingValue).toBe(2500);
    expect(summary.approvedCount).toBe(1);
    expect(summary.approvedValue).toBe(3200);
    // 1 approved out of 2 decided (1 approved + 1 expired) => 50%
    expect(summary.conversionRatePct).toBe(50);
  });

  it("filters by channel and PENDING status", () => {
    const pending = filterRepairQuotations(sampleQuotes, "", "PENDING", "ALL", "2026-12-31");
    expect(pending.map((q) => q.id)).toEqual(["QT-001"]);

    const b2bOnly = filterRepairQuotations(sampleQuotes, "", "ALL", "b2b", "2026-12-31");
    expect(b2bOnly.map((q) => q.id)).toEqual(["QT-001", "QT-003"]);
  });

  it("builds Bengali WhatsApp quotation approval URL", () => {
    const url = buildQuotationWhatsAppUrl(sampleQuotes[0], "Mobile Doctor");
    expect(url).toContain("https://wa.me/8801711000111?text=");
    expect(url).toContain(encodeURIComponent("QT-001"));
    expect(url).toContain(encodeURIComponent("Poco X3 Pro"));
  });

  it("exports UTF-8 BOM CSV with profit and effective status", () => {
    const csv = buildQuotationsCsv(sampleQuotes, "2026-12-31");
    expect(csv.startsWith("\uFEFFQuote ID,Date,Channel,")).toBe(true);
    expect(csv).toContain("QT-001,2026-12-28,B2B Partner");
    expect(csv).toContain("মেয়াদোত্তীর্ণ");
  });
});

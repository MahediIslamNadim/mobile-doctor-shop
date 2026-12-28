import { describe, expect, it } from "vitest";
import {
  computeBudgetBuckets,
  computeBudgetRuleSum,
  computeDashboardKPIs,
  computeJobFinancials,
  computeMicroscopeFund,
  isBudgetRulesValid,
} from "../calculations";
import {
  buildJobsCsv,
  buildJsonBackup,
  buildTransactionsCsv,
  validateJsonBackup,
} from "../backup";
import {
  addDaysToDateKey,
  diffCalendarDays,
  formatBDT,
  normalizePhoneDigits,
  toWhatsAppNumber,
} from "../format";
import { createSeedDataset } from "../seed";
import {
  buildWhatsAppUrl,
  computeWarrantyExpiresAt,
  evaluateWarranty,
  searchJobs,
} from "../warranty";

describe("format utilities", () => {
  it("formats BDT with en-IN grouping and sign handling", () => {
    expect(formatBDT(0)).toBe("৳0");
    expect(formatBDT(25000)).toBe("৳25,000");
    expect(formatBDT(-400)).toBe("-৳400");
    expect(formatBDT(1500, { showSign: true })).toBe("+৳1,500");
  });

  it("normalizes Bangladesh phone numbers for WhatsApp without duplicate 88 prefix", () => {
    expect(normalizePhoneDigits("+8801711-225566")).toBe("01711225566");
    expect(normalizePhoneDigits("8801711225566")).toBe("01711225566");
    expect(toWhatsAppNumber("01711225566")).toBe("8801711225566");
    expect(toWhatsAppNumber("+8801711225566")).toBe("8801711225566");
  });

  it("computes calendar day arithmetic accurately across months", () => {
    expect(addDaysToDateKey("2026-01-30", 5)).toBe("2026-02-04");
    expect(diffCalendarDays("2026-02-01", "2026-03-01")).toBe(28);
  });
});

describe("anti-dispute warranty engine", () => {
  it("locks warranty countdown strictly to delivered_at, never created_at", () => {
    const result = evaluateWarranty(
      {
        status: "Ready",
        delivered_at: null,
        warranty_days: 30,
      },
      "2026-12-28"
    );
    expect(result.state).toBe("not_delivered");
    expect(result.expiryDate).toBeNull();
    expect(result.daysElapsed).toBeNull();
  });

  it("reports active warranty accurately including boundary last day", () => {
    const active = evaluateWarranty(
      {
        status: "Delivered",
        delivered_at: "2026-12-10T15:00:00+06:00",
        warranty_days: 30,
      },
      "2026-12-28"
    );
    expect(active.state).toBe("valid");
    expect(active.daysElapsed).toBe(18);
    expect(active.daysRemaining).toBe(12);
    expect(active.expiryDate).toBe("2027-01-09");
    expect(active.verdictText).toContain("ওয়ারেন্টি বৈধ — আর 12 দিন বাকি");

    const lastDay = evaluateWarranty(
      {
        status: "Delivered",
        delivered_at: "2026-11-28T10:00:00+06:00",
        warranty_days: 30,
      },
      "2026-12-28"
    );
    expect(lastDay.state).toBe("valid");
    expect(lastDay.daysRemaining).toBe(0);
    expect(lastDay.verdictText).toContain("আজই শেষ দিন");
  });

  it("reports expired warranty accurately", () => {
    const expired = evaluateWarranty(
      {
        status: "Delivered",
        delivered_at: "2026-11-10T12:00:00+06:00",
        warranty_days: 30,
      },
      "2026-12-28"
    );
    expect(expired.state).toBe("expired");
    expect(expired.daysElapsed).toBe(48);
    expect(expired.daysExpiredAgo).toBe(18);
    expect(expired.verdictText).toContain("মেয়াদ শেষ — 18 দিন আগেই মেয়াদ শেষ");
  });

  it("handles 0-day warranty jobs", () => {
    const none = evaluateWarranty(
      { status: "Delivered", delivered_at: "2026-12-26T12:00:00+06:00", warranty_days: 0 },
      "2026-12-28"
    );
    expect(none.state).toBe("no_warranty");
    expect(computeWarrantyExpiresAt("2026-12-26T12:00:00+06:00", 0)).toBeNull();
  });

  it("matches smart lookup by seal_code, phone last-4 digits, IMEI, Job ID, model, and name", () => {
    const { jobs } = createSeedDataset();

    // Custom seal code on no-IMEI dead phone
    const bySeal = searchJobs(jobs, "SL-A14-88");
    expect(bySeal[0]?.job.id).toBe("MD-1002");
    expect(bySeal[0]?.reasons).toContain("সিল কোড (Exact)");

    // Shared last-4 digits 5566 ranks exact last-4 matches (MD-1001, MD-1009) above substring matches
    const byLast4 = searchJobs(jobs, "5566");
    expect(byLast4.slice(0, 2).map((r) => r.job.id).sort()).toEqual(["MD-1001", "MD-1009"]);
    expect(byLast4[0]?.reasons).toContain("ফোনের শেষ ৪ ডিজিট");
    expect(byLast4[1]?.reasons).toContain("ফোনের শেষ ৪ ডিজিট");
    expect(byLast4.slice(2).every((r) => r.score < byLast4[0]!.score)).toBe(true);

    // By IMEI
    const byImei = searchJobs(jobs, "864219053812445");
    expect(byImei[0]?.job.id).toBe("MD-1003");
    expect(byImei[0]?.reasons).toContain("IMEI");

    // By Job ID
    const byId = searchJobs(jobs, "MD-1007");
    expect(byId[0]?.job.id).toBe("MD-1007");

    // By Model
    const byModel = searchJobs(jobs, "POCO X3");
    expect(byModel[0]?.job.id).toBe("MD-1007");
  });

  it("generates WhatsApp URL with normalized BD number and seal code proof", () => {
    const { jobs, settings } = createSeedDataset();
    const deadJob = jobs.find((j) => j.id === "MD-1001")!;
    const url = buildWhatsAppUrl(deadJob, settings);
    expect(url.startsWith("https://wa.me/8801711225566?text=")).toBe(true);
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain("MD-1001");
    expect(decoded).toContain("Seal Code: MD-1001");
  });
});

describe("accounting, budget rules & backup validation", () => {
  it("computes job financials safely without negative due", () => {
    expect(computeJobFinancials(2000, 500, 1200)).toEqual({
      service_charge: 2000,
      parts_cost: 500,
      paid_amount: 1200,
      due_amount: 800,
      net_profit: 1500,
    });
    expect(computeJobFinancials(2000, 500, 2500).due_amount).toBe(0);
  });

  it("validates budget rules strictly equal 100%", () => {
    expect(
      isBudgetRulesValid({ parts: 35, tools: 25, rent: 20, personal: 15, emergency: 5 })
    ).toEqual({ valid: true, total: 100 });

    const invalid = isBudgetRulesValid({
      parts: 40,
      tools: 25,
      rent: 20,
      personal: 15,
      emergency: 5,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.total).toBe(105);
    expect(computeBudgetRuleSum({ parts: 30, tools: 20, rent: 20, personal: 15, emergency: 5 })).toBe(90);
  });

  it("reconciles seed KPIs, overspent alert, and Microscope Fund accurately", () => {
    const seed = createSeedDataset();
    const kpis = computeDashboardKPIs(seed.jobs, seed.transactions);
    expect(kpis.totalIncome).toBe(30000);
    expect(kpis.totalExpense).toBe(19850);
    expect(kpis.cashInHand).toBe(10150);
    expect(kpis.totalCustomerDue).toBe(6900);
    expect(kpis.activeJobsCount).toBe(3);

    const buckets = computeBudgetBuckets(seed.transactions, seed.settings.rules);
    const personal = buckets.find((b) => b.category === "personal")!;
    expect(personal.allocated).toBe(4500);
    expect(personal.spent).toBe(4900);
    expect(personal.overspent).toBe(true);
    expect(personal.overspentAmount).toBe(400);

    const fund = computeMicroscopeFund(seed.transactions, seed.settings);
    expect(fund.toolsAllocated).toBe(7500);
    expect(fund.toolsSpent).toBe(1200);
    expect(fund.currentFund).toBe(6300);
    expect(fund.remainingToGoal).toBe(18700);
    expect(fund.progressPct).toBeCloseTo(25.2, 1);
  });

  it("handles zero income and zero goal without NaN or Infinity", () => {
    const buckets = computeBudgetBuckets([], {
      parts: 35,
      tools: 25,
      rent: 20,
      personal: 15,
      emergency: 5,
    });
    for (const b of buckets) {
      expect(Number.isFinite(b.utilizationPct)).toBe(true);
      expect(b.allocated).toBe(0);
    }

    const fund = computeMicroscopeFund([], {
      rules: { parts: 35, tools: 25, rent: 20, personal: 15, emergency: 5 },
      microscope_goal: 0,
      microscope_starting_fund: 0,
    });
    expect(fund.progressPct).toBe(0);
    expect(Number.isFinite(fund.progressPct)).toBe(true);
  });

  it("round-trips JSON backup and produces UTF-8 BOM CSV exports", () => {
    const seed = createSeedDataset();
    const payload = buildJsonBackup(
      seed.jobs,
      seed.job_events,
      seed.transactions,
      seed.settings
    );
    const validated = validateJsonBackup(JSON.stringify(payload));
    expect(validated.ok).toBe(true);

    const bad = validateJsonBackup("{not valid json");
    expect(bad.ok).toBe(false);

    const jobsCsv = buildJobsCsv(seed.jobs);
    expect(jobsCsv.startsWith("\uFEFF")).toBe(true);
    expect(jobsCsv).toContain("MD-1001");
    expect(jobsCsv).toContain("'01711225566");

    const txCsv = buildTransactionsCsv(seed.transactions);
    expect(txCsv.startsWith("\uFEFF")).toBe(true);
    expect(txCsv).toContain("TX-2023");
  });
});

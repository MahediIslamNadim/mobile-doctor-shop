import { describe, expect, it } from "vitest";
import { computeChannelAnalytics } from "../channelAnalytics";
import { JobEvent, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-20T10:00:00.000Z",
    delivered_at: "2026-12-20T15:00:00.000Z",
    customer_name: "রহিম",
    customer_phone: "01711111111",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2000,
    parts_cost: 1200,
    paid_amount: 2000,
    due_amount: 0,
    net_profit: 800,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("computeChannelAnalytics", () => {
  it("handles empty dataset gracefully", () => {
    const report = computeChannelAnalytics([], {}, "ALL");
    expect(report.totalBillableJobs).toBe(0);
    expect(report.higherProfitPerJobChannel).toBeNull();
    expect(report.monthlyMix).toEqual([]);
  });

  it("compares Retail vs B2B revenue, net profit, collection rate, return rate, and warranty claims", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1",
        customer_type: "Retail",
        service_charge: 2000,
        parts_cost: 1200,
        paid_amount: 2000,
        due_amount: 0,
        net_profit: 800,
      }),
      makeJob({
        id: "MD-2",
        customer_type: "Retail",
        status: "Returned",
        service_charge: 0,
        parts_cost: 0,
        paid_amount: 0,
        due_amount: 0,
        net_profit: 0,
      }),
      makeJob({
        id: "MD-3",
        customer_type: "B2B",
        service_charge: 3000,
        parts_cost: 600,
        paid_amount: 1500,
        due_amount: 1500,
        net_profit: 2400,
      }),
    ];

    const events: Record<string, JobEvent[]> = {
      "MD-1": [
        {
          id: "EV-1",
          job_id: "MD-1",
          created_at: "2026-12-22T10:00:00.000Z",
          type: "warranty_claim",
          note: "Touch check",
        },
      ],
    };

    const report = computeChannelAnalytics(jobs, events, "2026-12");

    expect(report.totalBillableJobs).toBe(2);
    expect(report.totalRevenue).toBe(5000);
    expect(report.totalNetProfit).toBe(3200);

    expect(report.retail.totalJobs).toBe(2);
    expect(report.retail.billableJobs).toBe(1);
    expect(report.retail.returnedJobs).toBe(1);
    expect(report.retail.returnRatePct).toBe(50);
    expect(report.retail.warrantyClaims).toBe(1);
    expect(report.retail.revenueSharePct).toBe(40);
    expect(report.retail.profitSharePct).toBe(25);
    expect(report.retail.collectionRatePct).toBe(100);

    expect(report.b2b.billableJobs).toBe(1);
    expect(report.b2b.avgNetProfit).toBe(2400);
    expect(report.b2b.grossMarginPct).toBe(80);
    expect(report.b2b.collectionRatePct).toBe(50);
    expect(report.b2b.profitSharePct).toBe(75);
    expect(report.higherProfitPerJobChannel).toBe("B2B");
  });

  it("builds ascending 6-month mix trend and supports LAST_7_DAYS filter", () => {
    const now = new Date("2026-12-30T12:00:00.000Z");
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-10",
        customer_type: "Retail",
        delivered_at: "2026-11-15T10:00:00.000Z",
        created_at: "2026-11-15T08:00:00.000Z",
        net_profit: 1000,
      }),
      makeJob({
        id: "MD-11",
        customer_type: "B2B",
        delivered_at: "2026-12-28T10:00:00.000Z",
        created_at: "2026-12-28T08:00:00.000Z",
        service_charge: 2500,
        parts_cost: 500,
        paid_amount: 2500,
        net_profit: 2000,
      }),
    ];

    const report = computeChannelAnalytics(jobs, {}, "LAST_7_DAYS", now);
    expect(report.totalBillableJobs).toBe(1);
    expect(report.b2b.billableJobs).toBe(1);
    expect(report.retail.billableJobs).toBe(0);
    expect(report.monthlyMix.map((m) => m.monthKey)).toEqual([
      "2026-11",
      "2026-12",
    ]);
    expect(report.monthlyMix[1].b2bProfitSharePct).toBe(100);
  });
});

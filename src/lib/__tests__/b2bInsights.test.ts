import { describe, expect, it } from "vitest";
import { computeB2BLedger } from "../b2b";
import {
  computeB2BCollectionInsights,
  exportB2BPartnersCsv,
} from "../b2bInsights";
import { RepairJob } from "../types";

const NOW_MS = Date.parse("2026-12-30T12:00:00.000Z");

function makeB2BJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-B1",
    created_at: "2026-12-10T06:00:00.000Z",
    delivered_at: "2026-12-11T06:00:00.000Z",
    customer_name: "আলিফ টেলিকম",
    customer_phone: "01711000111",
    customer_type: "B2B",
    device_model: "Redmi Note 11",
    problem: "Charging IC",
    imei: "",
    seal_code: "MD-B1",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2000,
    parts_cost: 700,
    paid_amount: 500,
    due_amount: 1500,
    net_profit: 1300,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("b2bInsights helpers", () => {
  it("classifies high-risk, watch, and healthy B2B partners and computes collection rates", () => {
    const jobs: RepairJob[] = [
      // Partner 1: 19 days overdue & 25% collection -> high_risk
      makeB2BJob({
        id: "MD-B1",
        customer_name: "আলিফ টেলিকম",
        customer_phone: "01711000111",
        delivered_at: "2026-12-11T06:00:00.000Z",
        service_charge: 2000,
        paid_amount: 500,
        due_amount: 1500,
        net_profit: 1300,
      }),
      // Partner 2: 8 days overdue & 75% collection -> watch
      makeB2BJob({
        id: "MD-B2",
        customer_name: "মা টেলিকম",
        customer_phone: "01822000222",
        delivered_at: "2026-12-22T06:00:00.000Z",
        service_charge: 4000,
        paid_amount: 3000,
        due_amount: 1000,
        net_profit: 2000,
      }),
      // Partner 3: fully paid -> healthy
      makeB2BJob({
        id: "MD-B3",
        customer_name: 'কদমচাল "মোবাইল" হাউজ',
        customer_phone: "01933000333",
        delivered_at: "2026-12-28T06:00:00.000Z",
        service_charge: 3000,
        paid_amount: 3000,
        due_amount: 0,
        net_profit: 1500,
      }),
    ];

    const overview = computeB2BLedger(jobs);
    const insights = computeB2BCollectionInsights(overview.partners, NOW_MS);

    expect(insights.highRiskCount).toBe(1);
    expect(insights.watchCount).toBe(1);
    expect(insights.healthyCount).toBe(1);
    expect(insights.totalB2BNetProfit).toBe(4800);
    expect(insights.avgProfitPerJob).toBe(1600);
    // Overall paid 6500 / 9000 = 72.2%
    expect(insights.overallCollectionRatePct).toBe(72.2);

    // Priority collection puts high_risk first, watch second
    expect(insights.priorityCollection.map((p) => p.partner.shopName)).toEqual([
      "আলিফ টেলিকম",
      "মা টেলিকম",
    ]);
    expect(insights.priorityCollection[0].oldestDueDays).toBe(19);
    expect(insights.priorityCollection[0].riskLevel).toBe("high_risk");
    expect(insights.priorityCollection[1].riskLevel).toBe("watch");

    const csv = exportB2BPartnersCsv(overview.partners, insights);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"কদমচাল ""মোবাইল"" হাউজ"');
    expect(csv).toContain("high_risk");
  });
});

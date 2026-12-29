import { describe, expect, it } from "vitest";
import {
  buildCustomerTotalDueWhatsAppUrl,
  classifyDueBucket,
  computeDueAgingReport,
  diffDaysFromDateKeys,
  normalizeBdPhoneForWa,
} from "../dueAging";
import { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-20T06:00:00.000Z",
    delivered_at: null,
    customer_name: "রহিম",
    customer_phone: "01711223344",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2000,
    parts_cost: 1000,
    paid_amount: 500,
    due_amount: 1500,
    net_profit: 1000,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("dueAging helpers", () => {
  it("calculates day differences and classifies aging buckets accurately", () => {
    expect(diffDaysFromDateKeys("2026-12-29", "2026-12-29")).toBe(0);
    expect(diffDaysFromDateKeys("2026-12-20", "2026-12-29")).toBe(9);
    expect(classifyDueBucket(0)).toBe("0-7");
    expect(classifyDueBucket(7)).toBe("0-7");
    expect(classifyDueBucket(8)).toBe("8-15");
    expect(classifyDueBucket(15)).toBe("8-15");
    expect(classifyDueBucket(16)).toBe("16-30");
    expect(classifyDueBucket(30)).toBe("16-30");
    expect(classifyDueBucket(31)).toBe("30+");
  });

  it("groups multiple due jobs per customer, excludes Returned/paid jobs, and sorts oldest first", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1",
        customer_name: "করিম টেলিকম",
        customer_phone: "01800001111",
        customer_type: "B2B",
        delivered_at: "2026-11-20T06:00:00.000Z", // 39 days old
        due_amount: 3000,
      }),
      makeJob({
        id: "MD-2",
        customer_name: "করিম টেলিকম",
        customer_phone: "01800001111",
        customer_type: "B2B",
        delivered_at: "2026-12-25T06:00:00.000Z", // 4 days old
        due_amount: 1200,
      }),
      makeJob({
        id: "MD-3",
        customer_name: "সালমা",
        customer_phone: "01755556666",
        delivered_at: "2026-12-10T06:00:00.000Z", // 19 days old
        due_amount: 800,
      }),
      makeJob({
        id: "MD-4",
        status: "Returned",
        due_amount: 5000, // excluded
      }),
      makeJob({
        id: "MD-5",
        due_amount: 0, // excluded
      }),
    ];

    const report = computeDueAgingReport(jobs, "2026-12-29");
    expect(report.totalDue).toBe(5000);
    expect(report.totalDueJobs).toBe(3);
    expect(report.totalDueCustomers).toBe(2);
    expect(report.criticalCount).toBe(1);
    expect(report.criticalDue).toBe(3000);

    // Oldest customer first
    expect(report.groups[0].customer_name).toBe("করিম টেলিকম");
    expect(report.groups[0].totalDue).toBe(4200);
    expect(report.groups[0].jobs).toHaveLength(2);
    expect(report.groups[0].highestBucket).toBe("30+");
    expect(report.groups[1].highestBucket).toBe("16-30");
  });

  it("normalizes Bangladesh phone numbers and builds WhatsApp reminder URL", () => {
    expect(normalizeBdPhoneForWa("01711-223344")).toBe("8801711223344");
    expect(normalizeBdPhoneForWa("+8801711223344")).toBe("8801711223344");
    expect(normalizeBdPhoneForWa("12345")).toBeNull();

    const report = computeDueAgingReport([makeJob({ id: "MD-99", due_amount: 1500 })], "2026-12-29");
    const url = buildCustomerTotalDueWhatsAppUrl(report.groups[0], {
      shop_name: "Mobile Doctor",
      shop_location: "কদমচাল বাজার",
      shop_phone: "01700000000",
    });

    expect(url).toContain("https://wa.me/8801711223344?text=");
    expect(decodeURIComponent(url || "")).toContain("MD-99");
    expect(decodeURIComponent(url || "")).toContain("1,500");
  });
});

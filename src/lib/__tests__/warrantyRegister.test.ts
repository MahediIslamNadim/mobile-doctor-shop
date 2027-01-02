import { describe, expect, it } from "vitest";
import {
  buildQuickWarrantyChips,
  buildWarrantyRegister,
  exportWarrantyRegisterCsv,
  filterWarrantyRegister,
} from "../warrantyRegister";
import { JobEvent, RepairJob } from "../types";

const NOW_MS = Date.parse("2026-12-30T12:00:00.000Z");

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-5001",
    created_at: "2026-12-10T06:00:00.000Z",
    delivered_at: "2026-12-10T10:00:00.000Z",
    customer_name: "কামরুল হাসান",
    customer_phone: "01712000111",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "356938035643809",
    seal_code: "SL-5001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2400,
    parts_cost: 1400,
    paid_amount: 2400,
    due_amount: 0,
    net_profit: 1000,
    warranty_days: 30,
    warranty_expires_at: "2027-01-09T10:00:00.000Z",
    warranty_condition: "ভাঙা বা পানি ঢুকলে ওয়ারেন্টি বাতিল",
    notes: "",
    ...overrides,
  };
}

describe("warrantyRegister helpers", () => {
  it("classifies active, expiring soon, expired, and pending delivery warranties and excludes returned/0-day jobs", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1",
        seal_code: "SL-ACTIVE",
        warranty_expires_at: "2027-01-20T12:00:00.000Z", // 21 days left
      }),
      makeJob({
        id: "MD-2",
        seal_code: "SL-SOON",
        device_model: "Samsung A52",
        warranty_expires_at: "2027-01-03T12:00:00.000Z", // 4 days left
      }),
      makeJob({
        id: "MD-3",
        seal_code: "SL-EXPIRED",
        device_model: "iPhone 11",
        warranty_expires_at: "2026-12-20T12:00:00.000Z", // -10 days
      }),
      makeJob({
        id: "MD-4",
        seal_code: "SL-PENDING",
        status: "Ready",
        delivered_at: null,
        warranty_expires_at: null,
      }),
      makeJob({
        id: "MD-5",
        status: "Returned", // excluded
      }),
      makeJob({
        id: "MD-6",
        warranty_days: 0, // excluded
        warranty_expires_at: null,
      }),
    ];

    const events: Record<string, JobEvent[]> = {
      "MD-2": [
        {
          id: "ev-1",
          job_id: "MD-2",
          created_at: "2026-12-28T09:00:00.000Z",
          type: "warranty_claim",
          note: "টাচ রিক্যালিব্রেট করা হয়েছে",
        },
      ],
    };

    const summary = buildWarrantyRegister(jobs, events, NOW_MS, 7);

    expect(summary.totalTracked).toBe(4);
    expect(summary.activeCount).toBe(2); // active + expiring_soon
    expect(summary.expiringSoonCount).toBe(1);
    expect(summary.expiredCount).toBe(1);
    expect(summary.pendingCount).toBe(1);
    expect(summary.claimedJobsCount).toBe(1);
    expect(summary.totalClaimsCount).toBe(1);

    // Ordering: expiring_soon -> active -> pending_delivery -> expired
    expect(summary.items.map((i) => i.job.id)).toEqual([
      "MD-2",
      "MD-1",
      "MD-4",
      "MD-3",
    ]);
    expect(summary.items[0].claimCount).toBe(1);
    expect(summary.items[0].daysRemaining).toBe(4);
    expect(summary.items[3].daysRemaining).toBe(-10);
  });

  it("filters by seal code, phone, IMEI, and tab state, and exports valid BOM CSV", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-10",
        seal_code: "MD-SEAL-99",
        customer_phone: "01811223344",
        imei: "990000862471854",
        warranty_expires_at: "2027-01-02T12:00:00.000Z",
      }),
      makeJob({
        id: "MD-11",
        seal_code: "MD-SEAL-88",
        customer_name: 'রহিম "ভাই"',
        warranty_expires_at: "2026-12-01T12:00:00.000Z",
      }),
    ];

    const summary = buildWarrantyRegister(jobs, {}, NOW_MS, 7);

    expect(filterWarrantyRegister(summary.items, "MD-SEAL-99", "all")).toHaveLength(1);
    expect(filterWarrantyRegister(summary.items, "990000862471854", "all")).toHaveLength(1);
    expect(filterWarrantyRegister(summary.items, "", "expiring_soon")).toHaveLength(1);
    expect(filterWarrantyRegister(summary.items, "", "expired")).toHaveLength(1);

    const csv = exportWarrantyRegisterCsv(summary.items);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("MD-SEAL-99");
    expect(csv).toContain('"রহিম ""ভাই"""');
  });

  it("supports pending filter tab and neutralizes CSV formula injection", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-20",
        seal_code: "SL-PEND",
        status: "Working",
        delivered_at: null,
        warranty_expires_at: null,
        customer_name: '=HYPERLINK("http://evil")',
      }),
    ];
    const summary = buildWarrantyRegister(jobs, {}, NOW_MS, 7);
    expect(filterWarrantyRegister(summary.items, "", "pending")).toHaveLength(1);
    const csv = exportWarrantyRegisterCsv(summary.items);
    expect(csv).toContain("'=HYPERLINK(");
  });

  it("builds dynamic real-data quick warranty chips without hardcoded demo IDs", () => {
    expect(buildQuickWarrantyChips([], [])).toEqual([]);

    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-901",
        seal_code: "SL-REAL-1",
        customer_phone: "০১৭১১-৮৮৯৯০০",
        imei: "490154203237518",
        warranty_expires_at: "2027-01-03T12:00:00.000Z",
      }),
      makeJob({
        id: "MD-902",
        seal_code: "SL-REAL-2",
        warranty_expires_at: "2026-12-10T12:00:00.000Z",
      }),
      makeJob({
        id: "MD-903",
        seal_code: "SL-REAL-3",
        status: "Ready",
        delivered_at: null,
        warranty_expires_at: null,
      }),
    ];

    const summary = buildWarrantyRegister(jobs, {}, NOW_MS, 7);
    const chips = buildQuickWarrantyChips(summary.items, jobs, 5);
    expect(chips.map((c) => c.value)).toEqual([
      "SL-REAL-1",
      "9900",
      "MD-902",
      "MD-903",
      "490154203237518",
    ]);
  });
});

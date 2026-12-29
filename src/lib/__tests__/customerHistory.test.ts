import { describe, expect, it } from "vitest";
import {
  getActiveWarrantyAlert,
  lookupCustomerHistory,
  normalizePhoneDigits,
} from "../customerHistory";
import { DEFAULT_WARRANTY_CONDITION, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-15T06:00:00.000Z",
    delivered_at: "2026-12-16T06:00:00.000Z",
    customer_name: "রফিকুল ইসলাম",
    customer_phone: "01711-223344",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "356789012345678",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2800,
    parts_cost: 1600,
    paid_amount: 2000,
    due_amount: 800,
    net_profit: 1200,
    warranty_days: 30,
    warranty_expires_at: "2027-01-15T06:00:00.000Z",
    warranty_condition: DEFAULT_WARRANTY_CONDITION,
    notes: "",
    ...overrides,
  };
}

describe("Customer history and repeat-device detection", () => {
  const fixedNow = new Date("2026-12-29T06:00:00.000Z");

  it("normalizes Bangladesh phone numbers consistently", () => {
    expect(normalizePhoneDigits("+8801711-223344")).toBe("01711223344");
    expect(normalizePhoneDigits("01711 223344")).toBe("01711223344");
  });

  it("returns null when phone has fewer than 4 digits and no IMEI", () => {
    const res = lookupCustomerHistory([makeJob({})], "017", "", "", undefined, fixedNow);
    expect(res).toBeNull();
  });

  it("aggregates prior jobs, total spend, due amount, and active warranties by phone", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1001",
        service_charge: 2800,
        paid_amount: 2000,
        due_amount: 800,
        warranty_expires_at: "2027-01-15T06:00:00.000Z",
      }),
      makeJob({
        id: "MD-1002",
        created_at: "2026-10-01T06:00:00.000Z",
        delivered_at: "2026-10-02T06:00:00.000Z",
        customer_phone: "+8801711223344",
        device_model: "Samsung A12",
        problem: "Battery Change",
        imei: "",
        service_charge: 1200,
        paid_amount: 1200,
        due_amount: 0,
        warranty_expires_at: "2026-11-01T06:00:00.000Z",
      }),
    ];

    const res = lookupCustomerHistory(
      jobs,
      "01711223344",
      "Redmi Note 11",
      "",
      undefined,
      fixedNow
    );
    expect(res).not.toBeNull();
    expect(res?.totalJobs).toBe(2);
    expect(res?.totalSpent).toBe(4000);
    expect(res?.totalPaid).toBe(3200);
    expect(res?.totalDue).toBe(800);
    expect(res?.activeWarranties.length).toBe(1);
    expect(res?.repeatDeviceJobs.length).toBe(1);
    expect(res?.repeatWarrantyAlerts.length).toBe(1);
    expect(res?.repeatWarrantyAlerts[0].remainingDays).toBe(17);
  });

  it("detects repeat device by IMEI even if phone number is different", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1005",
        customer_phone: "01811000000",
        imei: "356789012345678",
        warranty_expires_at: "2027-01-10T06:00:00.000Z",
      }),
    ];

    const res = lookupCustomerHistory(
      jobs,
      "01999000000",
      "Redmi Note 11",
      "356789012345678",
      undefined,
      fixedNow
    );
    expect(res).not.toBeNull();
    expect(res?.repeatDeviceJobs[0].id).toBe("MD-1005");
    expect(res?.repeatWarrantyAlerts.length).toBe(1);
  });

  it("excludes the currently edited job from history", () => {
    const job = makeJob({ id: "MD-1010" });
    const res = lookupCustomerHistory(
      [job],
      "01711223344",
      "Redmi Note 11",
      "",
      "MD-1010",
      fixedNow
    );
    expect(res).toBeNull();
  });

  it("returns null for expired warranty alerts", () => {
    const expiredJob = makeJob({
      warranty_expires_at: "2026-12-01T06:00:00.000Z",
    });
    expect(getActiveWarrantyAlert(expiredJob, fixedNow)).toBeNull();
  });
});

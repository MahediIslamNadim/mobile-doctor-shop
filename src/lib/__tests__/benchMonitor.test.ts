import { describe, expect, it } from "vitest";
import {
  buildBenchStatusWhatsAppUrl,
  classifyBenchJob,
  computeBenchMonitorReport,
} from "../benchMonitor";
import { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-2001",
    created_at: "2026-12-28T06:00:00.000Z",
    delivered_at: null,
    customer_name: "কামাল",
    customer_phone: "01711223344",
    customer_type: "Retail",
    device_model: "Poco X3 Pro",
    problem: "CPU Reballing (IC Repair)",
    imei: "",
    seal_code: "MD-2001",
    device_color_mark: "",
    photo_url: "",
    status: "Pending",
    service_charge: 2500,
    parts_cost: 500,
    paid_amount: 500,
    due_amount: 2000,
    net_profit: 2000,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("benchMonitor helpers", () => {
  it("classifies Pending, Working, and Ready jobs against SLA thresholds", () => {
    const overduePending = classifyBenchJob(
      makeJob({ status: "Pending", created_at: "2026-12-26T06:00:00.000Z" }),
      "2026-12-29"
    );
    expect(overduePending.slaCategory).toBe("overdue_pending");
    expect(overduePending.isOverdue).toBe(true);

    const freshPending = classifyBenchJob(
      makeJob({ status: "Pending", created_at: "2026-12-28T06:00:00.000Z" }),
      "2026-12-29"
    );
    expect(freshPending.slaCategory).toBe("on_track");
    expect(freshPending.isOverdue).toBe(false);

    const stuckWorking = classifyBenchJob(
      makeJob({ status: "Working", created_at: "2026-12-24T06:00:00.000Z" }),
      "2026-12-29"
    );
    expect(stuckWorking.slaCategory).toBe("stuck_working");

    const unclaimedReady = classifyBenchJob(
      makeJob({ status: "Ready", created_at: "2026-12-20T06:00:00.000Z" }),
      "2026-12-29"
    );
    expect(unclaimedReady.slaCategory).toBe("unclaimed_ready");
  });

  it("excludes Delivered/Returned jobs and sorts overdue oldest jobs first", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-1", status: "Pending", created_at: "2026-12-29T06:00:00.000Z" }), // on_track (0d)
      makeJob({ id: "MD-2", status: "Ready", created_at: "2026-12-15T06:00:00.000Z" }), // unclaimed (14d)
      makeJob({ id: "MD-3", status: "Working", created_at: "2026-12-23T06:00:00.000Z" }), // stuck (6d)
      makeJob({ id: "MD-4", status: "Delivered", created_at: "2026-11-01T06:00:00.000Z" }), // excluded
      makeJob({ id: "MD-5", status: "Returned", created_at: "2026-11-01T06:00:00.000Z" }), // excluded
    ];

    const report = computeBenchMonitorReport(jobs, "2026-12-29");
    expect(report.totalActive).toBe(3);
    expect(report.unclaimedReadyCount).toBe(1);
    expect(report.stuckWorkingCount).toBe(1);
    expect(report.overduePendingCount).toBe(0);
    expect(report.onTrackCount).toBe(1);
    expect(report.totalOverdueCount).toBe(2);

    expect(report.items[0].job.id).toBe("MD-2");
    expect(report.items[1].job.id).toBe("MD-3");
    expect(report.items[2].job.id).toBe("MD-1");
  });

  it("builds status-specific WhatsApp URLs for Ready vs Working jobs", () => {
    const settings = {
      shop_name: "Mobile Doctor",
      shop_location: "কদমচাল বাজার",
      shop_phone: "01700000000",
    };

    const readyItem = classifyBenchJob(
      makeJob({ id: "MD-88", status: "Ready", created_at: "2026-12-18T06:00:00.000Z", due_amount: 1200 }),
      "2026-12-29"
    );
    const readyUrl = buildBenchStatusWhatsAppUrl(readyItem, settings);
    expect(readyUrl).toContain("https://wa.me/8801711223344?text=");
    expect(decodeURIComponent(readyUrl || "")).toContain("সংগ্রহ করুন");
    expect(decodeURIComponent(readyUrl || "")).toContain("1,200");

    const workingItem = classifyBenchJob(
      makeJob({ id: "MD-89", status: "Working", created_at: "2026-12-24T06:00:00.000Z" }),
      "2026-12-29"
    );
    const workingUrl = buildBenchStatusWhatsAppUrl(workingItem, settings);
    expect(decodeURIComponent(workingUrl || "")).toContain("ওয়ার্কবেঞ্চে কাজ চলছে");

    const badPhoneItem = classifyBenchJob(makeJob({ customer_phone: "123" }), "2026-12-29");
    expect(buildBenchStatusWhatsAppUrl(badPhoneItem, settings)).toBeNull();
  });
});

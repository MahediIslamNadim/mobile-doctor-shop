import { describe, expect, it } from "vitest";
import {
  computeImeiLuhnCheckDigit,
  evaluateWarrantyClaimDispute,
  findDuplicateDeviceJobs,
  formatImei,
  normalizeImei,
  normalizeSealCode,
  validateImei,
} from "../imeiAndDisputeGuard";
import { JobEvent, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-7001",
    created_at: "2026-12-10T06:00:00.000Z",
    delivered_at: "2026-12-12T10:00:00.000Z",
    customer_name: "আরিফুল ইসলাম",
    customer_phone: "01711223344",
    customer_type: "Retail",
    device_model: "Redmi Note 13",
    problem: "Display Change",
    imei: "356938035643809",
    seal_code: "SL-7001",
    device_color_mark: "ব্যাক কাভারে হালকা স্ক্র্যাচ",
    photo_url: "",
    status: "Delivered",
    service_charge: 2800,
    parts_cost: 1600,
    paid_amount: 2800,
    due_amount: 0,
    net_profit: 1200,
    warranty_days: 30,
    warranty_expires_at: "2027-01-11T23:59:59+06:00",
    warranty_condition: "ড্যামেজ, ভাঙা বা পানি লাগলে ওয়ারেন্টি বাতিল",
    notes: "",
    ...overrides,
  };
}

describe("imeiAndDisputeGuard", () => {
  it("validates, formats, and extracts TAC/SNR from valid 15-digit IMEIs", () => {
    expect(computeImeiLuhnCheckDigit("35693803564380")).toBe(9);
    expect(normalizeImei("35-693803-564380-9")).toBe("356938035643809");
    expect(formatImei("356938035643809")).toBe("35-693803-564380-9");

    const res = validateImei("35-693803-564380-9");
    expect(res.isValid).toBe(true);
    expect(res.isEmpty).toBe(false);
    expect(res.tac).toBe("35693803");
    expect(res.serial).toBe("564380");
    expect(res.checkDigit).toBe(9);
    expect(res.expectedCheckDigit).toBe(9);
  });

  it("rejects bad Luhn digits, wrong length, placeholder all-zero IMEIs, and flags empty input", () => {
    const badCheck = validateImei("356938035643808");
    expect(badCheck.isValid).toBe(false);
    expect(badCheck.checkDigit).toBe(8);
    expect(badCheck.expectedCheckDigit).toBe(9);

    const shortImei = validateImei("3569380356");
    expect(shortImei.isValid).toBe(false);
    expect(shortImei.isEmpty).toBe(false);

    const zeros = validateImei("000000000000000");
    expect(zeros.isValid).toBe(false);

    const empty = validateImei("   ");
    expect(empty.isEmpty).toBe(true);
    expect(empty.isValid).toBe(false);
  });

  it("normalizes seal codes case- and separator-insensitively", () => {
    expect(normalizeSealCode("sl-7001")).toBe("SL7001");
    expect(normalizeSealCode(" SL_7001 ")).toBe("SL7001");
    expect(normalizeSealCode("SL 7001")).toBe("SL7001");
  });

  it("approves clean warranty claims when date, seal, IMEI, and physical condition all pass", () => {
    const job = makeJob();
    const report = evaluateWarrantyClaimDispute(
      job,
      [],
      {
        presentedSealCode: "sl 7001",
        sealIntact: true,
        presentedImei: "35-693803-564380-9",
        hasPhysicalDamage: false,
        hasLiquidDamage: false,
      },
      "2026-12-25T10:00:00+06:00"
    );

    expect(report.verdict).toBe("approved");
    expect(report.blockingReasons).toHaveLength(0);
    expect(report.warnings).toHaveLength(0);
    expect(report.priorClaimCount).toBe(0);
  });

  it("rejects claims on broken seal, seal/IMEI mismatch, physical/liquid damage, or expired warranty", () => {
    const job = makeJob();
    const report = evaluateWarrantyClaimDispute(
      job,
      [],
      {
        presentedSealCode: "SL-9999",
        sealIntact: false,
        presentedImei: "490154203237518",
        hasPhysicalDamage: true,
        hasLiquidDamage: true,
      },
      "2027-02-01T10:00:00+06:00"
    );

    expect(report.verdict).toBe("rejected");
    expect(report.blockingReasons.length).toBe(6);
  });

  it("flags review_required when warranty is valid but unpaid dues or prior claims exist", () => {
    const job = makeJob({ paid_amount: 2000, due_amount: 800 });
    const events: JobEvent[] = [
      {
        id: "ev-1",
        job_id: job.id,
        created_at: "2026-12-20T08:00:00.000Z",
        type: "warranty_claim",
        note: "টাচ রেসপন্স চেক করা হয়েছে",
      },
    ];

    const report = evaluateWarrantyClaimDispute(
      job,
      events,
      {
        presentedSealCode: "SL-7001",
        sealIntact: true,
        presentedImei: "356938035643809",
      },
      "2026-12-28T10:00:00+06:00"
    );

    expect(report.verdict).toBe("review_required");
    expect(report.priorClaimCount).toBe(1);
    expect(report.warnings).toHaveLength(2);
  });

  it("finds duplicate device repair history by normalized IMEI sorted newest-first", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-101", created_at: "2026-11-01T10:00:00.000Z", imei: "35-693803-564380-9" }),
      makeJob({ id: "MD-102", created_at: "2026-12-15T10:00:00.000Z", imei: "356938035643809" }),
      makeJob({ id: "MD-103", created_at: "2026-12-20T10:00:00.000Z", imei: "490154203237518" }),
      makeJob({ id: "MD-104", created_at: "2026-12-25T10:00:00.000Z", imei: "356938035643809" }),
    ];

    const duplicates = findDuplicateDeviceJobs(jobs, "35 693803 564380 9", "MD-104");
    expect(duplicates.map((j) => j.id)).toEqual(["MD-102", "MD-101"]);
    expect(findDuplicateDeviceJobs(jobs, "12345")).toEqual([]);
  });
});

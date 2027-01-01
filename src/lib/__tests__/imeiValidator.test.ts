import { describe, expect, it } from "vitest";
import {
  computeLuhnCheckDigit,
  findDuplicateImeiJobs,
  isValidLuhn15,
  normalizeImeiInput,
  validateImei,
} from "../imeiValidator";
import type { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2027-01-01T10:00:00.000Z",
    delivered_at: null,
    customer_name: "করিম মিয়া",
    customer_phone: "01711000001",
    customer_type: "Retail",
    device_model: "Samsung A54",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Pending",
    service_charge: 3500,
    parts_cost: 2200,
    paid_amount: 0,
    due_amount: 3500,
    net_profit: 1300,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "পানি বা ভাঙা ছাড়া",
    notes: "",
    ...overrides,
  };
}

describe("imeiValidator", () => {
  it("treats empty or whitespace IMEI as valid optional input", () => {
    expect(validateImei("").status).toBe("empty");
    expect(validateImei("   ").status).toBe("empty");
    expect(validateImei(undefined).status).toBe("empty");
  });

  it("validates standard 15-digit Luhn IMEI including dashes and Bengali numerals", () => {
    // Standard GSMA test IMEI: 490154203237518 (check digit 8)
    expect(computeLuhnCheckDigit("49015420323751")).toBe("8");
    expect(isValidLuhn15("490154203237518")).toBe(true);

    const ascii = validateImei("49-015420-323751-8");
    expect(ascii.status).toBe("valid");
    expect(ascii.normalized).toBe("490154203237518");
    expect(ascii.tone).toBe("valid");

    // Bengali numerals for 490154203237518
    const bengali = validateImei("৪৯০১৫৪২০৩২৩৭৫১৮");
    expect(bengali.status).toBe("valid");
    expect(bengali.normalized).toBe("490154203237518");
  });

  it("detects 15-digit Luhn checksum typo and suggests the expected check digit", () => {
    const res = validateImei("490154203237519");
    expect(res.status).toBe("invalid_checksum");
    expect(res.expectedCheckDigit).toBe("8");
    expect(res.suggestedImei15).toBe("490154203237518");
    expect(res.tone).toBe("warning");
  });

  it("computes the 15th check digit for 14-digit IMEI body", () => {
    const res = validateImei("49015420323751");
    expect(res.status).toBe("incomplete_14");
    expect(res.expectedCheckDigit).toBe("8");
    expect(res.suggestedImei15).toBe("490154203237518");
  });

  it("accepts 16-digit IMEISV and flags letters or short numbers", () => {
    expect(validateImei("4901542032375101").status).toBe("imeisv");
    expect(validateImei("49015420323").status).toBe("invalid_format");
    expect(validateImei("49015420323751A").status).toBe("invalid_format");
    expect(validateImei("49015420323751A").tone).toBe("error");
  });

  it("detects duplicate IMEI across formatted, Bengali, and IMEISV records while respecting excludeJobId", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1001",
        created_at: "2026-12-20T08:00:00.000Z",
        imei: "49-015420-323751-8",
      }),
      makeJob({
        id: "MD-1002",
        created_at: "2026-12-28T08:00:00.000Z",
        imei: "৪৯০১৫৪২০৩২৩৭৫১৮",
      }),
      makeJob({
        id: "MD-1003",
        created_at: "2026-12-29T08:00:00.000Z",
        imei: "356938035643809",
      }),
    ];

    expect(normalizeImeiInput("৪৯-০১৫৪২০-৩২৩৭৫১-৮")).toBe("490154203237518");

    const dupes = findDuplicateImeiJobs(jobs, "490154203237518");
    expect(dupes.map((j) => j.id)).toEqual(["MD-1002", "MD-1001"]);

    const excluded = findDuplicateImeiJobs(jobs, "490154203237518", "MD-1002");
    expect(excluded.map((j) => j.id)).toEqual(["MD-1001"]);

    // Short / empty IMEI should never trigger false duplicates
    expect(findDuplicateImeiJobs(jobs, "490154")).toEqual([]);
    expect(findDuplicateImeiJobs(jobs, "")).toEqual([]);
  });
});

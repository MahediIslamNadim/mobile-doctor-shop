import { JobEvent, RepairJob } from "./types";
import { evaluateWarranty, WarrantyEvaluation } from "./warranty";

export interface ImeiValidationResult {
  raw: string;
  normalized: string;
  formatted: string;
  isEmpty: boolean;
  isValid: boolean;
  tac: string | null;
  serial: string | null;
  checkDigit: number | null;
  expectedCheckDigit: number | null;
  reason: string;
}

/**
 * Strips all non-digit characters from a raw IMEI input.
 */
export function normalizeImei(raw: string): string {
  return (raw || "").replace(/\D/g, "");
}

/**
 * Computes the ISO/IEC 7812 Luhn check digit for a 14-digit IMEI prefix.
 * Returns null if input is not exactly 14 ASCII digits.
 */
export function computeImeiLuhnCheckDigit(first14Digits: string): number | null {
  if (!/^\d{14}$/.test(first14Digits)) {
    return null;
  }
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    let digit = first14Digits.charCodeAt(i) - 48;
    // Double every second digit (1-indexed even positions -> 0-indexed odd positions)
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Formats a 15-digit IMEI into standard AA-BBBBBB-CCCCCC-D notation.
 */
export function formatImei(normalized15: string): string {
  if (!/^\d{15}$/.test(normalized15)) {
    return normalized15;
  }
  return `${normalized15.slice(0, 2)}-${normalized15.slice(2, 8)}-${normalized15.slice(8, 14)}-${normalized15.slice(14)}`;
}

/**
 * Validates an IMEI string using 15-digit length, repeated-digit rejection, and Luhn checksum.
 */
export function validateImei(raw: string): ImeiValidationResult {
  const normalized = normalizeImei(raw);
  if (!normalized) {
    return {
      raw,
      normalized: "",
      formatted: "",
      isEmpty: true,
      isValid: false,
      tac: null,
      serial: null,
      checkDigit: null,
      expectedCheckDigit: null,
      reason: "IMEI খালি আছে (ঐচ্ছিক / ডেড ফোনের ক্ষেত্রে ফাঁকা রাখা যাবে)",
    };
  }

  if (normalized.length !== 15) {
    return {
      raw,
      normalized,
      formatted: normalized,
      isEmpty: false,
      isValid: false,
      tac: null,
      serial: null,
      checkDigit: null,
      expectedCheckDigit: null,
      reason: `IMEI অবশ্যই ১৫ ডিজিটের হতে হবে (পাওয়া গেছে ${normalized.length} ডিজিট)`,
    };
  }

  if (/^(\d)\1{14}$/.test(normalized)) {
    return {
      raw,
      normalized,
      formatted: formatImei(normalized),
      isEmpty: false,
      isValid: false,
      tac: normalized.slice(0, 8),
      serial: normalized.slice(8, 14),
      checkDigit: Number(normalized[14]),
      expectedCheckDigit: null,
      reason: "সব ডিজিট একই হওয়ায় IMEI-টি অবৈধ (Placeholder IMEI)",
    };
  }

  const expected = computeImeiLuhnCheckDigit(normalized.slice(0, 14));
  const actual = Number(normalized[14]);
  const isValid = expected !== null && actual === expected;

  return {
    raw,
    normalized,
    formatted: formatImei(normalized),
    isEmpty: false,
    isValid,
    tac: normalized.slice(0, 8),
    serial: normalized.slice(8, 14),
    checkDigit: actual,
    expectedCheckDigit: expected,
    reason: isValid
      ? "বৈধ ১৫-ডিজিট IMEI (Luhn যাচাইকৃত)"
      : `IMEI চেক-ডিজিট ভুল (পাওয়া গেছে ${actual}, সঠিক ডিজিট হওয়ার কথা ${expected})`,
  };
}

/**
 * Normalizes shop seal codes for dispute-proof comparison (case & separator insensitive).
 */
export function normalizeSealCode(raw: string): string {
  return (raw || "").trim().toUpperCase().replace(/[\s\-_]/g, "");
}

export interface WarrantyClaimInspection {
  presentedSealCode?: string;
  sealIntact: boolean;
  presentedImei?: string;
  hasPhysicalDamage?: boolean;
  hasLiquidDamage?: boolean;
}

export type DisputeVerdict = "approved" | "review_required" | "rejected";

export interface WarrantyClaimDisputeReport {
  verdict: DisputeVerdict;
  warranty: WarrantyEvaluation;
  priorClaimCount: number;
  blockingReasons: string[];
  warnings: string[];
  summaryText: string;
}

/**
 * Evaluates a warranty claim against delivery-locked dates, physical seal integrity,
 * IMEI match, damage exclusions, unpaid dues, and prior claim history.
 */
export function evaluateWarrantyClaimDispute(
  job: RepairJob,
  jobEvents: JobEvent[] = [],
  inspection: WarrantyClaimInspection,
  referenceDate: Date | string = new Date()
): WarrantyClaimDisputeReport {
  const warranty = evaluateWarranty(job, referenceDate);
  const blockingReasons: string[] = [];
  const warnings: string[] = [];

  const priorClaimCount = jobEvents.filter((ev) => ev.type === "warranty_claim").length;

  if (job.status === "Returned") {
    blockingReasons.push("জবটি রিটার্ন (Returned) অবস্থায় রয়েছে — ওয়ারেন্টি প্রযোজ্য নয়");
  }

  if (warranty.state === "no_warranty") {
    blockingReasons.push(warranty.verdictText);
  } else if (warranty.state === "not_delivered") {
    blockingReasons.push("ফোনটি এখনো ডেলিভারি হয়নি — ওয়ারেন্টি ক্লেইম চালু করা যাবে না");
  } else if (warranty.state === "expired") {
    blockingReasons.push(warranty.verdictText);
  }

  if (!inspection.sealIntact) {
    blockingReasons.push("ভেতরের সিল স্টিকার ছেঁড়া বা নষ্ট — শর্ত অনুযায়ী ওয়ারেন্টি বাতিল");
  }

  const expectedSeal = normalizeSealCode(job.seal_code || job.id);
  const presentedSeal = normalizeSealCode(inspection.presentedSealCode || "");
  if (expectedSeal && presentedSeal && expectedSeal !== presentedSeal) {
    blockingReasons.push(
      `সিল কোড মেলেনি (রেকর্ড: ${job.seal_code || job.id}, উপস্থাপিত: ${inspection.presentedSealCode})`
    );
  } else if (expectedSeal && !presentedSeal) {
    warnings.push("উপস্থাপিত সিল কোড যাচাই করা হয়নি — ফিজিক্যাল স্টিকার মিলিয়ে নিন");
  }

  const recordedImei = normalizeImei(job.imei);
  const presentedImei = normalizeImei(inspection.presentedImei || "");
  if (recordedImei && presentedImei && recordedImei !== presentedImei) {
    blockingReasons.push("উপস্থাপিত ফোনের IMEI রেকর্ডের সাথে মেলেনি — ভিন্ন ডিভাইস হতে পারে");
  }

  if (inspection.hasPhysicalDamage) {
    blockingReasons.push("ফিজিক্যাল ড্যামেজ বা ভাঙা পাওয়া গেছে — ওয়ারেন্টি বাতিল");
  }

  if (inspection.hasLiquidDamage) {
    blockingReasons.push("পানি বা লিকুইড ড্যামেজের চিহ্ন পাওয়া গেছে — ওয়ারেন্টি বাতিল");
  }

  if (job.due_amount > 0) {
    warnings.push(`এই জবে এখনো বাকি রয়েছে (৳${job.due_amount}) — ক্লেইমের আগে হিসাব যাচাই করুন`);
  }

  if (priorClaimCount >= 1) {
    warnings.push(`এই জবে আগেও ${priorClaimCount} বার ওয়ারেন্টি ক্লেইম করা হয়েছে`);
  }

  let verdict: DisputeVerdict = "approved";
  if (blockingReasons.length > 0) {
    verdict = "rejected";
  } else if (warnings.length > 0) {
    verdict = "review_required";
  }

  const summaryText =
    verdict === "approved"
      ? "ওয়ারেন্টি ক্লেইম অনুমোদনযোগ্য — সব যাচাই (তারিখ, সিল, IMEI, কন্ডিশন) সঠিক আছে।"
      : verdict === "review_required"
        ? `সতর্কতা সহ রিভিউ প্রয়োজন (${warnings.length}টি সতর্কতা)।`
        : `ওয়ারেন্টি ক্লেইম বাতিলযোগ্য (${blockingReasons.length}টি কারণ পাওয়া গেছে)।`;

  return {
    verdict,
    warranty,
    priorClaimCount,
    blockingReasons,
    warnings,
    summaryText,
  };
}

/**
 * Finds other repair jobs sharing the same normalized IMEI (sorted newest-first)
 * to surface repeat repairs or cross-customer/B2B device returns.
 */
export function findDuplicateDeviceJobs(
  jobs: RepairJob[],
  targetImei: string,
  excludeJobId?: string
): RepairJob[] {
  const normalizedTarget = normalizeImei(targetImei);
  if (normalizedTarget.length < 8) {
    return [];
  }

  return jobs
    .filter((job) => {
      if (excludeJobId && job.id === excludeJobId) {
        return false;
      }
      return normalizeImei(job.imei) === normalizedTarget;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

import { extractAsciiDigits, normalizeBengaliDigits } from "./textNormalize";
import type { RepairJob } from "./types";

export type ImeiValidationStatus =
  | "empty"
  | "valid"
  | "imeisv"
  | "incomplete_14"
  | "invalid_checksum"
  | "invalid_format";

export type ImeiValidationTone = "neutral" | "valid" | "warning" | "error";

export interface ImeiValidationResult {
  status: ImeiValidationStatus;
  normalized: string;
  expectedCheckDigit: string | null;
  suggestedImei15: string | null;
  labelBn: string;
  tone: ImeiValidationTone;
}

/**
 * Strips whitespace/separators and converts Bengali digits (০-৯) to ASCII digits.
 */
export function normalizeImeiInput(raw: string | null | undefined): string {
  return extractAsciiDigits(raw);
}

/**
 * Computes the ISO/IEC 7812 (GSMA) Luhn check digit for a 14-digit IMEI body (TAC + SNR).
 */
export function computeLuhnCheckDigit(digits14: string): string | null {
  if (!/^\d{14}$/.test(digits14)) return null;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let digit = Number(digits14[i]);
    // 0-indexed odd positions (2nd, 4th, ..., 14th digits) are doubled in 15-digit IMEI Luhn
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  const check = (10 - (sum % 10)) % 10;
  return String(check);
}

/**
 * Returns true if the string is a 15-digit IMEI that satisfies the Luhn checksum.
 */
export function isValidLuhn15(digits15: string): boolean {
  if (!/^\d{15}$/.test(digits15)) return false;
  const expected = computeLuhnCheckDigit(digits15.slice(0, 14));
  return expected !== null && digits15[14] === expected;
}

/**
 * Validates an optional IMEI input (supports Bengali numerals, dashes, and spaces).
 * Non-blocking: empty input is always valid because dead/unreadable phones may omit IMEI.
 */
export function validateImei(
  raw: string | null | undefined
): ImeiValidationResult {
  const trimmed = normalizeBengaliDigits(raw).trim();
  if (!trimmed) {
    return {
      status: "empty",
      normalized: "",
      expectedCheckDigit: null,
      suggestedImei15: null,
      labelBn: "",
      tone: "neutral",
    };
  }

  // Detect unexpected alphabetic characters (only digits, spaces, hyphens, slashes allowed)
  if (/[^0-9\s\-/]/.test(trimmed)) {
    return {
      status: "invalid_format",
      normalized: extractAsciiDigits(trimmed),
      expectedCheckDigit: null,
      suggestedImei15: null,
      labelBn: "IMEI-তে শুধু সংখ্যা (০–৯) থাকতে হবে",
      tone: "error",
    };
  }

  const digits = extractAsciiDigits(trimmed);

  if (digits.length === 15) {
    const expected = computeLuhnCheckDigit(digits.slice(0, 14));
    if (expected !== null && digits[14] === expected) {
      return {
        status: "valid",
        normalized: digits,
        expectedCheckDigit: expected,
        suggestedImei15: digits,
        labelBn: "বৈধ ১৫-ডিজিট IMEI (Luhn OK)",
        tone: "valid",
      };
    }
    const suggested = expected !== null ? `${digits.slice(0, 14)}${expected}` : null;
    return {
      status: "invalid_checksum",
      normalized: digits,
      expectedCheckDigit: expected,
      suggestedImei15: suggested,
      labelBn: `IMEI চেকসাম মেলেনি — শেষ ডিজিট সম্ভবত ${expected ?? "?"} হবে`,
      tone: "warning",
    };
  }

  if (digits.length === 14) {
    const expected = computeLuhnCheckDigit(digits);
    const suggested = expected !== null ? `${digits}${expected}` : null;
    return {
      status: "incomplete_14",
      normalized: digits,
      expectedCheckDigit: expected,
      suggestedImei15: suggested,
      labelBn: `১৪ ডিজিট পাওয়া গেছে — ১৫তম চেক-ডিজিট: ${expected ?? "?"}`,
      tone: "warning",
    };
  }

  if (digits.length === 16) {
    return {
      status: "imeisv",
      normalized: digits,
      expectedCheckDigit: null,
      suggestedImei15: null,
      labelBn: "১৬-ডিজিট IMEISV ফরম্যাট",
      tone: "valid",
    };
  }

  return {
    status: "invalid_format",
    normalized: digits,
    expectedCheckDigit: null,
    suggestedImei15: null,
    labelBn: `১৫ ডিজিট প্রয়োজন (বর্তমানে ${digits.length} ডিজিট)`,
    tone: "warning",
  };
}

/**
 * Finds prior repair jobs sharing the same hardware device IMEI (comparing the
 * canonical 14-digit TAC+SNR prefix so 14-digit, 15-digit IMEI, and 16-digit IMEISV match).
 */
export function findDuplicateImeiJobs(
  jobs: RepairJob[],
  rawImei: string | null | undefined,
  excludeJobId?: string
): RepairJob[] {
  const digits = normalizeImeiInput(rawImei);
  if (digits.length < 14 || digits.length > 16) return [];

  const targetCore = digits.slice(0, 14);
  return jobs
    .filter((job) => {
      if (excludeJobId && job.id === excludeJobId) return false;
      const existing = normalizeImeiInput(job.imei);
      if (existing.length < 14 || existing.length > 16) return false;
      return existing.slice(0, 14) === targetCore;
    })
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

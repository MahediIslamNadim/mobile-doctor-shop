import {
  addDaysToDateKey,
  diffCalendarDays,
  formatBDT,
  normalizePhoneDigits,
  toShopDateKey,
  toWhatsAppNumber,
} from "./format";
import { extractAsciiDigits, normalizeSearchText } from "./textNormalize";
import { RepairJob, ShopSettings } from "./types";

export type WarrantyState =
  | "valid"
  | "expired"
  | "not_delivered"
  | "no_warranty";

export interface WarrantyEvaluation {
  state: WarrantyState;
  deliveredDate: string | null;
  expiryDate: string | null;
  daysElapsed: number | null;
  daysRemaining: number | null; // >= 0 when valid, < 0 when expired
  daysExpiredAgo: number | null; // positive integer when expired
  verdictText: string;
  shortBadge: string;
}

/**
 * Computes delivery-locked warranty status strictly from delivered_at.
 * Intake date (created_at) is NEVER used to start the warranty countdown.
 */
export function evaluateWarranty(
  job: Pick<RepairJob, "delivered_at" | "warranty_days" | "status">,
  referenceDate: Date | string = new Date()
): WarrantyEvaluation {
  const today = toShopDateKey(referenceDate);

  if (!job.warranty_days || job.warranty_days <= 0) {
    return {
      state: "no_warranty",
      deliveredDate: job.delivered_at ? toShopDateKey(job.delivered_at) : null,
      expiryDate: null,
      daysElapsed: job.delivered_at
        ? Math.max(0, diffCalendarDays(toShopDateKey(job.delivered_at), today))
        : null,
      daysRemaining: null,
      daysExpiredAgo: null,
      verdictText: "এই জবে কোনো ওয়ারেন্টি নেই (0 দিন / No Warranty)",
      shortBadge: "ওয়ারেন্টি নেই",
    };
  }

  if (!job.delivered_at) {
    return {
      state: "not_delivered",
      deliveredDate: null,
      expiryDate: null,
      daysElapsed: null,
      daysRemaining: job.warranty_days,
      daysExpiredAgo: null,
      verdictText: `এখনো ডেলিভারি হয়নি — ডেলিভারির তারিখ থেকে ${job.warranty_days} দিনের ওয়ারেন্টি শুরু হবে`,
      shortBadge: `ডেলিভারির অপেক্ষায় (${job.warranty_days} দিন)`,
    };
  }

  const deliveredDate = toShopDateKey(job.delivered_at);
  const expiryDate = addDaysToDateKey(deliveredDate, job.warranty_days);
  const rawElapsed = diffCalendarDays(deliveredDate, today);
  const daysElapsed = Math.max(0, rawElapsed);
  const daysRemaining = diffCalendarDays(today, expiryDate);

  if (daysRemaining >= 0) {
    const verdictText =
      daysRemaining === 0
        ? `ওয়ারেন্টি বৈধ — আজই শেষ দিন (ডেলিভারি: ${deliveredDate}, ${daysElapsed} দিন আগে)`
        : `ওয়ারেন্টি বৈধ — আর ${daysRemaining} দিন বাকি (ডেলিভারি: ${deliveredDate}, ${daysElapsed} দিন আগে)`;
    return {
      state: "valid",
      deliveredDate,
      expiryDate,
      daysElapsed,
      daysRemaining,
      daysExpiredAgo: null,
      verdictText,
      shortBadge: daysRemaining === 0 ? "আজ শেষ দিন" : `বৈধ (${daysRemaining} দিন বাকি)`,
    };
  }

  const daysExpiredAgo = Math.abs(daysRemaining);
  return {
    state: "expired",
    deliveredDate,
    expiryDate,
    daysElapsed,
    daysRemaining,
    daysExpiredAgo,
    verdictText: `মেয়াদ শেষ — ${daysExpiredAgo} দিন আগেই মেয়াদ শেষ (ডেলিভারি: ${deliveredDate}, ${daysElapsed} দিন আগে)`,
    shortBadge: `মেয়াদ শেষ (${daysExpiredAgo} দিন আগে)`,
  };
}

/**
 * Computes ISO warranty expiry timestamp from a delivered_at timestamp and warranty_days.
 */
export function computeWarrantyExpiresAt(
  deliveredAtIso: string | null,
  warrantyDays: number
): string | null {
  if (!deliveredAtIso || warrantyDays <= 0) return null;
  const dateKey = toShopDateKey(deliveredAtIso);
  if (!dateKey) return null;
  const expiryKey = addDaysToDateKey(dateKey, warrantyDays);
  if (!expiryKey) return null;
  // Store end-of-day Asia/Dhaka (+06:00) for clarity
  return `${expiryKey}T23:59:59+06:00`;
}

export interface JobMatchResult {
  job: RepairJob;
  score: number;
  reasons: string[];
}

/**
 * Smart multi-layer search matching:
 * job_id, seal_code, imei, customer_phone (including last 4 digits), customer_name, device_model, problem.
 */
export function matchJobQuery(job: RepairJob, rawQuery: string): JobMatchResult | null {
  const q = normalizeSearchText(rawQuery);
  if (!q) {
    return { job, score: 0, reasons: [] };
  }

  const qCompact = q.replace(/[\s\-_]/g, "");
  const qDigits = extractAsciiDigits(rawQuery);
  const phoneDigits = normalizePhoneDigits(job.customer_phone);
  const rawPhoneDigits = extractAsciiDigits(job.customer_phone);
  const last4 = phoneDigits.slice(-4);
  const idLower = job.id.toLowerCase();
  const idCompact = idLower.replace(/[\s\-_]/g, "");
  const sealLower = (job.seal_code || "").toLowerCase();
  const sealCompact = sealLower.replace(/[\s\-_]/g, "");
  const imeiLower = (job.imei || "").toLowerCase();
  const nameLower = job.customer_name.toLowerCase();
  const modelLower = job.device_model.toLowerCase();
  const problemLower = job.problem.toLowerCase();
  const markLower = (job.device_color_mark || "").toLowerCase();

  let score = 0;
  const reasons: string[] = [];

  if (sealLower && (sealLower === q || (qCompact && sealCompact === qCompact))) {
    score += 100;
    reasons.push("সিল কোড (Exact)");
  } else if (sealLower && (sealLower.includes(q) || (qCompact && sealCompact.includes(qCompact)))) {
    score += 70;
    reasons.push("সিল কোড");
  }

  if (idLower === q || (qCompact && idCompact === qCompact) || (qDigits.length >= 3 && idLower.endsWith(qDigits))) {
    score += 95;
    reasons.push("Job ID");
  } else if (idLower.includes(q) || (qCompact && idCompact.includes(qCompact))) {
    score += 65;
    reasons.push("Job ID");
  }

  if (qDigits.length === 4 && last4 === qDigits) {
    score += 90;
    reasons.push("ফোনের শেষ ৪ ডিজিট");
  } else if (qDigits.length >= 3 && (phoneDigits.includes(qDigits) || rawPhoneDigits.includes(qDigits))) {
    score += 75;
    reasons.push("ফোন নম্বর");
  } else if (job.customer_phone.toLowerCase().includes(q)) {
    score += 60;
    reasons.push("ফোন নম্বর");
  }

  if (imeiLower) {
    if (imeiLower === q || (qDigits.length >= 4 && imeiLower.endsWith(qDigits))) {
      score += 88;
      reasons.push("IMEI");
    } else if (imeiLower.includes(q)) {
      score += 60;
      reasons.push("IMEI");
    }
  }

  if (nameLower.includes(q)) {
    score += 50;
    reasons.push("কাস্টমার নাম");
  }

  if (modelLower.includes(q)) {
    score += 45;
    reasons.push("মডেল");
  }

  if (problemLower.includes(q) || markLower.includes(q)) {
    score += 20;
    reasons.push("সমস্যা/মার্ক");
  }

  if (score === 0) return null;
  return { job, score, reasons };
}

export function searchJobs(jobs: RepairJob[], rawQuery: string): JobMatchResult[] {
  const results: JobMatchResult[] = [];
  for (const job of jobs) {
    const match = matchJobQuery(job, rawQuery);
    if (match) results.push(match);
  }
  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.job.created_at.localeCompare(a.job.created_at);
  });
}

/**
 * Generates timestamped plain-text Bengali/English receipt for WhatsApp, SMS, or copy.
 */
export function buildReceiptText(job: RepairJob, settings: ShopSettings): string {
  const evaluation = evaluateWarranty(job);
  const lines = [
    `*${settings.shop_name}*`,
    `${settings.shop_location}`,
    settings.shop_phone ? `ফোন: ${settings.shop_phone}` : "",
    "----------------------------",
    `Job ID: ${job.id}`,
    `Seal Code: ${job.seal_code || job.id}`,
    `কাস্টমার: ${job.customer_name} (${job.customer_type})`,
    `ফোন: ${job.customer_phone}`,
    `মডেল: ${job.device_model}`,
    `সমস্যা: ${job.problem}`,
    `IMEI: ${job.imei ? job.imei : "প্রযোজ্য নয় / পড়া যায়নি"}`,
    job.device_color_mark ? `ফিজিক্যাল মার্ক: ${job.device_color_mark}` : "",
    "----------------------------",
    `স্ট্যাটাস: ${job.status}`,
    `জমা তারিখ: ${toShopDateKey(job.created_at)}`,
    evaluation.deliveredDate
      ? `ডেলিভারি তারিখ: ${evaluation.deliveredDate}`
      : "ডেলিভারি তারিখ: এখনো ডেলিভারি হয়নি",
    `ওয়ারেন্টি: ${
      job.warranty_days > 0
        ? `${job.warranty_days} দিন${
            evaluation.expiryDate ? ` (মেয়াদ: ${evaluation.expiryDate})` : " (ডেলিভারি থেকে শুরু)"
          }`
        : "নেই"
    }`,
    "----------------------------",
    `মোট বিল: ${formatBDT(job.service_charge)}`,
    `জমা: ${formatBDT(job.paid_amount)}`,
    job.due_amount > 0 ? `বাকি (Due): ${formatBDT(job.due_amount)}` : "বাকি: ৳0 (পরিশোধিত)",
    "----------------------------",
    `শর্তাবলি: ${job.warranty_condition || settings.default_warranty_condition}`,
    "ভেতরের Seal Code/স্টিকার ছেঁড়া বা নষ্ট হলে ওয়ারেন্টি বাতিল।",
    "ধন্যবাদ — Mobile Doctor",
  ];
  return lines.filter(Boolean).join("\n");
}

export function buildWhatsAppUrl(job: RepairJob, settings: ShopSettings): string {
  const number = toWhatsAppNumber(job.customer_phone);
  const text = buildReceiptText(job, settings).replace(/\*/g, "");
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export function buildSmsUrl(job: RepairJob, settings: ShopSettings): string {
  const number = normalizePhoneDigits(job.customer_phone);
  const text = buildReceiptText(job, settings).replace(/\*/g, "");
  return `sms:${number}?body=${encodeURIComponent(text)}`;
}

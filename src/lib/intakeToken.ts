import { extractAsciiDigits } from "./textNormalize";
import { toShopDateKey } from "./format";
import { RepairJob, ShopSettings } from "./types";

export interface IntakeChecklistFlags {
  simTrayRemoved: boolean;
  backCoverOrCase: boolean;
  deadOrNoPowerRisk: boolean;
  screenCrackNoted: boolean;
}

export const DEFAULT_INTAKE_CHECKLIST: IntakeChecklistFlags = {
  simTrayRemoved: true,
  backCoverOrCase: true,
  deadOrNoPowerRisk: false,
  screenCrackNoted: false,
};

export const INTAKE_CHECKLIST_LABELS: Record<
  keyof IntakeChecklistFlags,
  string
> = {
  simTrayRemoved: "সিম ও মেমোরি কার্ড খুলে ফেরত দেওয়া হয়েছে",
  backCoverOrCase: "ব্যাক কভার / পাউচ গ্রাহকের কাছে রয়েছে",
  deadOrNoPowerRisk: "ডেড/পানি-লাগা/IC কাজে ডেটা বা ফুল-ডেড ঝুঁকি জানানো হয়েছে",
  screenCrackNoted: "ডিসপ্লে ফাটা / বডি দাগ জমার সময় নোট করা হয়েছে",
};

export const STANDARD_INTAKE_TERMS: string[] = [
  "ডেলিভারির সময় এই জমা টোকেন বা নিবন্ধিত ফোন নম্বর দেখানো বাধ্যতামূলক।",
  "রিপেয়ারের আগে গুরুত্বপূর্ণ ডেটা ব্যাকআপের দায়িত্ব গ্রাহকের।",
  "সিম কার্ড, মেমোরি কার্ড ও কভার জমার সময় খুলে ফেরত নিন।",
  "কাজ শেষ হওয়ার ৩০ দিনের মধ্যে ফোন সংগ্রহ না করলে দোকান দায়ী থাকবে না।",
];

export interface IntakeTokenModel {
  tokenNumber: string;
  sealCode: string;
  intakeDate: string;
  estimatedBill: number;
  advancePaid: number;
  estimatedDue: number;
  physicalMark: string;
  imei: string;
  activeCheckItems: string[];
  terms: string[];
  isHighRiskJob: boolean;
}

export type IntakeShopContact = Pick<
  ShopSettings,
  "shop_name" | "shop_location" | "shop_phone"
>;

const HIGH_RISK_PATTERN =
  /(dead|water|liquid|short|ic\b|cpu|emmc|ufs|boot|reball|power\s*ic|পানি|ডেড|মৃত|আইসি)/i;

const SCREEN_OR_DAMAGE_PATTERN =
  /(display|touch|glass|lcd|oled|screen|crack|broken|bent|ভাঙা|ফাটা|ডিসপ্লে|টাচ)/i;

/**
 * Infers sensible default intake checklist flags from the job's reported problem and physical marks.
 */
export function inferDefaultIntakeChecklist(
  job: Pick<RepairJob, "problem" | "device_color_mark" | "notes">
): IntakeChecklistFlags {
  const combinedProblem = `${job.problem || ""} ${job.notes || ""}`;
  const hasHighRisk = HIGH_RISK_PATTERN.test(combinedProblem);
  const hasScreenOrMark =
    Boolean(job.device_color_mark?.trim()) ||
    SCREEN_OR_DAMAGE_PATTERN.test(combinedProblem);

  return {
    simTrayRemoved: true,
    backCoverOrCase: true,
    deadOrNoPowerRisk: hasHighRisk,
    screenCrackNoted: hasScreenOrMark,
  };
}

/**
 * Builds the structured data model for a 58mm/80mm thermal Customer Drop-Off / Intake Token slip.
 */
export function buildIntakeTokenModel(
  job: RepairJob,
  checklist?: Partial<IntakeChecklistFlags>
): IntakeTokenModel {
  const defaults = inferDefaultIntakeChecklist(job);
  const merged: IntakeChecklistFlags = {
    ...defaults,
    ...(checklist || {}),
  };

  const activeCheckItems = (
    Object.keys(INTAKE_CHECKLIST_LABELS) as Array<keyof IntakeChecklistFlags>
  )
    .filter((key) => merged[key])
    .map((key) => INTAKE_CHECKLIST_LABELS[key]);

  const estimatedBill = Math.max(0, Math.round(Number(job.service_charge) || 0));
  const advancePaid = Math.max(0, Math.round(Number(job.paid_amount) || 0));
  const estimatedDue = Math.max(0, estimatedBill - advancePaid);

  const isHighRiskJob =
    merged.deadOrNoPowerRisk ||
    HIGH_RISK_PATTERN.test(`${job.problem || ""} ${job.notes || ""}`);

  return {
    tokenNumber: job.id,
    sealCode: job.seal_code?.trim() || job.id,
    intakeDate: toShopDateKey(job.created_at),
    estimatedBill,
    advancePaid,
    estimatedDue,
    physicalMark: job.device_color_mark?.trim() || "উল্লেখ নেই",
    imei: job.imei?.trim() || "নেই / ডেড ফোন",
    activeCheckItems,
    terms: STANDARD_INTAKE_TERMS,
    isHighRiskJob,
  };
}

function formatTaka(amount: number): string {
  return `৳${Math.max(0, Math.round(amount || 0)).toLocaleString("en-US")}`;
}

function normalizePhoneForWa(rawPhone: string): string {
  const digits = extractAsciiDigits(rawPhone);
  if (digits.length === 11 && digits.startsWith("01")) return `88${digits}`;
  if (digits.length === 13 && digits.startsWith("8801")) return digits;
  if (digits.length === 10 && digits.startsWith("1")) return `880${digits}`;
  return digits;
}

/**
 * Builds a Bengali drop-off confirmation message for WhatsApp when a customer leaves a device.
 */
export function buildIntakeWhatsAppMessage(
  job: RepairJob,
  settings: IntakeShopContact,
  checklist?: Partial<IntakeChecklistFlags>
): string {
  const token = buildIntakeTokenModel(job, checklist);
  const shopName = settings.shop_name?.trim() || "Mobile Doctor";
  const shopLocation = settings.shop_location?.trim() || "";
  const shopPhone = settings.shop_phone?.trim() || "";
  const locationPart = shopLocation ? ` (${shopLocation})` : "";

  const lines = [
    `আসসালামু আলাইকুম ${job.customer_name || "সম্মানিত গ্রাহক"},`,
    `${shopName}${locationPart}-এ আপনার ফোন রিপেয়ারের জন্য জমা নেওয়া হয়েছে:`,
    `• জমা টোকেন / Job ID: ${token.tokenNumber} | Seal: ${token.sealCode}`,
    `• জমা তারিখ: ${token.intakeDate}`,
    `• মডেল: ${job.device_model} (${job.problem})`,
    `• ফিজিক্যাল নোট: ${token.physicalMark}`,
    `• আনুমানিক বিল: ${formatTaka(token.estimatedBill)} | অগ্রিম জমা: ${formatTaka(token.advancePaid)} | বাকি: ${formatTaka(token.estimatedDue)}`,
  ];

  if (token.isHighRiskJob) {
    lines.push(
      `• সতর্কতা: ডেড/IC/পানি-লাগা ফোনে ডেটা বা রিস্ক কন্ডিশন জানিয়ে জমা নেওয়া হয়েছে।`
    );
  }

  lines.push(
    `ডেলিভারির সময় এই টোকেন নম্বর (${token.tokenNumber}) দেখাবেন।`,
    shopPhone ? `ধন্যবাদ — ${shopName} (${shopPhone})` : `ধন্যবাদ — ${shopName}`
  );

  return lines.join("\n");
}

/**
 * Builds a direct WhatsApp URL with the pre-filled Bengali intake confirmation message.
 */
export function buildIntakeWhatsAppUrl(
  job: RepairJob,
  settings: IntakeShopContact,
  checklist?: Partial<IntakeChecklistFlags>
): string {
  const text = buildIntakeWhatsAppMessage(job, settings, checklist);
  const phone = normalizePhoneForWa(job.customer_phone);
  if (phone.length >= 10) {
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

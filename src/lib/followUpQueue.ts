import { extractAsciiDigits, normalizeBengaliDigits } from "./textNormalize";
import { RepairJob, ShopSettings } from "./types";

export type FollowUpCategory =
  | "UNCLAIMED_STALE"
  | "READY_PICKUP"
  | "WARRANTY_EXPIRING"
  | "RETURNED_PICKUP";

export type FollowUpPriority = "HIGH" | "MEDIUM" | "LOW";

export type FollowUpFilterTab = "ALL" | FollowUpCategory;

export interface FollowUpItem {
  job: RepairJob;
  category: FollowUpCategory;
  priority: FollowUpPriority;
  daysMetric: number;
  reasonLabel: string;
  whatsappMessage: string;
  whatsappUrl: string | null;
  telHref: string | null;
}

export interface FollowUpQueueSummary {
  totalCount: number;
  unclaimedStaleCount: number;
  readyPickupCount: number;
  warrantyExpiringCount: number;
  returnedPickupCount: number;
  totalPendingDueOnReady: number;
  items: FollowUpItem[];
}

export interface FollowUpQueueOptions {
  now?: Date;
  staleDaysThreshold?: number;
  warrantyWindowDays?: number;
  returnedLookbackDays?: number;
}

export type FollowUpShopContact = Pick<
  ShopSettings,
  "shop_name" | "shop_location" | "shop_phone"
>;

const DAY_MS = 24 * 60 * 60 * 1000;

const PRIORITY_RANK: Record<FollowUpPriority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

const CATEGORY_RANK: Record<FollowUpCategory, number> = {
  UNCLAIMED_STALE: 0,
  READY_PICKUP: 1,
  WARRANTY_EXPIRING: 2,
  RETURNED_PICKUP: 3,
};

/**
 * Normalizes Bangladeshi mobile numbers into international WhatsApp digits (8801XXXXXXXXX).
 * Returns null if the input does not contain a plausible mobile number.
 */
export function normalizeBangladeshPhone(rawPhone: string): string | null {
  const digits = extractAsciiDigits(rawPhone);
  if (!digits) return null;

  if (digits.length === 11 && digits.startsWith("01")) {
    return `88${digits}`;
  }
  if (digits.length === 13 && digits.startsWith("8801")) {
    return digits;
  }
  if (digits.length === 10 && digits.startsWith("1")) {
    return `880${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

function buildTelHref(rawPhone: string): string | null {
  const cleaned = normalizeBengaliDigits(rawPhone).replace(/[^\d+]/g, "");
  const digitCount = extractAsciiDigits(cleaned).length;
  if (digitCount < 8) return null;
  return `tel:${cleaned}`;
}

function formatTakaPlain(amount: number): string {
  const rounded = Math.max(0, Math.round(amount || 0));
  return `৳${rounded.toLocaleString("en-US")}`;
}

/**
 * Builds a polite, ready-to-send Bengali WhatsApp follow-up message tailored to the queue category.
 */
export function buildFollowUpWhatsAppMessage(
  job: RepairJob,
  category: FollowUpCategory,
  daysMetric: number,
  settings: FollowUpShopContact
): string {
  const customerName = job.customer_name?.trim() || "সম্মানিত গ্রাহক";
  const shopName = settings.shop_name?.trim() || "Mobile Doctor";
  const shopLocation = settings.shop_location?.trim() || "";
  const shopPhone = settings.shop_phone?.trim() || "";
  const dueLine =
    job.due_amount > 0
      ? `\n• বাকি বিল: ${formatTakaPlain(job.due_amount)} (মোট: ${formatTakaPlain(job.service_charge)})`
      : "\n• বিল: পরিশোধিত";
  const footer = shopPhone
    ? `ধন্যবাদ — ${shopName} (${shopPhone})`
    : `ধন্যবাদ — ${shopName}`;
  const locationPart = shopLocation ? ` (${shopLocation})` : "";

  if (category === "UNCLAIMED_STALE") {
    return `আসসালামু আলাইকুম ${customerName},\n${shopName}${locationPart} থেকে জানাচ্ছি যে আপনার ${job.device_model} (Job: ${job.id}) ফোনটি ${daysMetric} দিন ধরে রিপেয়ার শেষে দোকানে প্রস্তুত রয়েছে।${dueLine}\nঅনুগ্রহ করে সুবিধামতো দোকান থেকে ফোনটি সংগ্রহ করে নিন।\n${footer}`;
  }

  if (category === "READY_PICKUP") {
    return `আসসালামু আলাইকুম ${customerName},\n${shopName}${locationPart} থেকে জানাচ্ছি যে আপনার ${job.device_model} (${job.problem}) ফোনটি রিপেয়ার সম্পন্ন হয়ে ডেলিভারির জন্য প্রস্তুত আছে।\n• Job ID: ${job.id}${dueLine}\nদোকান থেকে এসে সংগ্রহ করতে পারেন।\n${footer}`;
  }

  if (category === "WARRANTY_EXPIRING") {
    const dayText =
      daysMetric <= 0 ? "আজ শেষ হচ্ছে" : `আর ${daysMetric} দিন বাকি আছে`;
    return `আসসালামু আলাইকুম ${customerName},\n${shopName}${locationPart} থেকে আপনার ${job.device_model} (Job: ${job.id}, Seal: ${job.seal_code || job.id}) ফোনের ${job.warranty_days} দিনের সার্ভিস ওয়ারেন্টি ${dayText}।\nফোনটি ঠিকমতো চলছে তো? কোনো সমস্যা মনে হলে ওয়ারেন্টি মেয়াদ শেষ হওয়ার আগেই দোকানে দেখিয়ে নিতে পারেন।\n${footer}`;
  }

  return `আসসালামু আলাইকুম ${customerName},\n${shopName}${locationPart} থেকে জানাচ্ছি যে আপনার ${job.device_model} (Job: ${job.id}) ফোনটি রিটার্ন হিসেবে দোকানে সংরক্ষিত আছে। অনুগ্রহ করে দোকান থেকে সংগ্রহ করে নিন।\n${footer}`;
}

function parseTimestamp(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Computes the prioritized daily customer pickup, unclaimed-device, and expiring-warranty follow-up queue.
 */
export function computeFollowUpQueue(
  jobs: RepairJob[],
  settings: FollowUpShopContact,
  options: FollowUpQueueOptions = {}
): FollowUpQueueSummary {
  const nowMs = (options.now ?? new Date()).getTime();
  const staleDaysThreshold = options.staleDaysThreshold ?? 7;
  const warrantyWindowDays = options.warrantyWindowDays ?? 7;
  const returnedLookbackDays = options.returnedLookbackDays ?? 7;

  const items: FollowUpItem[] = [];
  let unclaimedStaleCount = 0;
  let readyPickupCount = 0;
  let warrantyExpiringCount = 0;
  let returnedPickupCount = 0;
  let totalPendingDueOnReady = 0;

  for (const job of jobs) {
    let category: FollowUpCategory | null = null;
    let priority: FollowUpPriority = "LOW";
    let daysMetric = 0;
    let reasonLabel = "";

    if (job.status === "Ready") {
      const createdMs = parseTimestamp(job.created_at) ?? nowMs;
      const elapsedDays = Math.max(0, Math.floor((nowMs - createdMs) / DAY_MS));
      daysMetric = elapsedDays;
      totalPendingDueOnReady += Math.max(0, Number(job.due_amount) || 0);

      if (elapsedDays >= staleDaysThreshold) {
        category = "UNCLAIMED_STALE";
        priority = "HIGH";
        reasonLabel = `অদাবীকৃত (${elapsedDays} দিন)`;
        unclaimedStaleCount += 1;
      } else {
        category = "READY_PICKUP";
        priority = job.due_amount > 0 || elapsedDays >= 3 ? "HIGH" : "MEDIUM";
        reasonLabel =
          elapsedDays === 0
            ? "আজ রেডি হয়েছে"
            : `রেডি (${elapsedDays} দিন অপেক্ষমাণ)`;
        readyPickupCount += 1;
      }
    } else if (
      job.status === "Delivered" &&
      job.warranty_days > 0 &&
      job.warranty_expires_at
    ) {
      const expiresMs = parseTimestamp(job.warranty_expires_at);
      if (expiresMs !== null) {
        const diffMs = expiresMs - nowMs;
        const remainingDays = Math.ceil(diffMs / DAY_MS);
        if (remainingDays >= 0 && remainingDays <= warrantyWindowDays) {
          category = "WARRANTY_EXPIRING";
          priority = remainingDays <= 2 ? "MEDIUM" : "LOW";
          daysMetric = remainingDays;
          reasonLabel =
            remainingDays === 0
              ? "ওয়ারেন্টি আজ শেষ"
              : `ওয়ারেন্টি ${remainingDays} দিনে শেষ`;
          warrantyExpiringCount += 1;
        }
      }
    } else if (job.status === "Returned") {
      const createdMs = parseTimestamp(job.created_at);
      if (createdMs !== null) {
        const elapsedDays = Math.max(
          0,
          Math.floor((nowMs - createdMs) / DAY_MS)
        );
        if (elapsedDays <= returnedLookbackDays) {
          category = "RETURNED_PICKUP";
          priority = "LOW";
          daysMetric = elapsedDays;
          reasonLabel =
            elapsedDays === 0
              ? "আজ রিটার্নড"
              : `রিটার্নড (${elapsedDays} দিন আগে)`;
          returnedPickupCount += 1;
        }
      }
    }

    if (!category) continue;

    const whatsappMessage = buildFollowUpWhatsAppMessage(
      job,
      category,
      daysMetric,
      settings
    );
    const normalizedPhone = normalizeBangladeshPhone(job.customer_phone);
    const whatsappUrl = normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
          whatsappMessage
        )}`
      : null;

    items.push({
      job,
      category,
      priority,
      daysMetric,
      reasonLabel,
      whatsappMessage,
      whatsappUrl,
      telHref: buildTelHref(job.customer_phone),
    });
  }

  items.sort((a, b) => {
    const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pDiff !== 0) return pDiff;
    const cDiff = CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category];
    if (cDiff !== 0) return cDiff;
    const dueDiff = (b.job.due_amount || 0) - (a.job.due_amount || 0);
    if (dueDiff !== 0) return dueDiff;
    return b.daysMetric - a.daysMetric;
  });

  return {
    totalCount: items.length,
    unclaimedStaleCount,
    readyPickupCount,
    warrantyExpiringCount,
    returnedPickupCount,
    totalPendingDueOnReady,
    items,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a UTF-8 BOM CSV export of the current follow-up queue for Excel/Sheets.
 */
export function buildFollowUpQueueCsv(items: FollowUpItem[]): string {
  const headers = [
    "Job ID",
    "Customer",
    "Phone",
    "Type",
    "Device",
    "Status",
    "Category",
    "Priority",
    "Days",
    "Due (BDT)",
    "Reason",
  ];

  const rows = items.map((item) =>
    [
      item.job.id,
      item.job.customer_name,
      item.job.customer_phone,
      item.job.customer_type,
      item.job.device_model,
      item.job.status,
      item.category,
      item.priority,
      item.daysMetric,
      Math.max(0, Math.round(item.job.due_amount || 0)),
      item.reasonLabel,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${[headers.join(","), ...rows].join("\n")}`;
}

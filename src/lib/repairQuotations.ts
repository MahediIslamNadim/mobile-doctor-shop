import { extractAsciiDigits } from "./textNormalize";
import { todayDateKey } from "./format";

export type QuoteChannel = "b2b" | "retail";

export type QuoteStatus =
  | "draft"
  | "sent"
  | "approved"
  | "declined"
  | "expired";

export const QUOTE_STATUSES: QuoteStatus[] = [
  "draft",
  "sent",
  "approved",
  "declined",
  "expired",
];

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  draft: "খসড়া (Draft)",
  sent: "পাঠানো হয়েছে",
  approved: "অনুমোদিত",
  declined: "বাতিল / না",
  expired: "মেয়াদোত্তীর্ণ",
};

export interface RepairQuotation {
  id: string; // QT-001
  created_date: string; // YYYY-MM-DD
  customer_name: string;
  customer_phone: string;
  channel: QuoteChannel;
  device_model: string;
  problem_summary: string;
  estimated_parts_cost: number;
  quoted_charge: number;
  warranty_days: number;
  valid_days: number;
  status: QuoteStatus;
  notes: string;
  updated_at: string;
}

export interface RepairQuotationInput {
  customer_name: string;
  customer_phone?: string;
  channel?: QuoteChannel;
  device_model: string;
  problem_summary: string;
  estimated_parts_cost?: number;
  quoted_charge: number;
  warranty_days?: number;
  valid_days?: number;
  status?: QuoteStatus;
  notes?: string;
}

export interface QuotationSummary {
  totalQuotes: number;
  pendingCount: number;
  pendingValue: number;
  approvedCount: number;
  approvedValue: number;
  conversionRatePct: number;
  avgMarginPct: number;
}

export const REPAIR_QUOTATIONS_STORAGE_KEY = "mobile_doctor_repair_quotations_v1";

function sanitizePositiveInt(value: unknown, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function getQuoteEstimatedProfit(
  quote: Pick<RepairQuotation, "quoted_charge" | "estimated_parts_cost">
): number {
  return quote.quoted_charge - quote.estimated_parts_cost;
}

export function getQuoteMarginPct(
  quote: Pick<RepairQuotation, "quoted_charge" | "estimated_parts_cost">
): number {
  if (quote.quoted_charge <= 0) return 0;
  return Math.round(
    ((quote.quoted_charge - quote.estimated_parts_cost) / quote.quoted_charge) *
      100
  );
}

export function getQuoteDaysLeft(
  quote: Pick<RepairQuotation, "created_date" | "valid_days">,
  todayKey: string = todayDateKey()
): number | null {
  if (!quote.created_date || quote.valid_days <= 0) return null;
  const createdMs = Date.parse(`${quote.created_date}T00:00:00Z`);
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  if (!Number.isFinite(createdMs) || !Number.isFinite(todayMs)) return null;
  const elapsed = Math.floor((todayMs - createdMs) / (1000 * 60 * 60 * 24));
  return quote.valid_days - elapsed;
}

export function resolveEffectiveQuoteStatus(
  quote: Pick<RepairQuotation, "status" | "created_date" | "valid_days">,
  todayKey: string = todayDateKey()
): QuoteStatus {
  if (quote.status === "draft" || quote.status === "sent") {
    const left = getQuoteDaysLeft(quote, todayKey);
    if (left !== null && left < 0) return "expired";
  }
  return quote.status;
}

export function createRepairQuotation(
  input: RepairQuotationInput,
  existing: RepairQuotation[],
  dateKey: string = todayDateKey()
): RepairQuotation {
  let maxSeq = 0;
  for (const item of existing) {
    const match = /^QT-(\d+)$/i.exec(item.id.trim());
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }

  return {
    id: `QT-${String(maxSeq + 1).padStart(3, "0")}`,
    created_date: dateKey,
    customer_name: input.customer_name.trim(),
    customer_phone: (input.customer_phone || "").trim(),
    channel: input.channel || "b2b",
    device_model: input.device_model.trim(),
    problem_summary: input.problem_summary.trim(),
    estimated_parts_cost: sanitizePositiveInt(input.estimated_parts_cost, 0),
    quoted_charge: sanitizePositiveInt(input.quoted_charge, 0),
    warranty_days: sanitizePositiveInt(input.warranty_days, 7),
    valid_days: sanitizePositiveInt(input.valid_days, 7),
    status: input.status || "sent",
    notes: (input.notes || "").trim(),
    updated_at: new Date().toISOString(),
  };
}

export function computeQuotationSummary(
  entries: RepairQuotation[],
  todayKey: string = todayDateKey()
): QuotationSummary {
  let pendingCount = 0;
  let pendingValue = 0;
  let approvedCount = 0;
  let approvedValue = 0;
  let decidedCount = 0;
  let marginSum = 0;
  let marginCount = 0;

  for (const item of entries) {
    const effective = resolveEffectiveQuoteStatus(item, todayKey);
    if (effective === "draft" || effective === "sent") {
      pendingCount += 1;
      pendingValue += item.quoted_charge;
    } else if (effective === "approved") {
      approvedCount += 1;
      approvedValue += item.quoted_charge;
      decidedCount += 1;
    } else if (effective === "declined" || effective === "expired") {
      decidedCount += 1;
    }

    if (item.quoted_charge > 0) {
      marginSum += getQuoteMarginPct(item);
      marginCount += 1;
    }
  }

  return {
    totalQuotes: entries.length,
    pendingCount,
    pendingValue,
    approvedCount,
    approvedValue,
    conversionRatePct:
      decidedCount > 0 ? Math.round((approvedCount / decidedCount) * 100) : 0,
    avgMarginPct: marginCount > 0 ? Math.round(marginSum / marginCount) : 0,
  };
}

const STATUS_PRIORITY: Record<QuoteStatus, number> = {
  sent: 0,
  draft: 1,
  approved: 2,
  declined: 3,
  expired: 4,
};

export function filterRepairQuotations(
  entries: RepairQuotation[],
  query: string,
  statusFilter: QuoteStatus | "ALL" | "PENDING" = "ALL",
  channelFilter: QuoteChannel | "ALL" = "ALL",
  todayKey: string = todayDateKey()
): RepairQuotation[] {
  const q = query.trim().toLowerCase();
  const filtered = entries.filter((item) => {
    const effective = resolveEffectiveQuoteStatus(item, todayKey);
    if (statusFilter === "PENDING" && effective !== "draft" && effective !== "sent") {
      return false;
    }
    if (
      statusFilter !== "ALL" &&
      statusFilter !== "PENDING" &&
      effective !== statusFilter
    ) {
      return false;
    }
    if (channelFilter !== "ALL" && item.channel !== channelFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.id,
      item.customer_name,
      item.customer_phone,
      item.device_model,
      item.problem_summary,
      item.notes,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    const pa = STATUS_PRIORITY[resolveEffectiveQuoteStatus(a, todayKey)];
    const pb = STATUS_PRIORITY[resolveEffectiveQuoteStatus(b, todayKey)];
    if (pa !== pb) return pa - pb;
    return b.id.localeCompare(a.id);
  });
}

export function buildQuotationWhatsAppUrl(
  quote: RepairQuotation,
  shopName = "Mobile Doctor"
): string | null {
  const digits = extractAsciiDigits(quote.customer_phone);
  if (digits.length < 10) return null;
  const intl = digits.startsWith("880")
    ? digits
    : digits.startsWith("0")
    ? `88${digits}`
    : digits;

  const lines = [
    `আসসালামু আলাইকুম ${quote.customer_name},`,
    `${shopName} থেকে আপনার রিপেয়ার এস্টিমেট/কোটেশন (${quote.id}):`,
    `• মডেল: ${quote.device_model}`,
    `• সমস্যা/কাজ: ${quote.problem_summary}`,
    `• সম্ভাব্য বিল: ৳${quote.quoted_charge}`,
    quote.warranty_days > 0 ? `• ওয়ারেন্টি: ${quote.warranty_days} দিন` : null,
    quote.valid_days > 0 ? `• কোটেশন মেয়াদ: ${quote.valid_days} দিন` : null,
    quote.notes ? `• নোট: ${quote.notes}` : null,
    `অনুগ্রহ করে কনফার্ম করলে আমরা কাজ শুরু করবো। ধন্যবাদ।`,
  ].filter(Boolean);

  return `https://wa.me/${intl}?text=${encodeURIComponent(lines.join("\n"))}`;
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildQuotationsCsv(
  entries: RepairQuotation[],
  todayKey: string = todayDateKey()
): string {
  const headers = [
    "Quote ID",
    "Date",
    "Channel",
    "Customer / Partner",
    "Phone",
    "Device Model",
    "Problem Summary",
    "Est. Parts Cost (BDT)",
    "Quoted Charge (BDT)",
    "Est. Profit (BDT)",
    "Margin %",
    "Warranty Days",
    "Valid Days",
    "Status",
    "Notes",
  ];

  const rows = entries.map((item) =>
    [
      item.id,
      item.created_date,
      item.channel === "b2b" ? "B2B Partner" : "Retail",
      item.customer_name,
      item.customer_phone,
      item.device_model,
      item.problem_summary,
      item.estimated_parts_cost,
      item.quoted_charge,
      getQuoteEstimatedProfit(item),
      getQuoteMarginPct(item),
      item.warranty_days,
      item.valid_days,
      QUOTE_STATUS_LABELS[resolveEffectiveQuoteStatus(item, todayKey)],
      item.notes,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

export function loadRepairQuotations(): RepairQuotation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(REPAIR_QUOTATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RepairQuotation =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.customer_name === "string" &&
        typeof item.device_model === "string"
    );
  } catch {
    return [];
  }
}

export function saveRepairQuotations(entries: RepairQuotation[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      REPAIR_QUOTATIONS_STORAGE_KEY,
      JSON.stringify(entries)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

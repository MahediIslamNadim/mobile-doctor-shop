import { extractAsciiDigits } from "./textNormalize";
import { todayDateKey } from "./format";

export type RmaDefectReason =
  | "touch_dead"
  | "display_line_spot"
  | "doa_no_power"
  | "battery_drain_swollen"
  | "charging_fault"
  | "wrong_part"
  | "other";

export type RmaStatus =
  | "pending_send"
  | "sent_to_supplier"
  | "replaced"
  | "refunded"
  | "rejected";

export const RMA_DEFECT_REASONS: RmaDefectReason[] = [
  "touch_dead",
  "display_line_spot",
  "doa_no_power",
  "battery_drain_swollen",
  "charging_fault",
  "wrong_part",
  "other",
];

export const RMA_DEFECT_REASON_LABELS: Record<RmaDefectReason, string> = {
  touch_dead: "টাচ কাজ করে না / ঘোস্ট টাচ",
  display_line_spot: "ডিসপ্লেতে দাগ / লাইন / স্পট",
  doa_no_power: "ডেড পার্ট (DOA / চালু হয় না)",
  battery_drain_swollen: "ব্যাটারি ফোলা / দ্রুত চার্জ কমে",
  charging_fault: "চার্জিং / ফ্লেক্স সমস্যা",
  wrong_part: "ভুল মডেল / মিসম্যাচ পার্ট",
  other: "অন্যান্য ত্রুটি",
};

export const RMA_STATUSES: RmaStatus[] = [
  "pending_send",
  "sent_to_supplier",
  "replaced",
  "refunded",
  "rejected",
];

export const RMA_STATUS_LABELS: Record<RmaStatus, string> = {
  pending_send: "পাঠানো বাকি",
  sent_to_supplier: "সাপ্লায়ারে পাঠানো",
  replaced: "রিপ্লেসড",
  refunded: "টাকা ফেরত",
  rejected: "বাতিল / রিজেক্ট",
};

export interface PartsRmaEntry {
  id: string; // RMA-001
  created_date: string; // YYYY-MM-DD
  part_name: string;
  device_model: string;
  defect_reason: RmaDefectReason;
  supplier_name: string;
  supplier_phone: string;
  invoice_ref: string;
  qty: number;
  unit_cost: number;
  purchase_date: string; // YYYY-MM-DD
  warranty_days: number;
  status: RmaStatus;
  notes: string;
  updated_at: string;
}

export interface PartsRmaInput {
  part_name: string;
  device_model?: string;
  defect_reason: RmaDefectReason;
  supplier_name: string;
  supplier_phone?: string;
  invoice_ref?: string;
  qty: number;
  unit_cost: number;
  purchase_date?: string;
  warranty_days?: number;
  status?: RmaStatus;
  notes?: string;
}

export interface PartsRmaSummary {
  totalClaims: number;
  openCount: number;
  openClaimValue: number;
  expiringSoonCount: number;
  recoveredValue: number;
  rejectedLoss: number;
}

export const PARTS_RMA_STORAGE_KEY = "mobile_doctor_parts_rma_v1";

function sanitizePositiveInt(value: unknown, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function isRmaOpen(status: RmaStatus): boolean {
  return status === "pending_send" || status === "sent_to_supplier";
}

export function getRmaClaimAmount(entry: Pick<PartsRmaEntry, "qty" | "unit_cost">): number {
  return sanitizePositiveInt(entry.qty) * sanitizePositiveInt(entry.unit_cost);
}

export function getWarrantyDaysLeft(
  entry: Pick<PartsRmaEntry, "purchase_date" | "warranty_days">,
  todayKey: string = todayDateKey()
): number | null {
  if (!entry.purchase_date || entry.warranty_days <= 0) return null;
  const purchaseMs = Date.parse(`${entry.purchase_date}T00:00:00Z`);
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  if (!Number.isFinite(purchaseMs) || !Number.isFinite(todayMs)) return null;
  const elapsedDays = Math.floor((todayMs - purchaseMs) / (1000 * 60 * 60 * 24));
  return entry.warranty_days - elapsedDays;
}

export function createPartsRmaEntry(
  input: PartsRmaInput,
  existing: PartsRmaEntry[],
  dateKey: string = todayDateKey()
): PartsRmaEntry {
  let maxSeq = 0;
  for (const item of existing) {
    const match = /^RMA-(\d+)$/i.exec(item.id.trim());
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }

  return {
    id: `RMA-${String(maxSeq + 1).padStart(3, "0")}`,
    created_date: dateKey,
    part_name: input.part_name.trim(),
    device_model: (input.device_model || "").trim(),
    defect_reason: input.defect_reason,
    supplier_name: input.supplier_name.trim(),
    supplier_phone: (input.supplier_phone || "").trim(),
    invoice_ref: (input.invoice_ref || "").trim(),
    qty: Math.max(1, sanitizePositiveInt(input.qty, 1)),
    unit_cost: sanitizePositiveInt(input.unit_cost, 0),
    purchase_date: input.purchase_date?.trim() || dateKey,
    warranty_days: sanitizePositiveInt(input.warranty_days, 7),
    status: input.status || "pending_send",
    notes: (input.notes || "").trim(),
    updated_at: new Date().toISOString(),
  };
}

export function computePartsRmaSummary(
  entries: PartsRmaEntry[],
  todayKey: string = todayDateKey()
): PartsRmaSummary {
  let openCount = 0;
  let openClaimValue = 0;
  let expiringSoonCount = 0;
  let recoveredValue = 0;
  let rejectedLoss = 0;

  for (const entry of entries) {
    const value = getRmaClaimAmount(entry);
    if (isRmaOpen(entry.status)) {
      openCount += 1;
      openClaimValue += value;
      const daysLeft = getWarrantyDaysLeft(entry, todayKey);
      if (daysLeft !== null && daysLeft <= 2) {
        expiringSoonCount += 1;
      }
    } else if (entry.status === "replaced" || entry.status === "refunded") {
      recoveredValue += value;
    } else if (entry.status === "rejected") {
      rejectedLoss += value;
    }
  }

  return {
    totalClaims: entries.length,
    openCount,
    openClaimValue,
    expiringSoonCount,
    recoveredValue,
    rejectedLoss,
  };
}

const STATUS_SORT_PRIORITY: Record<RmaStatus, number> = {
  pending_send: 0,
  sent_to_supplier: 1,
  replaced: 2,
  refunded: 3,
  rejected: 4,
};

export function filterPartsRma(
  entries: PartsRmaEntry[],
  query: string,
  statusFilter: RmaStatus | "ALL" | "OPEN" = "ALL"
): PartsRmaEntry[] {
  const q = query.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    if (statusFilter === "OPEN" && !isRmaOpen(entry.status)) return false;
    if (
      statusFilter !== "ALL" &&
      statusFilter !== "OPEN" &&
      entry.status !== statusFilter
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      entry.id,
      entry.part_name,
      entry.device_model,
      entry.supplier_name,
      entry.supplier_phone,
      entry.invoice_ref,
      RMA_DEFECT_REASON_LABELS[entry.defect_reason],
      entry.notes,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    const pDiff = STATUS_SORT_PRIORITY[a.status] - STATUS_SORT_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;
    return b.id.localeCompare(a.id);
  });
}

export function buildSupplierRmaWhatsAppUrl(
  entry: PartsRmaEntry,
  shopName = "Mobile Doctor"
): string | null {
  const digits = extractAsciiDigits(entry.supplier_phone);
  if (digits.length < 10) return null;
  const intl = digits.startsWith("880")
    ? digits
    : digits.startsWith("0")
    ? `88${digits}`
    : digits;

  const amount = getRmaClaimAmount(entry);
  const lines = [
    `আসসালামু আলাইকুম ${entry.supplier_name},`,
    `${shopName} থেকে পার্টস রিটার্ন/রিপ্লেসমেন্ট (RMA) রিকোয়েস্ট:`,
    `• RMA ID: ${entry.id}`,
    `• পার্টস: ${entry.part_name}${entry.device_model ? ` (${entry.device_model})` : ""}`,
    `• সংখ্যা ও মূল্য: ${entry.qty} পিস (৳${amount})`,
    `• ত্রুটি: ${RMA_DEFECT_REASON_LABELS[entry.defect_reason]}`,
    entry.invoice_ref ? `• মেমো/চালান: ${entry.invoice_ref}` : null,
    `• ক্রয়ের তারিখ: ${entry.purchase_date}`,
    entry.notes ? `• নোট: ${entry.notes}` : null,
    `অনুগ্রহ করে রিপ্লেসমেন্ট বা অ্যাডজাস্টমেন্ট কনফার্ম করবেন। ধন্যবাদ।`,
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

export function buildPartsRmaCsv(entries: PartsRmaEntry[]): string {
  const headers = [
    "RMA ID",
    "Created Date",
    "Part Name",
    "Device Model",
    "Defect Reason",
    "Supplier",
    "Supplier Phone",
    "Invoice Ref",
    "Qty",
    "Unit Cost (BDT)",
    "Total Claim (BDT)",
    "Purchase Date",
    "Warranty Days",
    "Status",
    "Notes",
  ];

  const rows = entries.map((entry) =>
    [
      entry.id,
      entry.created_date,
      entry.part_name,
      entry.device_model,
      RMA_DEFECT_REASON_LABELS[entry.defect_reason],
      entry.supplier_name,
      entry.supplier_phone,
      entry.invoice_ref,
      entry.qty,
      entry.unit_cost,
      getRmaClaimAmount(entry),
      entry.purchase_date,
      entry.warranty_days,
      RMA_STATUS_LABELS[entry.status],
      entry.notes,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

export function loadPartsRma(): PartsRmaEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PARTS_RMA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PartsRmaEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.part_name === "string" &&
        typeof item.supplier_name === "string"
    );
  } catch {
    return [];
  }
}

export function savePartsRma(entries: PartsRmaEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PARTS_RMA_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

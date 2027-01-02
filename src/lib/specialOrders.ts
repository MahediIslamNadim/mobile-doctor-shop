import { extractAsciiDigits } from "./textNormalize";
import { todayDateKey } from "./format";

export type SpecialOrderStatus =
  | "requested"
  | "ordered"
  | "arrived"
  | "notified"
  | "installed"
  | "cancelled";

export const SPECIAL_ORDER_STATUSES: SpecialOrderStatus[] = [
  "requested",
  "ordered",
  "arrived",
  "notified",
  "installed",
  "cancelled",
];

export const ACTIVE_SPECIAL_ORDER_STATUSES: SpecialOrderStatus[] = [
  "requested",
  "ordered",
  "arrived",
  "notified",
];

export const SPECIAL_ORDER_STATUS_LABELS: Record<SpecialOrderStatus, string> = {
  requested: "অর্ডার বাকি",
  ordered: "সাপ্লায়ারে অর্ডার",
  arrived: "পার্টস এসেছে",
  notified: "কাস্টমারকে জানানো",
  installed: "কাজ সম্পন্ন",
  cancelled: "বাতিল",
};

export const SPECIAL_ORDER_NEXT_STATUS: Partial<
  Record<SpecialOrderStatus, SpecialOrderStatus>
> = {
  requested: "ordered",
  ordered: "arrived",
  arrived: "notified",
  notified: "installed",
};

export interface SpecialPartOrder {
  id: string;
  created_date: string; // YYYY-MM-DD
  customer_name: string;
  customer_phone: string;
  device_model: string;
  part_description: string;
  supplier_name: string;
  expected_date: string; // YYYY-MM-DD or ""
  quoted_price: number;
  estimated_cost: number;
  advance_paid: number;
  status: SpecialOrderStatus;
  notes: string;
  updated_at: string;
}

export interface SpecialOrderInput {
  customer_name: string;
  customer_phone: string;
  device_model: string;
  part_description: string;
  supplier_name?: string;
  expected_date?: string;
  quoted_price: number;
  estimated_cost: number;
  advance_paid: number;
  status?: SpecialOrderStatus;
  notes?: string;
}

export interface SpecialOrderSummary {
  totalCount: number;
  activeCount: number;
  requestedCount: number;
  orderedCount: number;
  arrivedCount: number;
  notifiedCount: number;
  installedCount: number;
  cancelledCount: number;
  overdueCount: number;
  totalAdvanceHeld: number;
  totalExpectedRevenue: number;
  totalEstimatedCost: number;
  totalExpectedProfit: number;
  totalRemainingCollectible: number;
}

export const SPECIAL_ORDERS_STORAGE_KEY = "mobile_doctor_special_orders_v1";

function sanitizeNumber(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

export function isActiveSpecialOrder(status: SpecialOrderStatus): boolean {
  return (
    status === "requested" ||
    status === "ordered" ||
    status === "arrived" ||
    status === "notified"
  );
}

export function isSpecialOrderOverdue(
  order: SpecialPartOrder,
  todayKey: string = todayDateKey()
): boolean {
  if (order.status !== "requested" && order.status !== "ordered") {
    return false;
  }
  const exp = (order.expected_date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) {
    return false;
  }
  return exp < todayKey;
}

export function createSpecialOrder(
  input: SpecialOrderInput,
  existingOrders: SpecialPartOrder[],
  dateKey: string = todayDateKey()
): SpecialPartOrder {
  const compactDate = dateKey.replace(/-/g, "");
  const prefix = `SO-${compactDate}-`;
  let maxSeq = 0;
  for (const order of existingOrders) {
    if (order.id.startsWith(prefix)) {
      const parsed = Number.parseInt(order.id.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  const nextId = `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
  const nowIso = new Date().toISOString();

  return {
    id: nextId,
    created_date: dateKey,
    customer_name: input.customer_name.trim(),
    customer_phone: input.customer_phone.trim(),
    device_model: input.device_model.trim(),
    part_description: input.part_description.trim(),
    supplier_name: (input.supplier_name || "").trim(),
    expected_date: (input.expected_date || "").trim(),
    quoted_price: sanitizeNumber(input.quoted_price),
    estimated_cost: sanitizeNumber(input.estimated_cost),
    advance_paid: sanitizeNumber(input.advance_paid),
    status: input.status || "requested",
    notes: (input.notes || "").trim(),
    updated_at: nowIso,
  };
}

export function computeSpecialOrderSummary(
  orders: SpecialPartOrder[],
  todayKey: string = todayDateKey()
): SpecialOrderSummary {
  let activeCount = 0;
  let requestedCount = 0;
  let orderedCount = 0;
  let arrivedCount = 0;
  let notifiedCount = 0;
  let installedCount = 0;
  let cancelledCount = 0;
  let overdueCount = 0;
  let totalAdvanceHeld = 0;
  let totalExpectedRevenue = 0;
  let totalEstimatedCost = 0;
  let totalRemainingCollectible = 0;

  for (const order of orders) {
    if (order.status === "requested") requestedCount += 1;
    else if (order.status === "ordered") orderedCount += 1;
    else if (order.status === "arrived") arrivedCount += 1;
    else if (order.status === "notified") notifiedCount += 1;
    else if (order.status === "installed") installedCount += 1;
    else if (order.status === "cancelled") cancelledCount += 1;

    if (isSpecialOrderOverdue(order, todayKey)) {
      overdueCount += 1;
    }

    if (isActiveSpecialOrder(order.status)) {
      activeCount += 1;
      const quoted = sanitizeNumber(order.quoted_price);
      const cost = sanitizeNumber(order.estimated_cost);
      const advance = sanitizeNumber(order.advance_paid);
      totalAdvanceHeld += advance;
      totalExpectedRevenue += quoted;
      totalEstimatedCost += cost;
      totalRemainingCollectible += Math.max(0, quoted - advance);
    }
  }

  return {
    totalCount: orders.length,
    activeCount,
    requestedCount,
    orderedCount,
    arrivedCount,
    notifiedCount,
    installedCount,
    cancelledCount,
    overdueCount,
    totalAdvanceHeld,
    totalExpectedRevenue,
    totalEstimatedCost,
    totalExpectedProfit: totalExpectedRevenue - totalEstimatedCost,
    totalRemainingCollectible,
  };
}

const STATUS_SORT_PRIORITY: Record<SpecialOrderStatus, number> = {
  arrived: 0,
  requested: 1,
  ordered: 2,
  notified: 3,
  installed: 4,
  cancelled: 5,
};

export function filterSpecialOrders(
  orders: SpecialPartOrder[],
  query: string,
  statusFilter: SpecialOrderStatus | "ACTIVE" | "ALL" = "ACTIVE"
): SpecialPartOrder[] {
  const q = query.trim().toLowerCase();
  const filtered = orders.filter((order) => {
    if (statusFilter === "ACTIVE" && !isActiveSpecialOrder(order.status)) {
      return false;
    }
    if (
      statusFilter !== "ACTIVE" &&
      statusFilter !== "ALL" &&
      order.status !== statusFilter
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      order.id,
      order.customer_name,
      order.customer_phone,
      order.device_model,
      order.part_description,
      order.supplier_name,
      order.notes,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    const pDiff = STATUS_SORT_PRIORITY[a.status] - STATUS_SORT_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;
    if (a.created_date !== b.created_date) {
      return b.created_date.localeCompare(a.created_date);
    }
    return b.id.localeCompare(a.id);
  });
}

export function normalizeBdWhatsAppPhone(rawPhone: string): string | null {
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
  if (digits.length >= 11) {
    return digits;
  }
  return null;
}

export function buildCustomerArrivalWhatsAppUrl(
  order: SpecialPartOrder,
  shopName: string = "মোবাইল ডক্টর",
  shopPhone: string = ""
): string | null {
  const waPhone = normalizeBdWhatsAppPhone(order.customer_phone);
  if (!waPhone) return null;

  const remaining = Math.max(0, order.quoted_price - order.advance_paid);
  const lines = [
    `আসসালামু আলাইকুম ${order.customer_name || "স্যার"},`,
    `${shopName} থেকে জানাচ্ছি — আপনার ${order.device_model}-এর জন্য অর্ডার করা পার্টস (${order.part_description}) চলে এসেছে।`,
    `মোট বিল: ৳${order.quoted_price} | অ্যাডভান্স জমা: ৳${order.advance_paid} | বাকি: ৳${remaining}`,
    `অনুগ্রহ করে সুবিধামতো ফোনটি নিয়ে দোকানে চলে আসুন।`,
  ];
  if (shopPhone.trim()) {
    lines.push(`যোগাযোগ: ${shopPhone.trim()}`);
  }
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildSupplierPreOrderListText(
  orders: SpecialPartOrder[],
  shopName: string = "মোবাইল ডক্টর"
): string {
  const pending = orders.filter((o) => o.status === "requested");
  if (pending.length === 0) {
    return "";
  }
  const lines = [
    `${shopName} — স্পেশাল পার্টস অর্ডার লিস্ট (${todayDateKey()})`,
    `মোট আইটেম: ${pending.length}টি`,
    "",
  ];
  pending.forEach((order, idx) => {
    const supplierSuffix = order.supplier_name
      ? ` [সাপ্লায়ার: ${order.supplier_name}]`
      : "";
    const costSuffix =
      order.estimated_cost > 0 ? ` — আনুমানিক ৳${order.estimated_cost}` : "";
    lines.push(
      `${idx + 1}. ${order.device_model} — ${order.part_description}${costSuffix}${supplierSuffix}`
    );
  });
  return lines.join("\n");
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildSpecialOrdersCsv(orders: SpecialPartOrder[]): string {
  const headers = [
    "Order ID",
    "Date",
    "Customer Name",
    "Phone",
    "Device Model",
    "Part Description",
    "Supplier",
    "Expected Date",
    "Quoted Price (BDT)",
    "Estimated Cost (BDT)",
    "Advance Paid (BDT)",
    "Remaining Due (BDT)",
    "Expected Profit (BDT)",
    "Status",
    "Notes",
  ];

  const rows = orders.map((order) => {
    const remaining = Math.max(0, order.quoted_price - order.advance_paid);
    const profit = order.quoted_price - order.estimated_cost;
    return [
      order.id,
      order.created_date,
      order.customer_name,
      order.customer_phone,
      order.device_model,
      order.part_description,
      order.supplier_name,
      order.expected_date,
      order.quoted_price,
      order.estimated_cost,
      order.advance_paid,
      remaining,
      profit,
      SPECIAL_ORDER_STATUS_LABELS[order.status],
      order.notes,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

export function loadSpecialOrders(): SpecialPartOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SPECIAL_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SpecialPartOrder =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.device_model === "string" &&
        typeof item.part_description === "string"
    );
  } catch {
    return [];
  }
}

export function saveSpecialOrders(orders: SpecialPartOrder[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      SPECIAL_ORDERS_STORAGE_KEY,
      JSON.stringify(orders)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

import { formatWhatsAppPhoneBD } from "./b2b";
import { formatBDT } from "./format";
import { DEFAULT_SHOP_MAP_URL, PartCategory } from "./types";

export type QuickSalePaymentMethod = "cash" | "bkash" | "nagad" | "rocket" | "bank";

export const QUICK_SALE_PAYMENT_LABELS: Record<QuickSalePaymentMethod, string> = {
  cash: "নগদ (Cash)",
  bkash: "বিকাশ (bKash)",
  nagad: "নগদ (Nagad)",
  rocket: "রকেট (Rocket)",
  bank: "ব্যাংক (Bank)",
};

export interface QuickSaleCartItem {
  partId: string;
  partName: string;
  category: PartCategory;
  unitBuyPrice: number;
  unitSellPrice: number;
  qty: number;
  maxStock: number;
}

export interface QuickSaleLineItem {
  partId: string;
  partName: string;
  category: PartCategory;
  qty: number;
  unitBuyPrice: number;
  unitSellPrice: number;
  lineTotal: number;
  lineProfit: number;
}

export interface QuickSaleRecord {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO
  customerName: string;
  customerPhone: string;
  paymentMethod: QuickSalePaymentMethod;
  items: QuickSaleLineItem[];
  subtotal: number;
  discount: number;
  netTotal: number;
  totalCost: number;
  netProfit: number;
  notes: string;
}

export interface QuickSaleCartTotals {
  subtotal: number;
  discount: number;
  netTotal: number;
  totalCost: number;
  netProfit: number;
  marginPct: number;
  totalUnits: number;
}

export interface QuickSaleSummary {
  totalSalesCount: number;
  todaySalesCount: number;
  todayRevenue: number;
  todayProfit: number;
  totalRevenue: number;
  totalProfit: number;
  totalUnitsSold: number;
  averageMarginPct: number;
}

const STORAGE_KEY = "mobile_doctor_quick_sales_v1";

/**
 * Suggests a practical Bangladesh retail counter price rounded to the nearest 10 BDT.
 */
export function suggestRetailPrice(
  unitBuyPrice: number,
  category: PartCategory
): number {
  const safeBuy = Math.max(0, Number(unitBuyPrice) || 0);
  if (safeBuy <= 0) return 0;
  const multiplier =
    category === "accessories"
      ? 1.85
      : category === "charging" || category === "battery"
      ? 1.4
      : 1.3;
  return Math.max(safeBuy, Math.round((safeBuy * multiplier) / 10) * 10);
}

export function computeQuickSaleCartTotals(
  items: QuickSaleCartItem[],
  discountInput = 0
): QuickSaleCartTotals {
  let subtotal = 0;
  let totalCost = 0;
  let totalUnits = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item.qty) || 0));
    if (qty <= 0) continue;
    const sell = Math.max(0, Number(item.unitSellPrice) || 0);
    const buy = Math.max(0, Number(item.unitBuyPrice) || 0);
    subtotal += qty * sell;
    totalCost += qty * buy;
    totalUnits += qty;
  }

  const rawDiscount = Math.max(0, Number(discountInput) || 0);
  const discount = Math.min(subtotal, Math.round(rawDiscount));
  const netTotal = Math.max(0, subtotal - discount);
  const netProfit = netTotal - totalCost;
  const marginPct =
    netTotal > 0 ? Math.round((netProfit / netTotal) * 1000) / 10 : 0;

  return {
    subtotal,
    discount,
    netTotal,
    totalCost,
    netProfit,
    marginPct,
    totalUnits,
  };
}

export function createQuickSaleRecord(params: {
  id?: string;
  date: string;
  createdAt?: string;
  customerName?: string;
  customerPhone?: string;
  paymentMethod: QuickSalePaymentMethod;
  items: QuickSaleCartItem[];
  discount?: number;
  notes?: string;
}): QuickSaleRecord {
  const validItems: QuickSaleLineItem[] = params.items
    .filter((i) => (Number(i.qty) || 0) > 0)
    .map((i) => {
      const qty = Math.max(1, Math.floor(Number(i.qty) || 1));
      const unitBuyPrice = Math.max(0, Number(i.unitBuyPrice) || 0);
      const unitSellPrice = Math.max(0, Number(i.unitSellPrice) || 0);
      const lineTotal = qty * unitSellPrice;
      const lineProfit = lineTotal - qty * unitBuyPrice;
      return {
        partId: i.partId,
        partName: i.partName.trim(),
        category: i.category,
        qty,
        unitBuyPrice,
        unitSellPrice,
        lineTotal,
        lineProfit,
      };
    });

  const totals = computeQuickSaleCartTotals(params.items, params.discount || 0);
  const nowIso = params.createdAt || new Date().toISOString();
  const id =
    params.id ||
    `QS-${params.date.replace(/-/g, "").slice(2)}-${String(
      Math.floor(100 + Math.random() * 900)
    )}`;

  return {
    id,
    date: params.date,
    createdAt: nowIso,
    customerName: (params.customerName || "").trim() || "ওয়াক-ইন কাস্টমার",
    customerPhone: (params.customerPhone || "").trim(),
    paymentMethod: params.paymentMethod,
    items: validItems,
    subtotal: totals.subtotal,
    discount: totals.discount,
    netTotal: totals.netTotal,
    totalCost: totals.totalCost,
    netProfit: totals.netProfit,
    notes: (params.notes || "").trim(),
  };
}

export function summarizeQuickSales(
  records: QuickSaleRecord[],
  todayDate: string
): QuickSaleSummary {
  let todaySalesCount = 0;
  let todayRevenue = 0;
  let todayProfit = 0;
  let totalRevenue = 0;
  let totalProfit = 0;
  let totalUnitsSold = 0;

  for (const rec of records) {
    totalRevenue += rec.netTotal;
    totalProfit += rec.netProfit;
    for (const item of rec.items) {
      totalUnitsSold += item.qty;
    }
    if (rec.date === todayDate) {
      todaySalesCount += 1;
      todayRevenue += rec.netTotal;
      todayProfit += rec.netProfit;
    }
  }

  const averageMarginPct =
    totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 1000) / 10 : 0;

  return {
    totalSalesCount: records.length,
    todaySalesCount,
    todayRevenue,
    todayProfit,
    totalRevenue,
    totalProfit,
    totalUnitsSold,
    averageMarginPct,
  };
}

export function buildQuickSaleCashbookDescription(
  record: QuickSaleRecord
): string {
  const itemSummary = record.items
    .map((i) => `${i.partName} ×${i.qty}`)
    .join(", ");
  const methodLabel =
    QUICK_SALE_PAYMENT_LABELS[record.paymentMethod] || record.paymentMethod;
  const customerSuffix =
    record.customerName && record.customerName !== "ওয়াক-ইন কাস্টমার"
      ? ` — ${record.customerName}`
      : "";
  return `কাউন্টার সেল ${record.id} (${methodLabel}): ${itemSummary}${customerSuffix}`;
}

export function buildQuickSaleReceiptText(
  record: QuickSaleRecord,
  shopName: string,
  shopLocation: string,
  shopPhone: string,
  shopMapUrl?: string
): string {
  const lines = [
    `${shopName} — কাউন্টার ক্যাশ মেমো`,
    `ঠিকানা: ${shopLocation}`,
    `মেমো নং: ${record.id} | তারিখ: ${record.date}`,
    `গ্রাহক: ${record.customerName}${record.customerPhone ? ` (${record.customerPhone})` : ""}`,
    `পেমেন্ট: ${QUICK_SALE_PAYMENT_LABELS[record.paymentMethod] || record.paymentMethod}`,
    `পণ্য তালিকা:`,
    ...record.items.map(
      (i, idx) =>
        `${idx + 1}. ${i.partName} ×${i.qty} @ ${formatBDT(i.unitSellPrice)} = ${formatBDT(i.lineTotal)}`
    ),
  ];
  if (record.discount > 0) {
    lines.push(`ডিসকাউন্ট: -${formatBDT(record.discount)}`);
  }
  lines.push(`মোট পরিশোধিত: ${formatBDT(record.netTotal)}`);
  lines.push(`লোকেশন ম্যাপ: ${shopMapUrl || DEFAULT_SHOP_MAP_URL}`);
  if (shopPhone) {
    lines.push(`ধন্যবাদ — ${shopName} (${shopPhone})`);
  }
  return lines.join("\n");
}

export function buildQuickSaleWhatsAppUrl(
  record: QuickSaleRecord,
  shopName: string,
  shopLocation: string,
  shopPhone: string,
  shopMapUrl?: string
): string {
  const text = buildQuickSaleReceiptText(
    record,
    shopName,
    shopLocation,
    shopPhone,
    shopMapUrl
  );
  const intlPhone = formatWhatsAppPhoneBD(record.customerPhone);
  const base = intlPhone ? `https://wa.me/${intlPhone}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildQuickSalesCsv(records: QuickSaleRecord[]): string {
  const headers = [
    "Memo ID",
    "Date",
    "Customer",
    "Phone",
    "Payment Method",
    "Items",
    "Units",
    "Subtotal (BDT)",
    "Discount (BDT)",
    "Net Total (BDT)",
    "Total Cost (BDT)",
    "Net Profit (BDT)",
    "Notes",
  ];
  const rows = records.map((r) => {
    const itemsText = r.items
      .map((i) => `${i.partName} x${i.qty} (${i.unitSellPrice})`)
      .join(" | ");
    const units = r.items.reduce((sum, i) => sum + i.qty, 0);
    return [
      r.id,
      r.date,
      r.customerName,
      r.customerPhone ? `'${r.customerPhone}` : "",
      r.paymentMethod,
      itemsText,
      units,
      r.subtotal,
      r.discount,
      r.netTotal,
      r.totalCost,
      r.netProfit,
      r.notes,
    ]
      .map(escapeCsvCell)
      .join(",");
  });
  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

export function loadQuickSales(): QuickSaleRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuickSaleRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveQuickSales(records: QuickSaleRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

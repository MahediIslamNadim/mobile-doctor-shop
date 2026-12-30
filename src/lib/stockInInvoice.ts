import { InventoryPart } from "./types";

export type CostUpdateMode = "weighted_avg" | "latest_price" | "keep_existing";

export const COST_UPDATE_MODE_LABELS: Record<CostUpdateMode, string> = {
  weighted_avg: "গড় ক্রয়মূল্য (Weighted Avg)",
  latest_price: "সর্বশেষ ক্রয়মূল্য (Latest)",
  keep_existing: "আগের মূল্য অপরিবর্তিত",
};

export interface StockInLineItem {
  partId: string;
  partName: string;
  modelCompatibility: string;
  previousQty: number;
  previousUnitPrice: number;
  receivedQty: number;
  unitBuyPrice: number;
  newUnitPrice: number;
  lineTotal: number;
}

export interface PurchaseInvoiceRecord {
  id: string;
  invoiceNo: string;
  date: string; // YYYY-MM-DD
  supplierName: string;
  courierFee: number;
  costMode: CostUpdateMode;
  partsSubtotal: number;
  grandTotal: number;
  totalUnits: number;
  loggedCashbookExpense: boolean;
  notes?: string;
  items: StockInLineItem[];
  createdAt: string;
}

export interface SupplierSpendSummary {
  supplierName: string;
  invoiceCount: number;
  totalSpend: number;
  totalUnits: number;
}

export interface PurchaseHistorySummary {
  invoiceCount: number;
  totalSpend: number;
  totalCourierFee: number;
  totalUnitsReceived: number;
  topSuppliers: SupplierSpendSummary[];
}

export const PURCHASE_INVOICES_STORAGE_KEY =
  "mobile_doctor_purchase_invoices_v1";

/**
 * Computes integer-rounded weighted average unit cost when adding new stock.
 * If existing stock is <= 0, returns the newly purchased unit price.
 */
export function computeWeightedAverageCost(
  prevQty: number,
  prevUnitPrice: number,
  addedQty: number,
  addedUnitPrice: number
): number {
  const safePrevQty = Math.max(0, Math.floor(Number(prevQty) || 0));
  const safePrevPrice = Math.max(0, Number(prevUnitPrice) || 0);
  const safeAddedQty = Math.max(0, Math.floor(Number(addedQty) || 0));
  const safeAddedPrice = Math.max(0, Number(addedUnitPrice) || 0);

  if (safeAddedQty <= 0) {
    return Math.round(safePrevPrice);
  }
  if (safePrevQty <= 0) {
    return Math.round(safeAddedPrice);
  }

  const totalCost =
    safePrevQty * safePrevPrice + safeAddedQty * safeAddedPrice;
  const totalQty = safePrevQty + safeAddedQty;
  return Math.round(totalCost / totalQty);
}

/**
 * Resolves the new unit buy price according to the selected costing strategy.
 */
export function resolveUpdatedUnitPrice(
  mode: CostUpdateMode,
  prevQty: number,
  prevUnitPrice: number,
  addedQty: number,
  addedUnitPrice: number
): number {
  const safePrev = Math.max(0, Math.round(Number(prevUnitPrice) || 0));
  const safeAdded = Math.max(0, Math.round(Number(addedUnitPrice) || 0));

  if (mode === "keep_existing") {
    return safePrev;
  }
  if (mode === "latest_price") {
    return safeAdded;
  }
  return computeWeightedAverageCost(prevQty, safePrev, addedQty, safeAdded);
}

/**
 * Builds a normalized invoice line item from an existing InventoryPart.
 */
export function buildStockInLineItem(
  part: InventoryPart,
  receivedQty: number,
  unitBuyPrice: number,
  mode: CostUpdateMode
): StockInLineItem {
  const safeQty = Math.max(1, Math.floor(Number(receivedQty) || 0));
  const safeUnitPrice = Math.max(0, Math.round(Number(unitBuyPrice) || 0));
  const newUnitPrice = resolveUpdatedUnitPrice(
    mode,
    part.qty_in_stock,
    part.unit_buy_price,
    safeQty,
    safeUnitPrice
  );

  return {
    partId: part.id,
    partName: part.part_name,
    modelCompatibility: part.model_compatibility,
    previousQty: Math.max(0, Math.floor(Number(part.qty_in_stock) || 0)),
    previousUnitPrice: Math.max(0, Math.round(Number(part.unit_buy_price) || 0)),
    receivedQty: safeQty,
    unitBuyPrice: safeUnitPrice,
    newUnitPrice,
    lineTotal: safeQty * safeUnitPrice,
  };
}

/**
 * Aggregates subtotal, courier fee, grand total, and total received units.
 */
export function computePurchaseInvoiceTotals(
  items: StockInLineItem[],
  courierFee: number
): {
  partsSubtotal: number;
  courierFee: number;
  grandTotal: number;
  totalUnits: number;
} {
  const safeCourier = Math.max(0, Math.round(Number(courierFee) || 0));
  let partsSubtotal = 0;
  let totalUnits = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item.receivedQty) || 0));
    const price = Math.max(0, Math.round(Number(item.unitBuyPrice) || 0));
    partsSubtotal += qty * price;
    totalUnits += qty;
  }

  return {
    partsSubtotal,
    courierFee: safeCourier,
    grandTotal: partsSubtotal + safeCourier,
    totalUnits,
  };
}

/**
 * Generates next sequential invoice number for a given date key (e.g. INV-20261231-01).
 */
export function generateNextInvoiceNo(
  existing: PurchaseInvoiceRecord[],
  dateKey: string
): string {
  const compactDate = (dateKey || "").replace(/\D/g, "").slice(0, 8) || "00000000";
  const prefix = `INV-${compactDate}-`;
  let maxSeq = 0;

  for (const inv of existing) {
    if (inv.invoiceNo && inv.invoiceNo.startsWith(prefix)) {
      const suffix = parseInt(inv.invoiceNo.slice(prefix.length), 10);
      if (Number.isFinite(suffix) && suffix > maxSeq) {
        maxSeq = suffix;
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(2, "0")}`;
}

/**
 * Summarizes purchase invoice history and ranks top wholesale suppliers by spend.
 */
export function computePurchaseHistorySummary(
  invoices: PurchaseInvoiceRecord[]
): PurchaseHistorySummary {
  let totalSpend = 0;
  let totalCourierFee = 0;
  let totalUnitsReceived = 0;
  const supplierMap = new Map<string, SupplierSpendSummary>();

  for (const inv of invoices) {
    const spend = Math.max(0, Number(inv.grandTotal) || 0);
    const courier = Math.max(0, Number(inv.courierFee) || 0);
    const units = Math.max(0, Number(inv.totalUnits) || 0);

    totalSpend += spend;
    totalCourierFee += courier;
    totalUnitsReceived += units;

    const key = (inv.supplierName || "অজানা সাপ্লায়ার").trim() || "অজানা সাপ্লায়ার";
    const existing = supplierMap.get(key) || {
      supplierName: key,
      invoiceCount: 0,
      totalSpend: 0,
      totalUnits: 0,
    };
    existing.invoiceCount += 1;
    existing.totalSpend += spend;
    existing.totalUnits += units;
    supplierMap.set(key, existing);
  }

  const topSuppliers = Array.from(supplierMap.values()).sort(
    (a, b) => b.totalSpend - a.totalSpend
  );

  return {
    invoiceCount: invoices.length,
    totalSpend,
    totalCourierFee,
    totalUnitsReceived,
    topSuppliers,
  };
}

export function loadPurchaseInvoices(): PurchaseInvoiceRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PURCHASE_INVOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (inv) =>
        inv &&
        typeof inv.id === "string" &&
        typeof inv.invoiceNo === "string" &&
        Array.isArray(inv.items)
    ) as PurchaseInvoiceRecord[];
  } catch {
    return [];
  }
}

export function savePurchaseInvoices(invoices: PurchaseInvoiceRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PURCHASE_INVOICES_STORAGE_KEY,
      JSON.stringify(invoices)
    );
  } catch {
    // ignore storage quota errors
  }
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports all purchase invoices (flattened per line item) to UTF-8 BOM CSV for Excel/Sheets.
 */
export function buildPurchaseInvoicesCsv(
  invoices: PurchaseInvoiceRecord[]
): string {
  const headers = [
    "Invoice No",
    "Date",
    "Supplier",
    "Part ID",
    "Part Name",
    "Model Compatibility",
    "Received Qty",
    "Buy Price (BDT)",
    "New Avg Cost (BDT)",
    "Line Total (BDT)",
    "Invoice Courier Fee (BDT)",
    "Invoice Grand Total (BDT)",
    "Logged in Cashbook",
    "Notes",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const inv of invoices) {
    for (const item of inv.items) {
      rows.push(
        [
          inv.invoiceNo,
          inv.date,
          inv.supplierName,
          item.partId,
          item.partName,
          item.modelCompatibility,
          item.receivedQty,
          item.unitBuyPrice,
          item.newUnitPrice,
          item.lineTotal,
          inv.courierFee,
          inv.grandTotal,
          inv.loggedCashbookExpense ? "Yes" : "No",
          inv.notes || "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return `\uFEFF${rows.join("\r\n")}`;
}

import { isBudgetRulesValid } from "./calculations";
import { toShopDateKey } from "./format";
import { evaluateWarranty } from "./warranty";
import {
  CashTransaction,
  CATEGORY_LABELS,
  InventoryPart,
  JobEvent,
  PART_CATEGORY_LABELS,
  LedgerBackupPayload,
  RepairJob,
  ShopSettings,
} from "./types";

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const CSV_FORMULA_TRIGGER_RE = /^[\s]*[=+\-@\t\r]/;

function isFiniteNonNegative(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function sanitizeJobEvents(raw: unknown): Record<string, JobEvent[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const safe: Record<string, JobEvent[]> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key) || !Array.isArray(value)) continue;
    safe[key] = value as JobEvent[];
  }
  return safe;
}

export function buildJsonBackup(
  jobs: RepairJob[],
  jobEvents: Record<string, JobEvent[]>,
  transactions: CashTransaction[],
  settings: ShopSettings,
  inventoryParts: InventoryPart[] = []
): LedgerBackupPayload {
  return {
    schema_version: 1,
    exported_at: new Date().toISOString(),
    app: "mobile-doctor-shop",
    jobs,
    job_events: jobEvents,
    transactions,
    inventory_parts: inventoryParts,
    settings,
  };
}

export function validateJsonBackup(rawText: string): {
  ok: true;
  data: LedgerBackupPayload;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "সঠিক JSON ফাইল নয় (JSON parse error)।" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "ব্যাকআপ ফাইলের ফরম্যাট অবৈধ।" };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.jobs) || !Array.isArray(obj.transactions)) {
    return {
      ok: false,
      error: "ব্যাকআপ ফাইলে অবশ্যই `jobs` এবং `transactions` লিস্ট থাকতে হবে।",
    };
  }

  if (!obj.settings || typeof obj.settings !== "object" || Array.isArray(obj.settings)) {
    return { ok: false, error: "ব্যাকআপ ফাইলে `settings` তথ্য পাওয়া যায়নি।" };
  }

  const settings = obj.settings as ShopSettings;
  if (!settings.rules) {
    return { ok: false, error: "ব্যাকআপের `settings.rules` পাওয়া যায়নি।" };
  }
  const budgetCheck = isBudgetRulesValid(settings.rules);
  if (!budgetCheck.valid) {
    return {
      ok: false,
      error: `ব্যাকআপের বাজেট নিয়মে ত্রুটি: ${budgetCheck.error}`,
    };
  }

  for (const job of obj.jobs) {
    if (!job || typeof job !== "object" || Array.isArray(job)) {
      return { ok: false, error: "একটি জব এন্ট্রির ফরম্যাট অবৈধ।" };
    }
    const j = job as Partial<RepairJob>;
    if (!j.id || !j.customer_name || !j.customer_phone || !j.device_model) {
      return {
        ok: false,
        error: `জব ${j.id || "(অজানা)"} এ প্রয়োজনীয় তথ্য (id, নাম, ফোন, মডেল) নেই।`,
      };
    }
    if (
      (j.service_charge !== undefined && !isFiniteNonNegative(j.service_charge)) ||
      (j.parts_cost !== undefined && !isFiniteNonNegative(j.parts_cost)) ||
      (j.paid_amount !== undefined && !isFiniteNonNegative(j.paid_amount)) ||
      (j.warranty_days !== undefined && !isFiniteNonNegative(j.warranty_days))
    ) {
      return {
        ok: false,
        error: `জব ${j.id} এ অবৈধ বা ঋণাত্মক আর্থিক/ওয়ারেন্টি মান রয়েছে।`,
      };
    }
  }

  for (const tx of obj.transactions) {
    if (!tx || typeof tx !== "object" || Array.isArray(tx)) {
      return { ok: false, error: "একটি ক্যাশবুক এন্ট্রির ফরম্যাট অবৈধ।" };
    }
    const t = tx as Partial<CashTransaction>;
    if (
      !t.id ||
      (t.type !== "income" && t.type !== "expense") ||
      !t.category ||
      !isFiniteNonNegative(t.amount)
    ) {
      return {
        ok: false,
        error: `ক্যাশবুক এন্ট্রি ${t.id || "(অজানা)"} অবৈধ।`,
      };
    }
  }

  const inventoryParts: InventoryPart[] = [];
  if (obj.inventory_parts !== undefined) {
    if (!Array.isArray(obj.inventory_parts)) {
      return { ok: false, error: "ব্যাকআপের `inventory_parts` একটি লিস্ট হতে হবে।" };
    }
    for (const part of obj.inventory_parts) {
      if (!part || typeof part !== "object" || Array.isArray(part)) {
        return { ok: false, error: "একটি পার্টস এন্ট্রির ফরম্যাট অবৈধ।" };
      }
      const p = part as Partial<InventoryPart>;
      if (
        typeof p.id !== "string" ||
        !p.id.trim() ||
        !isFiniteNonNegative(p.qty_in_stock) ||
        !isFiniteNonNegative(p.unit_buy_price) ||
        !isFiniteNonNegative(p.low_stock_threshold)
      ) {
        return {
          ok: false,
          error: `পার্টস এন্ট্রি ${p.id || "(অজানা)"} অবৈধ।`,
        };
      }
      inventoryParts.push(p as InventoryPart);
    }
  }

  return {
    ok: true,
    data: {
      schema_version: 1,
      exported_at:
        typeof obj.exported_at === "string"
          ? obj.exported_at
          : new Date().toISOString(),
      app: "mobile-doctor-shop",
      jobs: obj.jobs as RepairJob[],
      job_events: sanitizeJobEvents(obj.job_events),
      transactions: obj.transactions as CashTransaction[],
      inventory_parts: inventoryParts,
      settings,
    },
  };
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  let str = String(value);
  if (CSV_FORMULA_TRIGGER_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates Excel/Google Sheets compatible UTF-8 BOM CSV for Repair Jobs.
 */
export function buildJobsCsv(jobs: RepairJob[]): string {
  const headers = [
    "Job ID",
    "Seal Code",
    "Intake Date",
    "Delivered Date",
    "Customer Name",
    "Phone",
    "Type",
    "Device Model",
    "Problem",
    "IMEI",
    "Physical Mark",
    "Status",
    "Service Charge (BDT)",
    "Parts Cost (BDT)",
    "Paid (BDT)",
    "Due (BDT)",
    "Net Profit (BDT)",
    "Warranty Days",
    "Warranty Expiry",
    "Warranty Status",
    "Warranty Condition",
    "Notes",
  ];

  const rows = jobs.map((job) => {
    const w = evaluateWarranty(job);
    return [
      job.id,
      job.seal_code || job.id,
      toShopDateKey(job.created_at),
      job.delivered_at ? toShopDateKey(job.delivered_at) : "",
      job.customer_name,
      // Prefix with quote so Excel preserves leading 0 on BD phone numbers
      `'${job.customer_phone}`,
      job.customer_type,
      job.device_model,
      job.problem,
      job.imei ? `'${job.imei}` : "",
      job.device_color_mark || "",
      job.status,
      job.service_charge,
      job.parts_cost,
      job.paid_amount,
      Math.max(0, job.service_charge - job.paid_amount),
      job.service_charge - job.parts_cost,
      job.warranty_days,
      w.expiryDate || "",
      w.verdictText,
      job.warranty_condition,
      job.notes || "",
    ].map(escapeCsvCell);
  });

  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
}

/**
 * Generates Excel/Google Sheets compatible UTF-8 BOM CSV for Cashbook Transactions.
 */
export function buildTransactionsCsv(transactions: CashTransaction[]): string {
  const headers = [
    "ID",
    "Date",
    "Type",
    "Category Key",
    "Category Label",
    "Amount (BDT)",
    "Linked Job ID",
    "Description",
  ];

  const rows = transactions.map((tx) =>
    [
      tx.id,
      tx.date,
      tx.type === "income" ? "Income (আয়)" : "Expense (খরচ)",
      tx.category,
      CATEGORY_LABELS[tx.category] || tx.category,
      tx.amount,
      tx.linked_job_id || "",
      tx.description,
    ].map(escapeCsvCell)
  );

  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates Excel/Google Sheets compatible UTF-8 BOM CSV for Inventory Parts.
 */
export function buildInventoryCsv(parts: InventoryPart[]): string {
  const headers = [
    "Part ID",
    "Part Name",
    "Category",
    "Model Compatibility",
    "Qty In Stock",
    "Unit Buy Price (BDT)",
    "Total Value (BDT)",
    "Low Stock Threshold",
    "Status",
    "Notes",
    "Updated At",
  ];

  const rows = parts.map((p) => {
    const status =
      p.qty_in_stock <= 0
        ? "Out of Stock"
        : p.qty_in_stock <= p.low_stock_threshold
        ? "Low Stock"
        : "In Stock";
    return [
      p.id,
      p.part_name,
      PART_CATEGORY_LABELS[p.category] || p.category,
      p.model_compatibility,
      p.qty_in_stock,
      p.unit_buy_price,
      p.qty_in_stock * p.unit_buy_price,
      p.low_stock_threshold,
      status,
      p.notes || "",
      toShopDateKey(p.updated_at),
    ].map(escapeCsvCell);
  });

  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
}

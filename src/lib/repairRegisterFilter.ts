import { addDaysToDateKey, todayDateKey, toShopDateKey } from "./format";
import { CustomerType, JobStatus, RepairJob } from "./types";
import { evaluateWarranty, searchJobs } from "./warranty";

export type RepairPeriodPreset =
  | "ALL"
  | "TODAY"
  | "LAST_7_DAYS"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "CUSTOM";

export type RepairSortKey =
  | "newest"
  | "oldest"
  | "highest_due"
  | "highest_bill"
  | "highest_profit";

export interface RepairDateRange {
  from: string | null;
  to: string | null;
}

export interface RepairRegisterFilterOptions {
  query?: string;
  statusFilter?: JobStatus | "ALL";
  typeFilter?: CustomerType | "ALL";
  dueOnly?: boolean;
  periodPreset?: RepairPeriodPreset;
  customFrom?: string;
  customTo?: string;
  sortBy?: RepairSortKey;
  today?: string;
}

export interface RepairRegisterTotals {
  bill: number;
  parts: number;
  paid: number;
  due: number;
  profit: number;
}

function getPreviousMonthRange(todayKey: string): RepairDateRange {
  const [yearStr, monthStr] = todayKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return { from: null, to: null };
  }
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const mm = String(prevMonth).padStart(2, "0");
  const dd = String(lastDay).padStart(2, "0");
  return {
    from: `${prevYear}-${mm}-01`,
    to: `${prevYear}-${mm}-${dd}`,
  };
}

export function resolveRepairDateRange(
  preset: RepairPeriodPreset,
  customFrom = "",
  customTo = "",
  today = todayDateKey()
): RepairDateRange {
  if (preset === "TODAY") {
    return { from: today, to: today };
  }
  if (preset === "LAST_7_DAYS") {
    return { from: addDaysToDateKey(today, -6), to: today };
  }
  if (preset === "THIS_MONTH") {
    const monthPrefix = today.slice(0, 7);
    return { from: `${monthPrefix}-01`, to: today };
  }
  if (preset === "LAST_MONTH") {
    return getPreviousMonthRange(today);
  }
  if (preset === "CUSTOM") {
    const from = customFrom.trim() || null;
    const to = customTo.trim() || null;
    if (from && to && from > to) {
      return { from: to, to: from };
    }
    return { from, to };
  }
  return { from: null, to: null };
}

export function filterAndSortRepairJobs(
  jobs: RepairJob[],
  options: RepairRegisterFilterOptions
): RepairJob[] {
  const {
    query = "",
    statusFilter = "ALL",
    typeFilter = "ALL",
    dueOnly = false,
    periodPreset = "ALL",
    customFrom = "",
    customTo = "",
    sortBy = "newest",
    today = todayDateKey(),
  } = options;

  const matched = query.trim()
    ? searchJobs(jobs, query).map((r) => r.job)
    : jobs;

  const range = resolveRepairDateRange(
    periodPreset,
    customFrom,
    customTo,
    today
  );

  const filtered = matched.filter((job) => {
    if (statusFilter !== "ALL" && job.status !== statusFilter) return false;
    if (typeFilter !== "ALL" && job.customer_type !== typeFilter) return false;
    if (dueOnly && job.due_amount <= 0) return false;
    if (range.from || range.to) {
      const dateKey = toShopDateKey(job.created_at);
      if (range.from && dateKey < range.from) return false;
      if (range.to && dateKey > range.to) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === "oldest") {
      return a.created_at.localeCompare(b.created_at);
    }
    if (sortBy === "highest_due") {
      const dueA = Math.max(0, a.service_charge - a.paid_amount);
      const dueB = Math.max(0, b.service_charge - b.paid_amount);
      if (dueB !== dueA) return dueB - dueA;
      return b.created_at.localeCompare(a.created_at);
    }
    if (sortBy === "highest_bill") {
      if (b.service_charge !== a.service_charge) {
        return b.service_charge - a.service_charge;
      }
      return b.created_at.localeCompare(a.created_at);
    }
    if (sortBy === "highest_profit") {
      const profitA = a.service_charge - a.parts_cost;
      const profitB = b.service_charge - b.parts_cost;
      if (profitB !== profitA) return profitB - profitA;
      return b.created_at.localeCompare(a.created_at);
    }
    // default: "newest"
    return b.created_at.localeCompare(a.created_at);
  });
}

export function computeRepairRegisterTotals(
  jobs: RepairJob[]
): RepairRegisterTotals {
  return jobs.reduce(
    (acc, job) => {
      acc.bill += job.service_charge;
      acc.parts += job.parts_cost;
      acc.paid += job.paid_amount;
      acc.due += Math.max(0, job.service_charge - job.paid_amount);
      acc.profit += job.service_charge - job.parts_cost;
      return acc;
    },
    { bill: 0, parts: 0, paid: 0, due: 0, profit: 0 }
  );
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildRepairRegisterCsv(
  jobs: RepairJob[],
  referenceDate: Date | string = new Date()
): string {
  const header = [
    "Job ID",
    "Seal Code",
    "Created Date",
    "Delivered Date",
    "Customer Name",
    "Phone",
    "Type",
    "Device Model",
    "Problem",
    "IMEI",
    "Status",
    "Service Charge (BDT)",
    "Parts Cost (BDT)",
    "Paid (BDT)",
    "Due (BDT)",
    "Net Profit (BDT)",
    "Warranty Status",
  ];

  const rows = jobs.map((job) => {
    const due = Math.max(0, job.service_charge - job.paid_amount);
    const profit = job.service_charge - job.parts_cost;
    const warranty = evaluateWarranty(job, referenceDate);
    return [
      job.id,
      job.seal_code || job.id,
      toShopDateKey(job.created_at),
      job.delivered_at ? toShopDateKey(job.delivered_at) : "",
      job.customer_name,
      job.customer_phone,
      job.customer_type,
      job.device_model,
      job.problem,
      job.imei || "",
      job.status,
      job.service_charge,
      job.parts_cost,
      job.paid_amount,
      due,
      profit,
      warranty.shortBadge,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return `\uFEFF${header.join(",")}\n${rows.join("\n")}`;
}

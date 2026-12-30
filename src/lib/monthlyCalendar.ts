import { CashTransaction, RepairJob } from "./types";

export const BD_WEEKDAY_HEADERS = [
  "শনি",
  "রবি",
  "সোম",
  "মঙ্গল",
  "বুধ",
  "বৃহঃ",
  "শুক্র",
] as const;

export interface CalendarDaySummary {
  dateKey: string; // YYYY-MM-DD
  dayOfMonth: number; // 1..31
  bdWeekdayIndex: number; // 0=Sat .. 6=Fri
  cashIncome: number;
  cashExpense: number;
  netCash: number;
  jobsCreatedCount: number;
  jobsDeliveredCount: number;
  repairNetProfit: number;
  hasActivity: boolean;
  transactions: CashTransaction[];
  deliveredJobs: RepairJob[];
}

export interface MonthlyCalendarReport {
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  daysInMonth: number;
  leadingEmptyCells: number; // 0..6 for Sat-first grid
  days: CalendarDaySummary[];
  totalIncome: number;
  totalExpense: number;
  netCash: number;
  totalJobsCreated: number;
  totalJobsDelivered: number;
  totalRepairProfit: number;
  activeDaysCount: number;
  avgDailyNetCash: number;
  bestDay: CalendarDaySummary | null;
  worstDay: CalendarDaySummary | null;
}

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const m = /^(\d{4})-(\d{2})$/.exec((monthKey || "").trim());
  if (m) {
    const year = Number(m[1]);
    const month = Math.min(12, Math.max(1, Number(m[2])));
    return { year, month };
  }
  const now = new Date();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Converts JS UTC day (0=Sun..6=Sat) into Bangladesh Sat-first column index (0=Sat..6=Fri).
 */
export function toBdWeekdayIndex(jsUtcDay: number): number {
  return (jsUtcDay + 1) % 7;
}

/**
 * Builds a complete Sat–Fri monthly daily cashflow & repair activity calendar grid.
 */
export function computeMonthlyCalendarReport(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  monthKey: string
): MonthlyCalendarReport {
  const { year, month } = parseMonthKey(monthKey);
  const normalizedMonthKey = `${year}-${String(month).padStart(2, "0")}`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDayUtc = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingEmptyCells = toBdWeekdayIndex(firstDayUtc);

  const dayMap = new Map<string, CalendarDaySummary>();
  const days: CalendarDaySummary[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${normalizedMonthKey}-${String(d).padStart(2, "0")}`;
    const jsDay = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
    const summary: CalendarDaySummary = {
      dateKey,
      dayOfMonth: d,
      bdWeekdayIndex: toBdWeekdayIndex(jsDay),
      cashIncome: 0,
      cashExpense: 0,
      netCash: 0,
      jobsCreatedCount: 0,
      jobsDeliveredCount: 0,
      repairNetProfit: 0,
      hasActivity: false,
      transactions: [],
      deliveredJobs: [],
    };
    dayMap.set(dateKey, summary);
    days.push(summary);
  }

  for (const tx of transactions) {
    const dateKey = (tx.date || "").slice(0, 10);
    const bucket = dayMap.get(dateKey);
    if (!bucket) continue;
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (tx.type === "income") {
      bucket.cashIncome += amt;
    } else if (tx.type === "expense") {
      bucket.cashExpense += amt;
    }
    bucket.transactions.push(tx);
  }

  for (const job of jobs) {
    const createdKey = (job.created_at || "").slice(0, 10);
    const createdBucket = dayMap.get(createdKey);
    if (createdBucket) {
      createdBucket.jobsCreatedCount += 1;
    }

    if (job.status === "Delivered" && job.delivered_at) {
      const deliveredKey = job.delivered_at.slice(0, 10);
      const deliveredBucket = dayMap.get(deliveredKey);
      if (deliveredBucket) {
        deliveredBucket.jobsDeliveredCount += 1;
        deliveredBucket.repairNetProfit += Number(job.net_profit) || 0;
        deliveredBucket.deliveredJobs.push(job);
      }
    }
  }

  let totalIncome = 0;
  let totalExpense = 0;
  let totalJobsCreated = 0;
  let totalJobsDelivered = 0;
  let totalRepairProfit = 0;
  let activeDaysCount = 0;
  let bestDay: CalendarDaySummary | null = null;
  let worstDay: CalendarDaySummary | null = null;

  for (const day of days) {
    day.netCash = day.cashIncome - day.cashExpense;
    day.hasActivity =
      day.transactions.length > 0 ||
      day.jobsCreatedCount > 0 ||
      day.jobsDeliveredCount > 0;

    totalIncome += day.cashIncome;
    totalExpense += day.cashExpense;
    totalJobsCreated += day.jobsCreatedCount;
    totalJobsDelivered += day.jobsDeliveredCount;
    totalRepairProfit += day.repairNetProfit;

    if (day.hasActivity) {
      activeDaysCount += 1;
      if (!bestDay || day.netCash > bestDay.netCash) {
        bestDay = day;
      }
      if (!worstDay || day.netCash < worstDay.netCash) {
        worstDay = day;
      }
    }
  }

  const netCash = totalIncome - totalExpense;
  const avgDailyNetCash =
    activeDaysCount > 0 ? Math.round(netCash / activeDaysCount) : 0;

  return {
    monthKey: normalizedMonthKey,
    year,
    month,
    daysInMonth,
    leadingEmptyCells,
    days,
    totalIncome,
    totalExpense,
    netCash,
    totalJobsCreated,
    totalJobsDelivered,
    totalRepairProfit,
    activeDaysCount,
    avgDailyNetCash,
    bestDay,
    worstDay,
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
 * Exports a daily ledger breakdown CSV (UTF-8 BOM) for the selected month.
 */
export function buildMonthlyCalendarCsv(report: MonthlyCalendarReport): string {
  const headers = [
    "Date",
    "Weekday",
    "Cash Income (BDT)",
    "Cash Expense (BDT)",
    "Net Cash (BDT)",
    "Jobs Created",
    "Jobs Delivered",
    "Repair Net Profit (BDT)",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const day of report.days) {
    rows.push(
      [
        day.dateKey,
        BD_WEEKDAY_HEADERS[day.bdWeekdayIndex],
        day.cashIncome,
        day.cashExpense,
        day.netCash,
        day.jobsCreatedCount,
        day.jobsDeliveredCount,
        day.repairNetProfit,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return `\uFEFF${rows.join("\r\n")}`;
}

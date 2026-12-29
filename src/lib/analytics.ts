import { todayDateKey, toShopDateKey } from "./format";
import {
  CashTransaction,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  INCOME_CATEGORIES,
  IncomeCategory,
  InventoryPart,
  RepairJob,
} from "./types";

export type ServiceCategoryKey =
  | "display"
  | "ic_repair"
  | "frp_software"
  | "battery_charging"
  | "accessories"
  | "other";

export const SERVICE_CATEGORY_ORDER: ServiceCategoryKey[] = [
  "display",
  "ic_repair",
  "frp_software",
  "battery_charging",
  "accessories",
  "other",
];

export const SERVICE_CATEGORY_LABELS: Record<ServiceCategoryKey, string> = {
  display: "ডিসপ্লে / টাচ (Display)",
  ic_repair: "আইসি / মাদারবোর্ড (IC Repair)",
  frp_software: "FRP / সফটওয়্যার (FRP & Flash)",
  battery_charging: "ব্যাটারি / চার্জিং (Battery & Port)",
  accessories: "অ্যাক্সেসরিজ বিক্রি (Accessories)",
  other: "অন্যান্য রিপেয়ার (Other)",
};

export type AnalyticsGranularity = "monthly" | "weekly";

/**
 * Period selector key:
 * - "ALL": All time
 * - "LAST_7_DAYS": Rolling last 7 days including referenceDate
 * - "YYYY-MM": Specific calendar month
 */
export type AnalyticsPeriodFilter = "ALL" | "LAST_7_DAYS" | string;

export interface ServiceProfitRow {
  category: ServiceCategoryKey;
  label: string;
  count: number;
  revenue: number;
  partsCost: number;
  netProfit: number;
  marginPct: number;
  avgProfit: number;
  shareOfProfitPct: number;
}

export interface PeriodTrendRow {
  periodKey: string;
  label: string;
  jobCount: number;
  deliveredCount: number;
  repairBilled: number;
  partsCost: number;
  jobNetProfit: number;
  cashIncome: number;
  cashExpense: number;
  netCashflow: number;
  dueAdded: number;
}

export interface CustomerSegmentRow {
  type: "Retail" | "B2B";
  label: string;
  jobCount: number;
  billed: number;
  paid: number;
  due: number;
  partsCost: number;
  netProfit: number;
  marginPct: number;
}

export interface BalanceSheetReport {
  periodKey: AnalyticsPeriodFilter;
  periodLabel: string;
  incomeByCategory: Record<IncomeCategory, number>;
  expenseByCategory: Record<ExpenseCategory, number>;
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  jobCount: number;
  deliveredJobs: number;
  returnedJobs: number;
  activeJobs: number;
  totalBilled: number;
  totalPartsCost: number;
  grossRepairProfit: number;
  avgRepairMarginPct: number;
  collectedFromJobs: number;
  uncollectedPeriodDue: number;
  serviceBreakdown: ServiceProfitRow[];
  topProfitService: ServiceProfitRow | null;
  customerSegments: CustomerSegmentRow[];
  // All-time balance snapshot (current shop financial standing)
  allTimeCashInHand: number;
  retailReceivables: number;
  b2bReceivables: number;
  totalReceivables: number;
  inventoryStockValue: number;
  totalEstimatedEquity: number;
}

/**
 * Classifies a repair job's problem text into a canonical service category.
 */
export function classifyServiceCategory(problem: string): ServiceCategoryKey {
  const text = (problem || "").toLowerCase();

  // Order matters: check IC repair before generic charging/audio words so "Charging IC" -> ic_repair
  if (
    /\b(ic|cpu|emmc|ufs|reball|reballing|dead\s*boot|motherboard|board|pmic|baseband|no\s*service|backlight|short|water\s*damage)\b/.test(
      text
    ) ||
    text.includes("আইসি") ||
    text.includes("মাদারবোর্ড") ||
    text.includes("ডেড")
  ) {
    return "ic_repair";
  }

  if (
    /\b(display|lcd|oled|amoled|touch|glass|screen|combo|folder)\b/.test(
      text
    ) ||
    text.includes("ডিসপ্লে") ||
    text.includes("টাচ") ||
    text.includes("গ্লাস")
  ) {
    return "display";
  }

  if (
    /\b(frp|flash|flashing|software|unlock|bypass|mi\s*account|icloud|pattern|pin\s*lock|hang\s*logo|firmware|bootloop)\b/.test(
      text
    ) ||
    text.includes("সফটওয়্যার") ||
    text.includes("ফ্ল্যাশ") ||
    text.includes("আনলক")
  ) {
    return "frp_software";
  }

  if (
    /\b(battery|charging|charge|port|connector|flex|usb|type-c|c-type|jack|sub\s*board)\b/.test(
      text
    ) ||
    text.includes("ব্যাটারি") ||
    text.includes("চার্জ") ||
    text.includes("পোর্ট")
  ) {
    return "battery_charging";
  }

  if (
    /\b(accessor|charger|cable|cover|case|protector|tempered|earphone|headphone|airpod|neckband|power\s*bank|adapter)\b/.test(
      text
    ) ||
    text.includes("অ্যাক্সেসরিজ") ||
    text.includes("এক্সেসরিজ") ||
    text.includes("চার্জার") ||
    text.includes("কভার")
  ) {
    return "accessories";
  }

  return "other";
}

function parseUtcDate(dateKey: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns the Monday date key (YYYY-MM-DD) for the week containing `dateKey`.
 */
export function getWeekStartDateKey(dateKey: string): string {
  const dt = parseUtcDate(dateKey);
  if (!dt) return dateKey;
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon, ... 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return formatUtcDateKey(dt);
}

/**
 * Returns YYYY-MM-DD for `referenceDateKey` minus `daysBack`.
 */
export function subtractDaysFromDateKey(
  dateKey: string,
  daysBack: number
): string {
  const dt = parseUtcDate(dateKey);
  if (!dt) return dateKey;
  dt.setUTCDate(dt.getUTCDate() - daysBack);
  return formatUtcDateKey(dt);
}

export function getAvailableAnalyticsMonths(
  jobs: RepairJob[],
  transactions: CashTransaction[]
): string[] {
  const months = new Set<string>();
  for (const j of jobs) {
    const m = toShopDateKey(j.created_at).slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) months.add(m);
  }
  for (const t of transactions) {
    const m = (t.date || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) months.add(m);
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

export function isDateKeyInPeriod(
  dateKey: string,
  period: AnalyticsPeriodFilter,
  referenceDateKey: string = todayDateKey()
): boolean {
  if (!dateKey) return false;
  if (period === "ALL") return true;
  if (period === "LAST_7_DAYS") {
    const startKey = subtractDaysFromDateKey(referenceDateKey, 6);
    return dateKey >= startKey && dateKey <= referenceDateKey;
  }
  if (/^\d{4}-\d{2}$/.test(period)) {
    return dateKey.startsWith(period);
  }
  return true;
}

export function formatPeriodLabel(
  period: AnalyticsPeriodFilter,
  referenceDateKey: string = todayDateKey()
): string {
  if (period === "ALL") return "সর্বমোট হিসাব (All Time)";
  if (period === "LAST_7_DAYS") {
    const startKey = subtractDaysFromDateKey(referenceDateKey, 6);
    return `সাপ্তাহিক (${startKey} থেকে ${referenceDateKey})`;
  }
  if (/^\d{4}-\d{2}$/.test(period)) {
    return `মাসিক রিপোর্ট (${period})`;
  }
  return period;
}

/**
 * Computes net profit breakdown by repair service type + cashbook accessories sales.
 */
export function computeServiceProfitBreakdown(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  period: AnalyticsPeriodFilter = "ALL",
  referenceDateKey: string = todayDateKey()
): ServiceProfitRow[] {
  const map = new Map<
    ServiceCategoryKey,
    { count: number; revenue: number; partsCost: number; netProfit: number }
  >();

  for (const key of SERVICE_CATEGORY_ORDER) {
    map.set(key, { count: 0, revenue: 0, partsCost: 0, netProfit: 0 });
  }

  for (const job of jobs) {
    const dateKey = toShopDateKey(job.created_at);
    if (!isDateKeyInPeriod(dateKey, period, referenceDateKey)) continue;
    // Returned jobs are excluded from realized service profit
    if (job.status === "Returned") continue;

    const cat = classifyServiceCategory(job.problem);
    const bucket = map.get(cat)!;
    const rev = Number(job.service_charge) || 0;
    const cost = Number(job.parts_cost) || 0;
    const profit =
      typeof job.net_profit === "number" ? job.net_profit : rev - cost;

    bucket.count += 1;
    bucket.revenue += rev;
    bucket.partsCost += cost;
    bucket.netProfit += profit;
  }

  // Include standalone Cashbook accessories sales (unlinked to a repair job)
  for (const tx of transactions) {
    if (tx.type !== "income" || tx.category !== "accessories") continue;
    if (tx.linked_job_id) continue;
    if (!isDateKeyInPeriod(tx.date, period, referenceDateKey)) continue;

    const bucket = map.get("accessories")!;
    const amt = Number(tx.amount) || 0;
    bucket.count += 1;
    bucket.revenue += amt;
    bucket.netProfit += amt;
  }

  const totalPositiveProfit = Array.from(map.values()).reduce(
    (sum, item) => sum + Math.max(0, item.netProfit),
    0
  );

  const rows: ServiceProfitRow[] = SERVICE_CATEGORY_ORDER.map((category) => {
    const data = map.get(category)!;
    const marginPct =
      data.revenue > 0 ? (data.netProfit / data.revenue) * 100 : 0;
    const avgProfit = data.count > 0 ? data.netProfit / data.count : 0;
    const shareOfProfitPct =
      totalPositiveProfit > 0 && data.netProfit > 0
        ? (data.netProfit / totalPositiveProfit) * 100
        : 0;

    return {
      category,
      label: SERVICE_CATEGORY_LABELS[category],
      count: data.count,
      revenue: data.revenue,
      partsCost: data.partsCost,
      netProfit: data.netProfit,
      marginPct,
      avgProfit,
      shareOfProfitPct,
    };
  });

  // Sort highest net profit first, then by count descending
  rows.sort(
    (a, b) =>
      b.netProfit - a.netProfit ||
      b.revenue - a.revenue ||
      b.count - a.count
  );

  return rows;
}

/**
 * Aggregates monthly or weekly trends across jobs and cashbook transactions.
 */
export function computePeriodTrends(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  granularity: AnalyticsGranularity = "monthly",
  limit = 12
): PeriodTrendRow[] {
  const buckets = new Map<string, PeriodTrendRow>();

  const ensureBucket = (periodKey: string): PeriodTrendRow => {
    let row = buckets.get(periodKey);
    if (!row) {
      row = {
        periodKey,
        label:
          granularity === "monthly" ? periodKey : `সপ্তাহ ${periodKey}`,
        jobCount: 0,
        deliveredCount: 0,
        repairBilled: 0,
        partsCost: 0,
        jobNetProfit: 0,
        cashIncome: 0,
        cashExpense: 0,
        netCashflow: 0,
        dueAdded: 0,
      };
      buckets.set(periodKey, row);
    }
    return row;
  };

  for (const job of jobs) {
    const dateKey = toShopDateKey(job.created_at);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const periodKey =
      granularity === "monthly"
        ? dateKey.slice(0, 7)
        : getWeekStartDateKey(dateKey);

    const row = ensureBucket(periodKey);
    row.jobCount += 1;
    if (job.status === "Delivered") row.deliveredCount += 1;
    if (job.status !== "Returned") {
      row.repairBilled += Number(job.service_charge) || 0;
      row.partsCost += Number(job.parts_cost) || 0;
      row.jobNetProfit += Number(job.net_profit) || 0;
      row.dueAdded += Number(job.due_amount) || 0;
    }
  }

  for (const tx of transactions) {
    const dateKey = tx.date || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const periodKey =
      granularity === "monthly"
        ? dateKey.slice(0, 7)
        : getWeekStartDateKey(dateKey);

    const row = ensureBucket(periodKey);
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      row.cashIncome += amt;
    } else {
      row.cashExpense += amt;
    }
    row.netCashflow = row.cashIncome - row.cashExpense;
  }

  const sorted = Array.from(buckets.values()).sort((a, b) =>
    b.periodKey.localeCompare(a.periodKey)
  );

  return sorted.slice(0, Math.max(1, limit));
}

/**
 * Builds the full Profit & Loss + Balance Sheet report for a selected period.
 */
export function computeBalanceSheet(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  inventoryParts: InventoryPart[],
  period: AnalyticsPeriodFilter = "ALL",
  referenceDateKey: string = todayDateKey()
): BalanceSheetReport {
  const incomeByCategory: Record<IncomeCategory, number> = {
    repair: 0,
    accessories: 0,
    other_income: 0,
  };
  const expenseByCategory: Record<ExpenseCategory, number> = {
    parts: 0,
    tools: 0,
    rent: 0,
    personal: 0,
    emergency: 0,
  };

  let allTimeIncome = 0;
  let allTimeExpense = 0;

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      allTimeIncome += amt;
    } else {
      allTimeExpense += amt;
    }

    if (!isDateKeyInPeriod(tx.date, period, referenceDateKey)) continue;

    if (
      tx.type === "income" &&
      INCOME_CATEGORIES.includes(tx.category as IncomeCategory)
    ) {
      incomeByCategory[tx.category as IncomeCategory] += amt;
    } else if (
      tx.type === "expense" &&
      EXPENSE_CATEGORIES.includes(tx.category as ExpenseCategory)
    ) {
      expenseByCategory[tx.category as ExpenseCategory] += amt;
    }
  }

  const totalIncome = INCOME_CATEGORIES.reduce(
    (s, c) => s + incomeByCategory[c],
    0
  );
  const totalExpense = EXPENSE_CATEGORIES.reduce(
    (s, c) => s + expenseByCategory[c],
    0
  );
  const netCashflow = totalIncome - totalExpense;

  let jobCount = 0;
  let deliveredJobs = 0;
  let returnedJobs = 0;
  let activeJobs = 0;
  let totalBilled = 0;
  let totalPartsCost = 0;
  let grossRepairProfit = 0;
  let collectedFromJobs = 0;
  let uncollectedPeriodDue = 0;

  const segmentAcc: Record<
    "Retail" | "B2B",
    {
      jobCount: number;
      billed: number;
      paid: number;
      due: number;
      partsCost: number;
      netProfit: number;
    }
  > = {
    Retail: { jobCount: 0, billed: 0, paid: 0, due: 0, partsCost: 0, netProfit: 0 },
    B2B: { jobCount: 0, billed: 0, paid: 0, due: 0, partsCost: 0, netProfit: 0 },
  };

  let retailReceivables = 0;
  let b2bReceivables = 0;

  for (const job of jobs) {
    const due = Number(job.due_amount) || 0;
    if (job.status !== "Returned" && due > 0) {
      if (job.customer_type === "B2B") {
        b2bReceivables += due;
      } else {
        retailReceivables += due;
      }
    }

    const dateKey = toShopDateKey(job.created_at);
    if (!isDateKeyInPeriod(dateKey, period, referenceDateKey)) continue;

    jobCount += 1;
    if (job.status === "Delivered") deliveredJobs += 1;
    else if (job.status === "Returned") returnedJobs += 1;
    else activeJobs += 1;

    if (job.status !== "Returned") {
      const billed = Number(job.service_charge) || 0;
      const parts = Number(job.parts_cost) || 0;
      const paid = Number(job.paid_amount) || 0;
      const profit =
        typeof job.net_profit === "number" ? job.net_profit : billed - parts;

      totalBilled += billed;
      totalPartsCost += parts;
      grossRepairProfit += profit;
      collectedFromJobs += paid;
      uncollectedPeriodDue += due;

      const seg = segmentAcc[job.customer_type === "B2B" ? "B2B" : "Retail"];
      seg.jobCount += 1;
      seg.billed += billed;
      seg.paid += paid;
      seg.due += due;
      seg.partsCost += parts;
      seg.netProfit += profit;
    }
  }

  const avgRepairMarginPct =
    totalBilled > 0 ? (grossRepairProfit / totalBilled) * 100 : 0;

  const customerSegments: CustomerSegmentRow[] = (
    [
      { type: "Retail" as const, label: "রিটেইল কাস্টমার (Retail)" },
      { type: "B2B" as const, label: "B2B পার্টনার দোকান (B2B)" },
    ] as const
  ).map(({ type, label }) => {
    const s = segmentAcc[type];
    return {
      type,
      label,
      ...s,
      marginPct: s.billed > 0 ? (s.netProfit / s.billed) * 100 : 0,
    };
  });

  const serviceBreakdown = computeServiceProfitBreakdown(
    jobs,
    transactions,
    period,
    referenceDateKey
  );
  const topProfitService =
    serviceBreakdown.find((row) => row.count > 0 && row.netProfit > 0) || null;

  const allTimeCashInHand = allTimeIncome - allTimeExpense;
  const totalReceivables = retailReceivables + b2bReceivables;
  const inventoryStockValue = inventoryParts.reduce(
    (sum, part) =>
      sum + (Number(part.qty_in_stock) || 0) * (Number(part.unit_buy_price) || 0),
    0
  );
  const totalEstimatedEquity =
    allTimeCashInHand + totalReceivables + inventoryStockValue;

  return {
    periodKey: period,
    periodLabel: formatPeriodLabel(period, referenceDateKey),
    incomeByCategory,
    expenseByCategory,
    totalIncome,
    totalExpense,
    netCashflow,
    jobCount,
    deliveredJobs,
    returnedJobs,
    activeJobs,
    totalBilled,
    totalPartsCost,
    grossRepairProfit,
    avgRepairMarginPct,
    collectedFromJobs,
    uncollectedPeriodDue,
    serviceBreakdown,
    topProfitService,
    customerSegments,
    allTimeCashInHand,
    retailReceivables,
    b2bReceivables,
    totalReceivables,
    inventoryStockValue,
    totalEstimatedEquity,
  };
}

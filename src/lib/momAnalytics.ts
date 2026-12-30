import {
  AnalyticsPeriodFilter,
  SERVICE_CATEGORY_LABELS,
  SERVICE_CATEGORY_ORDER,
  ServiceCategoryKey,
  computeBalanceSheet,
} from "./analytics";
import { formatBDT } from "./format";
import { CashTransaction, InventoryPart, RepairJob } from "./types";

export type MomMetricKey =
  | "income"
  | "expense"
  | "netCashflow"
  | "repairProfit"
  | "jobCount"
  | "avgTicket";

export type MomTrend = "positive" | "negative" | "neutral";

export interface MomMetricRow {
  key: MomMetricKey;
  labelBn: string;
  labelEn: string;
  unit: "bdt" | "count";
  higherIsBetter: boolean;
  currentValue: number;
  previousValue: number;
  delta: number;
  deltaPct: number | null;
  trend: MomTrend;
}

export interface MomServiceShiftRow {
  category: ServiceCategoryKey;
  label: string;
  currentCount: number;
  previousCount: number;
  currentProfit: number;
  previousProfit: number;
  profitDelta: number;
  profitDeltaPct: number | null;
}

export interface MomComparisonReport {
  currentMonth: string;
  previousMonth: string;
  metrics: MomMetricRow[];
  serviceShifts: MomServiceShiftRow[];
  topGrowthCategory: MomServiceShiftRow | null;
  topDeclineCategory: MomServiceShiftRow | null;
  insightBn: string;
}

export function isYearMonthKey(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

export function getPreviousMonthKey(monthKey: string): string {
  if (!isYearMonthKey(monthKey)) return "";
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return "";
  }
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

export function computeDeltaPct(
  current: number,
  previous: number
): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

function classifyTrend(delta: number, higherIsBetter: boolean): MomTrend {
  if (delta === 0) return "neutral";
  if (higherIsBetter) {
    return delta > 0 ? "positive" : "negative";
  }
  return delta < 0 ? "positive" : "negative";
}

function makeMetricRow(
  key: MomMetricKey,
  labelBn: string,
  labelEn: string,
  unit: "bdt" | "count",
  higherIsBetter: boolean,
  currentValue: number,
  previousValue: number
): MomMetricRow {
  const delta = Math.round((currentValue - previousValue) * 100) / 100;
  return {
    key,
    labelBn,
    labelEn,
    unit,
    higherIsBetter,
    currentValue,
    previousValue,
    delta,
    deltaPct: computeDeltaPct(currentValue, previousValue),
    trend: classifyTrend(delta, higherIsBetter),
  };
}

export function resolveDefaultComparisonMonths(
  availableMonths: string[],
  selectedPeriod: AnalyticsPeriodFilter
): { currentMonth: string; previousMonth: string } {
  const currentMonth = isYearMonthKey(selectedPeriod)
    ? selectedPeriod
    : availableMonths[0] || "";
  if (!currentMonth) {
    return { currentMonth: "", previousMonth: "" };
  }
  const calendarPrev = getPreviousMonthKey(currentMonth);
  if (availableMonths.includes(calendarPrev)) {
    return { currentMonth, previousMonth: calendarPrev };
  }
  const fallback = availableMonths.find((m) => m !== currentMonth);
  return {
    currentMonth,
    previousMonth: fallback || calendarPrev,
  };
}

export function computeMomComparison(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  inventoryParts: InventoryPart[],
  currentMonth: string,
  previousMonth: string
): MomComparisonReport {
  const cur = computeBalanceSheet(jobs, transactions, inventoryParts, currentMonth);
  const prev = computeBalanceSheet(jobs, transactions, inventoryParts, previousMonth);

  const curAvgTicket = cur.jobCount > 0 ? Math.round(cur.totalBilled / cur.jobCount) : 0;
  const prevAvgTicket = prev.jobCount > 0 ? Math.round(prev.totalBilled / prev.jobCount) : 0;

  const metrics: MomMetricRow[] = [
    makeMetricRow(
      "income",
      "নগদ আয়",
      "Cash Income",
      "bdt",
      true,
      cur.totalIncome,
      prev.totalIncome
    ),
    makeMetricRow(
      "expense",
      "মোট খরচ",
      "Total Expense",
      "bdt",
      false,
      cur.totalExpense,
      prev.totalExpense
    ),
    makeMetricRow(
      "netCashflow",
      "নিট ক্যাশ উদ্বৃত্ত",
      "Net Cashflow",
      "bdt",
      true,
      cur.netCashflow,
      prev.netCashflow
    ),
    makeMetricRow(
      "repairProfit",
      "রিপেয়ার নিট লাভ",
      "Job Net Profit",
      "bdt",
      true,
      cur.grossRepairProfit,
      prev.grossRepairProfit
    ),
    makeMetricRow(
      "jobCount",
      "মোট জব সংখ্যা",
      "Total Jobs",
      "count",
      true,
      cur.jobCount,
      prev.jobCount
    ),
    makeMetricRow(
      "avgTicket",
      "গড় জব বিল",
      "Avg Ticket",
      "bdt",
      true,
      curAvgTicket,
      prevAvgTicket
    ),
  ];

  const curMap = new Map(cur.serviceBreakdown.map((r) => [r.category, r]));
  const prevMap = new Map(prev.serviceBreakdown.map((r) => [r.category, r]));

  const serviceShifts: MomServiceShiftRow[] = SERVICE_CATEGORY_ORDER.map((cat) => {
    const c = curMap.get(cat);
    const p = prevMap.get(cat);
    const currentCount = c?.count ?? 0;
    const previousCount = p?.count ?? 0;
    const currentProfit = c?.netProfit ?? 0;
    const previousProfit = p?.netProfit ?? 0;
    const profitDelta = currentProfit - previousProfit;
    return {
      category: cat,
      label: SERVICE_CATEGORY_LABELS[cat],
      currentCount,
      previousCount,
      currentProfit,
      previousProfit,
      profitDelta,
      profitDeltaPct: computeDeltaPct(currentProfit, previousProfit),
    };
  })
    .filter(
      (r) =>
        r.currentCount > 0 ||
        r.previousCount > 0 ||
        r.currentProfit !== 0 ||
        r.previousProfit !== 0
    )
    .sort((a, b) => Math.abs(b.profitDelta) - Math.abs(a.profitDelta));

  const growthCandidates = serviceShifts.filter((r) => r.profitDelta > 0);
  const declineCandidates = serviceShifts.filter((r) => r.profitDelta < 0);

  const topGrowthCategory =
    growthCandidates.sort((a, b) => b.profitDelta - a.profitDelta)[0] || null;
  const topDeclineCategory =
    declineCandidates.sort((a, b) => a.profitDelta - b.profitDelta)[0] || null;

  const profitMetric = metrics.find((m) => m.key === "repairProfit")!;
  let insightBn: string;
  if (profitMetric.currentValue === 0 && profitMetric.previousValue === 0) {
    insightBn = `${currentMonth} এবং ${previousMonth} মাসে তুলনা করার মতো পর্যাপ্ত রিপেয়ার ডেটা নেই।`;
  } else if (profitMetric.delta > 0) {
    const pctText =
      profitMetric.deltaPct !== null ? ` (+${profitMetric.deltaPct}%)` : "";
    const driver = topGrowthCategory
      ? ` সবচেয়ে বেশি অবদান রেখেছে ${topGrowthCategory.label} (+${formatBDT(topGrowthCategory.profitDelta)})।`
      : "";
    insightBn = `${currentMonth} মাসে ${previousMonth}-এর তুলনায় রিপেয়ার নিট লাভ ${formatBDT(profitMetric.delta)}${pctText} বেড়েছে।${driver}`;
  } else if (profitMetric.delta < 0) {
    const pctText =
      profitMetric.deltaPct !== null ? ` (${profitMetric.deltaPct}%)` : "";
    const driver = topDeclineCategory
      ? ` সবচেয়ে বেশি কমেছে ${topDeclineCategory.label} (${formatBDT(topDeclineCategory.profitDelta)})।`
      : "";
    insightBn = `${currentMonth} মাসে ${previousMonth}-এর তুলনায় রিপেয়ার নিট লাভ ${formatBDT(Math.abs(profitMetric.delta))}${pctText} কমেছে।${driver}`;
  } else {
    insightBn = `${currentMonth} এবং ${previousMonth} মাসে রিপেয়ার নিট লাভ সমান (${formatBDT(profitMetric.currentValue)}) রয়েছে।`;
  }

  return {
    currentMonth,
    previousMonth,
    metrics,
    serviceShifts,
    topGrowthCategory,
    topDeclineCategory,
    insightBn,
  };
}

function csvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildMomComparisonCsv(report: MomComparisonReport): string {
  const lines: string[] = [
    ["Section", "Metric / Category", report.previousMonth, report.currentMonth, "Delta", "Delta %"].join(","),
  ];

  for (const m of report.metrics) {
    lines.push(
      [
        "KPI",
        `${m.labelBn} (${m.labelEn})`,
        m.previousValue,
        m.currentValue,
        m.delta,
        m.deltaPct === null ? "N/A" : `${m.deltaPct}%`,
      ]
        .map(csvCell)
        .join(",")
    );
  }

  for (const s of report.serviceShifts) {
    lines.push(
      [
        "Service Shift",
        s.label,
        s.previousProfit,
        s.currentProfit,
        s.profitDelta,
        s.profitDeltaPct === null ? "N/A" : `${s.profitDeltaPct}%`,
      ]
        .map(csvCell)
        .join(",")
    );
  }

  return `\uFEFF${lines.join("\n")}`;
}

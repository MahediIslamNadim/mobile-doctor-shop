import {
  BudgetBucketStatus,
  computeBudgetBuckets,
  MicroscopeFundStatus,
} from "./calculations";
import { todayDateKey, toShopDateKey } from "./format";
import { addDaysToDateKey, MicroscopeForecastReport } from "./microscopeForecast";
import { BudgetRules, CATEGORY_LABELS, CashTransaction } from "./types";

export type BudgetPeriodPreset = "all" | "this_month" | "last_month" | "last_30_days";

export const BUDGET_PERIOD_LABELS: Record<BudgetPeriodPreset, string> = {
  all: "সব সময়",
  this_month: "এই মাস",
  last_month: "গত মাস",
  last_30_days: "গত ৩০ দিন",
};

export interface BudgetPeriodBounds {
  startDate: string | null;
  endDate: string | null;
}

export interface BudgetPeriodSummary {
  period: BudgetPeriodPreset;
  periodLabel: string;
  startDate: string | null;
  endDate: string | null;
  transactionCount: number;
  totalIncome: number;
  totalAllocated: number;
  totalSpent: number;
  netRemaining: number;
  overallUtilizationPct: number;
  buckets: BudgetBucketStatus[];
  overspentCount: number;
  warningCount: number;
  safeCount: number;
  overspentCategories: BudgetBucketStatus[];
  totalOverspentAmount: number;
}

function getTxDateKey(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 10);
  }
  return toShopDateKey(dateStr);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function getBudgetPeriodBounds(
  period: BudgetPeriodPreset,
  referenceDateKey: string = todayDateKey()
): BudgetPeriodBounds {
  if (period === "all") {
    return { startDate: null, endDate: null };
  }

  const [yRaw, mRaw] = referenceDateKey.split("-").map(Number);
  const year = yRaw || 2026;
  const month = mRaw || 1;

  if (period === "this_month") {
    const startDate = `${year}-${pad2(month)}-01`;
    return { startDate, endDate: referenceDateKey };
  }

  if (period === "last_month") {
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    return {
      startDate: `${prevYear}-${pad2(prevMonth)}-01`,
      endDate: `${prevYear}-${pad2(prevMonth)}-${pad2(lastDay)}`,
    };
  }

  // last_30_days (inclusive of referenceDateKey: 30 calendar days)
  return {
    startDate: addDaysToDateKey(referenceDateKey, -29),
    endDate: referenceDateKey,
  };
}

export function filterTransactionsByBudgetPeriod(
  transactions: CashTransaction[],
  period: BudgetPeriodPreset,
  referenceDateKey: string = todayDateKey()
): CashTransaction[] {
  if (period === "all") {
    return transactions;
  }

  const { startDate, endDate } = getBudgetPeriodBounds(period, referenceDateKey);
  return transactions.filter((tx) => {
    const key = getTxDateKey(tx.date);
    if (startDate && key < startDate) return false;
    if (endDate && key > endDate) return false;
    return true;
  });
}

export function computeBudgetPeriodSummary(
  transactions: CashTransaction[],
  rules: BudgetRules,
  period: BudgetPeriodPreset = "all",
  referenceDateKey: string = todayDateKey()
): BudgetPeriodSummary {
  const bounds = getBudgetPeriodBounds(period, referenceDateKey);
  const scopedTransactions = filterTransactionsByBudgetPeriod(
    transactions,
    period,
    referenceDateKey
  );

  const totalIncome = scopedTransactions
    .filter((tx) => tx.type === "income")
    .reduce((sum, tx) => sum + Math.max(0, Number(tx.amount) || 0), 0);

  const buckets = computeBudgetBuckets(scopedTransactions, rules);
  const totalAllocated = buckets.reduce((sum, b) => sum + b.allocated, 0);
  const totalSpent = buckets.reduce((sum, b) => sum + b.spent, 0);
  const netRemaining = totalAllocated - totalSpent;
  const overallUtilizationPct =
    totalAllocated > 0 ? (totalSpent / totalAllocated) * 100 : totalSpent > 0 ? 100 : 0;

  const overspentCategories = buckets.filter((b) => b.overspent);
  const overspentCount = overspentCategories.length;
  const warningCount = buckets.filter(
    (b) => !b.overspent && b.utilizationPct >= 85
  ).length;
  const safeCount = buckets.length - overspentCount - warningCount;
  const totalOverspentAmount = overspentCategories.reduce(
    (sum, b) => sum + b.overspentAmount,
    0
  );

  return {
    period,
    periodLabel: BUDGET_PERIOD_LABELS[period],
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    transactionCount: scopedTransactions.length,
    totalIncome,
    totalAllocated,
    totalSpent,
    netRemaining,
    overallUtilizationPct,
    buckets,
    overspentCount,
    warningCount,
    safeCount,
    overspentCategories,
    totalOverspentAmount,
  };
}

export function escapeBudgetCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildBudgetLedgerCsv(
  summary: BudgetPeriodSummary,
  fund: MicroscopeFundStatus,
  forecast: MicroscopeForecastReport
): string {
  const lines: string[] = [];

  lines.push(
    [
      "সময়কাল (Period)",
      "খাত (Category)",
      "বরাদ্দ (%)",
      "মোট বরাদ্দ (BDT)",
      "মোট খরচ (BDT)",
      "অবশিষ্ট / অতিরিক্ত (BDT)",
      "ব্যবহারের হার (%)",
      "অবস্থা (Status)",
    ]
      .map(escapeBudgetCsvCell)
      .join(",")
  );

  const periodRange =
    summary.startDate && summary.endDate
      ? `${summary.periodLabel} (${summary.startDate} to ${summary.endDate})`
      : summary.periodLabel;

  for (const b of summary.buckets) {
    const isWarning = !b.overspent && b.utilizationPct >= 85;
    const statusLabel = b.overspent
      ? "সীমা অতিক্রম"
      : isWarning
      ? "সতর্কতা"
      : "নিরাপদ";

    lines.push(
      [
        periodRange,
        CATEGORY_LABELS[b.category],
        b.percent,
        Math.round(b.allocated),
        Math.round(b.spent),
        Math.round(b.remaining),
        Math.round(b.utilizationPct),
        statusLabel,
      ]
        .map(escapeBudgetCsvCell)
        .join(",")
    );
  }

  lines.push(
    [
      periodRange,
      "মোট (Total)",
      summary.buckets.reduce((s, b) => s + b.percent, 0),
      Math.round(summary.totalAllocated),
      Math.round(summary.totalSpent),
      Math.round(summary.netRemaining),
      Math.round(summary.overallUtilizationPct),
      summary.overspentCount > 0 ? `${summary.overspentCount} খাত অতিক্রম` : "সকল খাত নিরাপদ",
    ]
      .map(escapeBudgetCsvCell)
      .join(",")
  );

  lines.push("");
  lines.push(
    ["Microscope Fund Metric", "Value"].map(escapeBudgetCsvCell).join(",")
  );
  lines.push(
    ["বর্তমান জমানো ফান্ড (BDT)", Math.round(fund.currentFund)]
      .map(escapeBudgetCsvCell)
      .join(",")
  );
  lines.push(
    ["লক্ষ্যমাত্রা (BDT)", Math.round(fund.goal)].map(escapeBudgetCsvCell).join(",")
  );
  lines.push(
    ["বাকি (BDT)", Math.round(fund.remainingToGoal)]
      .map(escapeBudgetCsvCell)
      .join(",")
  );
  lines.push(
    ["সম্পন্ন (%)", `${fund.progressPct.toFixed(1)}%`]
      .map(escapeBudgetCsvCell)
      .join(",")
  );
  lines.push(
    ["দৈনিক টুলস সঞ্চয় গতি (গত ৩০ দিন, BDT/দিন)", Math.round(forecast.dailyToolsPace)]
      .map(escapeBudgetCsvCell)
      .join(",")
  );
  lines.push(
    [
      "সম্ভাব্য লক্ষ্য অর্জনের তারিখ (ETA)",
      forecast.isGoalReached
        ? "লক্ষ্য অর্জিত"
        : forecast.projectedGoalDate
        ? `${forecast.projectedGoalDate} (~${forecast.estimatedDaysToGoal} দিন)`
        : "পর্যাপ্ত ডাটা নেই",
    ]
      .map(escapeBudgetCsvCell)
      .join(",")
  );

  return `\uFEFF${lines.join("\n")}`;
}

import { AnalyticsPeriodFilter } from "./analytics";
import { todayDateKey, toShopDateKey } from "./format";
import {
  CATEGORY_SHORT_LABELS,
  CashTransaction,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  RepairJob,
} from "./types";

export interface ExpenseCategoryRow {
  category: ExpenseCategory;
  label: string;
  amount: number;
  count: number;
  sharePct: number;
  prevAmount: number | null;
  deltaPct: number | null;
}

export interface ExpenseAnalyticsReport {
  period: AnalyticsPeriodFilter;
  prevPeriod: string | null;
  totalExpense: number;
  prevTotalExpense: number | null;
  expenseChangePct: number | null;
  totalIncome: number;
  expenseToIncomePct: number;
  operatingOverhead: number;
  grossRepairProfit: number;
  activeJobCount: number;
  avgProfitPerJob: number;
  breakEvenCoveragePct: number;
  isBreakEvenReached: boolean;
  remainingToBreakEven: number;
  estimatedJobsToBreakEven: number | null;
  categories: ExpenseCategoryRow[];
  topExpenses: CashTransaction[];
}

export function getPreviousMonthKey(
  period: AnalyticsPeriodFilter
): string | null {
  if (period === "ALL" || period === "LAST_7_DAYS") return null;
  const match = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || month < 1 || month > 12) return null;
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

function getDateKeyFromTx(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 10);
  }
  return toShopDateKey(dateStr);
}

function subtractDaysFromDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function matchesPeriodDate(
  dateKey: string,
  period: AnalyticsPeriodFilter,
  cutoff7d: string
): boolean {
  if (period === "ALL") return true;
  if (period === "LAST_7_DAYS") {
    return dateKey >= cutoff7d;
  }
  return dateKey.slice(0, 7) === period;
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / previous) * 100);
}

export function computeExpenseAnalytics(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  period: AnalyticsPeriodFilter,
  topLimit = 5,
  referenceDateKey: string = todayDateKey()
): ExpenseAnalyticsReport {
  const prevPeriod = getPreviousMonthKey(period);
  const cutoff7d = subtractDaysFromDateKey(referenceDateKey, 6);

  let totalExpense = 0;
  let totalIncome = 0;
  let operatingOverhead = 0;
  let prevTotalExpense = prevPeriod ? 0 : null;

  const catTotals = new Map<ExpenseCategory, { amount: number; count: number }>();
  const prevCatTotals = new Map<ExpenseCategory, number>();
  for (const cat of EXPENSE_CATEGORIES) {
    catTotals.set(cat, { amount: 0, count: 0 });
    prevCatTotals.set(cat, 0);
  }

  const periodExpenses: CashTransaction[] = [];

  for (const tx of transactions) {
    const amount = Math.max(0, Number(tx.amount) || 0);
    const txDate = getDateKeyFromTx(tx.date);

    if (matchesPeriodDate(txDate, period, cutoff7d)) {
      if (tx.type === "income") {
        totalIncome += amount;
      } else if (tx.type === "expense") {
        totalExpense += amount;
        periodExpenses.push(tx);
        const cat = tx.category as ExpenseCategory;
        if (catTotals.has(cat)) {
          const entry = catTotals.get(cat)!;
          entry.amount += amount;
          entry.count += 1;
        }
        if (cat !== "parts") {
          operatingOverhead += amount;
        }
      }
    } else if (
      prevPeriod &&
      txDate.slice(0, 7) === prevPeriod &&
      tx.type === "expense"
    ) {
      prevTotalExpense = (prevTotalExpense ?? 0) + amount;
      const cat = tx.category as ExpenseCategory;
      if (prevCatTotals.has(cat)) {
        prevCatTotals.set(cat, (prevCatTotals.get(cat) ?? 0) + amount);
      }
    }
  }

  let grossRepairProfit = 0;
  let activeJobCount = 0;
  for (const job of jobs) {
    if (job.status === "Returned") continue;
    const jobDate = toShopDateKey(job.created_at);
    if (!matchesPeriodDate(jobDate, period, cutoff7d)) continue;
    const charge = Math.max(0, Number(job.service_charge) || 0);
    const parts = Math.max(0, Number(job.parts_cost) || 0);
    grossRepairProfit += Math.max(0, charge - parts);
    activeJobCount += 1;
  }

  const avgProfitPerJob =
    activeJobCount > 0 ? Math.round(grossRepairProfit / activeJobCount) : 0;

  const isBreakEvenReached = grossRepairProfit >= operatingOverhead;
  const remainingToBreakEven = Math.max(0, operatingOverhead - grossRepairProfit);

  let breakEvenCoveragePct = 0;
  if (operatingOverhead <= 0) {
    breakEvenCoveragePct = grossRepairProfit > 0 ? 100 : 0;
  } else {
    breakEvenCoveragePct = Math.round(
      (grossRepairProfit / operatingOverhead) * 100
    );
  }

  let estimatedJobsToBreakEven: number | null = null;
  if (remainingToBreakEven === 0) {
    estimatedJobsToBreakEven = 0;
  } else if (avgProfitPerJob > 0) {
    estimatedJobsToBreakEven = Math.ceil(remainingToBreakEven / avgProfitPerJob);
  }

  const expenseToIncomePct =
    totalIncome > 0 ? Math.round((totalExpense / totalIncome) * 100) : 0;

  const expenseChangePct =
    prevTotalExpense !== null
      ? computeDeltaPct(totalExpense, prevTotalExpense)
      : null;

  const categories: ExpenseCategoryRow[] = EXPENSE_CATEGORIES.map((cat) => {
    const entry = catTotals.get(cat)!;
    const sharePct =
      totalExpense > 0 ? Math.round((entry.amount / totalExpense) * 100) : 0;
    const prevAmount = prevPeriod ? (prevCatTotals.get(cat) ?? 0) : null;
    const deltaPct =
      prevAmount !== null ? computeDeltaPct(entry.amount, prevAmount) : null;
    return {
      category: cat,
      label: CATEGORY_SHORT_LABELS[cat],
      amount: entry.amount,
      count: entry.count,
      sharePct,
      prevAmount,
      deltaPct,
    };
  }).sort((a, b) => b.amount - a.amount);

  const topExpenses = [...periodExpenses]
    .sort((a, b) => {
      const diff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
      if (diff !== 0) return diff;
      return b.date.localeCompare(a.date);
    })
    .slice(0, Math.max(0, topLimit));

  return {
    period,
    prevPeriod,
    totalExpense,
    prevTotalExpense,
    expenseChangePct,
    totalIncome,
    expenseToIncomePct,
    operatingOverhead,
    grossRepairProfit,
    activeJobCount,
    avgProfitPerJob,
    breakEvenCoveragePct,
    isBreakEvenReached,
    remainingToBreakEven,
    estimatedJobsToBreakEven,
    categories,
    topExpenses,
  };
}

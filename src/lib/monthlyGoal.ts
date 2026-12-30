import { todayDateKey, toShopDateKey } from "@/lib/format";
import type { CashTransaction, RepairJob } from "@/lib/types";

export const MONTHLY_GOAL_STORAGE_KEY = "mobile_doctor_monthly_goal_v1";

export interface MonthlyGoalConfig {
  incomeTarget: number;
  profitTarget: number;
}

export const DEFAULT_MONTHLY_GOAL_CONFIG: MonthlyGoalConfig = {
  incomeTarget: 60000,
  profitTarget: 30000,
};

export type GoalPaceStatus = "AHEAD" | "ON_TRACK" | "BEHIND";

export interface MonthlyGoalProgress {
  monthKey: string;
  daysInMonth: number;
  daysElapsed: number;
  daysRemaining: number;
  expectedPacePct: number;
  incomeTarget: number;
  profitTarget: number;
  monthCashIncome: number;
  monthCashExpense: number;
  monthNetCashflow: number;
  monthRepairProfit: number;
  monthJobCount: number;
  monthDeliveredCount: number;
  incomeProgressPct: number;
  profitProgressPct: number;
  incomeRemaining: number;
  profitRemaining: number;
  currentDailyIncomeAvg: number;
  currentDailyProfitAvg: number;
  requiredDailyIncomeRemaining: number;
  requiredDailyProfitRemaining: number;
  projectedMonthEndIncome: number;
  projectedMonthEndProfit: number;
  paceStatus: GoalPaceStatus;
}

export function getDaysInMonth(year: number, month1Based: number): number {
  if (!Number.isFinite(year) || !Number.isFinite(month1Based)) return 30;
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function loadMonthlyGoalConfig(): MonthlyGoalConfig {
  if (typeof window === "undefined") {
    return DEFAULT_MONTHLY_GOAL_CONFIG;
  }
  try {
    const raw = window.localStorage.getItem(MONTHLY_GOAL_STORAGE_KEY);
    if (!raw) return DEFAULT_MONTHLY_GOAL_CONFIG;
    const parsed = JSON.parse(raw) as Partial<MonthlyGoalConfig>;
    const incomeTarget =
      typeof parsed.incomeTarget === "number" && Number.isFinite(parsed.incomeTarget) && parsed.incomeTarget >= 0
        ? Math.round(parsed.incomeTarget)
        : DEFAULT_MONTHLY_GOAL_CONFIG.incomeTarget;
    const profitTarget =
      typeof parsed.profitTarget === "number" && Number.isFinite(parsed.profitTarget) && parsed.profitTarget >= 0
        ? Math.round(parsed.profitTarget)
        : DEFAULT_MONTHLY_GOAL_CONFIG.profitTarget;
    return { incomeTarget, profitTarget };
  } catch {
    return DEFAULT_MONTHLY_GOAL_CONFIG;
  }
}

export function saveMonthlyGoalConfig(config: MonthlyGoalConfig): MonthlyGoalConfig {
  const sanitized: MonthlyGoalConfig = {
    incomeTarget: Math.max(0, Math.round(Number(config.incomeTarget) || 0)),
    profitTarget: Math.max(0, Math.round(Number(config.profitTarget) || 0)),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MONTHLY_GOAL_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
  return sanitized;
}

export function computeMonthlyGoalProgress(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  config: MonthlyGoalConfig = DEFAULT_MONTHLY_GOAL_CONFIG,
  referenceDateKey: string = todayDateKey()
): MonthlyGoalProgress {
  const parts = referenceDateKey.split("-").map((v) => Number(v));
  const year = Number.isFinite(parts[0]) ? parts[0] : 2026;
  const month = Number.isFinite(parts[1]) ? parts[1] : 1;
  const rawDay = Number.isFinite(parts[2]) ? parts[2] : 1;

  const monthKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
  const daysInMonth = getDaysInMonth(year, month);
  const daysElapsed = Math.min(daysInMonth, Math.max(1, rawDay));
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);
  const expectedPacePct = Math.round((daysElapsed / daysInMonth) * 100);

  let monthCashIncome = 0;
  let monthCashExpense = 0;
  for (const tx of transactions) {
    if (!tx.date || !tx.date.startsWith(monthKey)) continue;
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      monthCashIncome += amt;
    } else if (tx.type === "expense") {
      monthCashExpense += amt;
    }
  }
  const monthNetCashflow = monthCashIncome - monthCashExpense;

  let monthRepairProfit = 0;
  let monthJobCount = 0;
  let monthDeliveredCount = 0;
  for (const job of jobs) {
    if (job.status === "Returned") continue;
    const anchorDate = toShopDateKey(job.delivered_at || job.created_at);
    if (!anchorDate.startsWith(monthKey)) continue;
    monthJobCount += 1;
    if (job.status === "Delivered") {
      monthDeliveredCount += 1;
    }
    const profit = (Number(job.service_charge) || 0) - (Number(job.parts_cost) || 0);
    monthRepairProfit += profit;
  }

  const incomeTarget = Math.max(0, Math.round(Number(config.incomeTarget) || 0));
  const profitTarget = Math.max(0, Math.round(Number(config.profitTarget) || 0));

  const incomeProgressPct =
    incomeTarget > 0 ? Math.min(999, Math.round((monthCashIncome / incomeTarget) * 100)) : 0;
  const profitProgressPct =
    profitTarget > 0 ? Math.min(999, Math.round((monthRepairProfit / profitTarget) * 100)) : 0;

  const incomeRemaining = Math.max(0, incomeTarget - monthCashIncome);
  const profitRemaining = Math.max(0, profitTarget - monthRepairProfit);

  const currentDailyIncomeAvg = Math.round(monthCashIncome / daysElapsed);
  const currentDailyProfitAvg = Math.round(monthRepairProfit / daysElapsed);

  const requiredDailyIncomeRemaining =
    daysRemaining > 0 ? Math.ceil(incomeRemaining / daysRemaining) : incomeRemaining;
  const requiredDailyProfitRemaining =
    daysRemaining > 0 ? Math.ceil(profitRemaining / daysRemaining) : profitRemaining;

  const projectedMonthEndIncome = Math.round((monthCashIncome / daysElapsed) * daysInMonth);
  const projectedMonthEndProfit = Math.round((monthRepairProfit / daysElapsed) * daysInMonth);

  let paceStatus: GoalPaceStatus = "ON_TRACK";
  const primaryPct = incomeTarget > 0 ? incomeProgressPct : profitTarget > 0 ? profitProgressPct : null;
  if (primaryPct !== null) {
    if (primaryPct >= 100 || primaryPct >= expectedPacePct + 5) {
      paceStatus = "AHEAD";
    } else if (primaryPct >= expectedPacePct - 10) {
      paceStatus = "ON_TRACK";
    } else {
      paceStatus = "BEHIND";
    }
  }

  return {
    monthKey,
    daysInMonth,
    daysElapsed,
    daysRemaining,
    expectedPacePct,
    incomeTarget,
    profitTarget,
    monthCashIncome,
    monthCashExpense,
    monthNetCashflow,
    monthRepairProfit,
    monthJobCount,
    monthDeliveredCount,
    incomeProgressPct,
    profitProgressPct,
    incomeRemaining,
    profitRemaining,
    currentDailyIncomeAvg,
    currentDailyProfitAvg,
    requiredDailyIncomeRemaining,
    requiredDailyProfitRemaining,
    projectedMonthEndIncome,
    projectedMonthEndProfit,
    paceStatus,
  };
}

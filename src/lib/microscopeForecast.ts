import { todayDateKey, toShopDateKey } from "./format";
import { CashTransaction, ShopSettings } from "./types";

export type RunwayHealth = "healthy" | "caution" | "critical";

export interface MicroscopeForecastReport {
  referenceDate: string;
  goal: number;
  currentFund: number;
  remainingToGoal: number;
  isGoalReached: boolean;
  income30d: number;
  toolsAllocation30d: number;
  toolsSpent30d: number;
  netToolsSavings30d: number;
  dailyToolsPace: number;
  estimatedDaysToGoal: number | null;
  projectedGoalDate: string | null;
  cashInHand: number;
  overhead30d: number;
  dailyOverheadBurn: number;
  runwayDays: number | null;
  runwayHealth: RunwayHealth;
}

function getDateKeyFromTx(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 10);
  }
  return toShopDateKey(dateStr);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function computeMicroscopeAndRunwayForecast(
  transactions: CashTransaction[],
  settings: ShopSettings,
  referenceDateKey: string = todayDateKey()
): MicroscopeForecastReport {
  const cutoff30d = addDaysToDateKey(referenceDateKey, -29);
  const toolsRulePct = Math.max(0, Number(settings.rules?.tools) || 0);
  const goal = Math.max(0, Number(settings.microscope_goal) || 0);
  const startingFund = Math.max(
    0,
    Number(settings.microscope_starting_fund) || 0
  );

  let allTimeIncome = 0;
  let allTimeExpense = 0;
  let allTimeToolsSpent = 0;

  let income30d = 0;
  let toolsSpent30d = 0;
  let overhead30d = 0;

  for (const tx of transactions) {
    const amount = Math.max(0, Number(tx.amount) || 0);
    const txDate = getDateKeyFromTx(tx.date);
    const in30d = txDate >= cutoff30d && txDate <= referenceDateKey;

    if (tx.type === "income") {
      allTimeIncome += amount;
      if (in30d) {
        income30d += amount;
      }
    } else if (tx.type === "expense") {
      allTimeExpense += amount;
      if (tx.category === "tools") {
        allTimeToolsSpent += amount;
        if (in30d) {
          toolsSpent30d += amount;
        }
      }
      if (in30d && tx.category !== "parts") {
        overhead30d += amount;
      }
    }
  }

  const allTimeToolsAllocated = Math.round(
    (allTimeIncome * toolsRulePct) / 100
  );
  const currentFund = Math.max(
    0,
    startingFund + allTimeToolsAllocated - allTimeToolsSpent
  );
  const remainingToGoal = Math.max(0, goal - currentFund);
  const isGoalReached = goal > 0 && remainingToGoal === 0;

  const toolsAllocation30d = Math.round((income30d * toolsRulePct) / 100);
  const netToolsSavings30d = toolsAllocation30d - toolsSpent30d;
  const dailyToolsPace = Math.round(netToolsSavings30d / 30);

  let estimatedDaysToGoal: number | null = null;
  let projectedGoalDate: string | null = null;
  if (isGoalReached) {
    estimatedDaysToGoal = 0;
    projectedGoalDate = referenceDateKey;
  } else if (dailyToolsPace > 0 && remainingToGoal > 0) {
    estimatedDaysToGoal = Math.ceil(remainingToGoal / dailyToolsPace);
    projectedGoalDate = addDaysToDateKey(referenceDateKey, estimatedDaysToGoal);
  }

  const cashInHand = allTimeIncome - allTimeExpense;
  const dailyOverheadBurn = Math.round(overhead30d / 30);

  let runwayDays: number | null = null;
  if (cashInHand <= 0) {
    runwayDays = 0;
  } else if (dailyOverheadBurn > 0) {
    runwayDays = Math.floor(cashInHand / dailyOverheadBurn);
  }

  let runwayHealth: RunwayHealth = "healthy";
  if (runwayDays !== null) {
    if (runwayDays < 30) {
      runwayHealth = "critical";
    } else if (runwayDays < 60) {
      runwayHealth = "caution";
    } else {
      runwayHealth = "healthy";
    }
  }

  return {
    referenceDate: referenceDateKey,
    goal,
    currentFund,
    remainingToGoal,
    isGoalReached,
    income30d,
    toolsAllocation30d,
    toolsSpent30d,
    netToolsSavings30d,
    dailyToolsPace,
    estimatedDaysToGoal,
    projectedGoalDate,
    cashInHand,
    overhead30d,
    dailyOverheadBurn,
    runwayDays,
    runwayHealth,
  };
}

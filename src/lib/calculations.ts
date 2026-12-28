import {
  BudgetRules,
  CashTransaction,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  JOB_STATUSES,
  JobStatus,
  RepairJob,
  ShopSettings,
  TransactionCategory,
} from "./types";

export interface DashboardKPIs {
  totalIncome: number;
  totalExpense: number;
  cashInHand: number;
  totalCustomerDue: number;
  activeJobsCount: number;
  totalNetProfitFromJobs: number;
  deliveredJobsCount: number;
  returnedJobsCount: number;
  repairIncome: number;
  accessoriesIncome: number;
  otherIncome: number;
}

export interface BudgetBucketStatus {
  category: ExpenseCategory;
  percent: number;
  allocated: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  overspent: boolean;
  overspentAmount: number;
}

export interface MicroscopeFundStatus {
  goal: number;
  startingFund: number;
  toolsAllocated: number;
  toolsSpent: number;
  currentFund: number; // max(0, startingFund + toolsAllocated - toolsSpent)
  rawNetBalance: number; // may be negative if overspent
  remainingToGoal: number;
  progressPct: number; // 0..100, zero-division safe
  goalReached: boolean;
}

export function computeBudgetRuleSum(rules: BudgetRules): number {
  return EXPENSE_CATEGORIES.reduce((sum, cat) => {
    const val = Number(rules[cat]);
    return sum + (Number.isFinite(val) ? val : 0);
  }, 0);
}

export function isBudgetRulesValid(rules: BudgetRules): {
  valid: boolean;
  total: number;
  error?: string;
} {
  for (const cat of EXPENSE_CATEGORIES) {
    const val = rules[cat];
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      return {
        valid: false,
        total: computeBudgetRuleSum(rules),
        error: "প্রতিটি খাতের শতকরা মান 0% থেকে 100% এর মধ্যে হতে হবে।",
      };
    }
  }
  const total = Math.round(computeBudgetRuleSum(rules) * 100) / 100;
  if (Math.abs(total - 100) > 0.001) {
    return {
      valid: false,
      total,
      error: `মোট বরাদ্দ অবশ্যই 100% হতে হবে (বর্তমান: ${total}%)।`,
    };
  }
  return { valid: true, total: 100 };
}

export function computeJobFinancials(
  serviceCharge: number,
  partsCost: number,
  paidAmount: number
): {
  service_charge: number;
  parts_cost: number;
  paid_amount: number;
  due_amount: number;
  net_profit: number;
} {
  const charge = Math.max(0, Number.isFinite(serviceCharge) ? serviceCharge : 0);
  const parts = Math.max(0, Number.isFinite(partsCost) ? partsCost : 0);
  const paid = Math.max(0, Number.isFinite(paidAmount) ? paidAmount : 0);
  const due_amount = Math.max(0, charge - paid);
  const net_profit = charge - parts;
  return {
    service_charge: charge,
    parts_cost: parts,
    paid_amount: paid,
    due_amount,
    net_profit,
  };
}

export function computeDashboardKPIs(
  jobs: RepairJob[],
  transactions: CashTransaction[]
): DashboardKPIs {
  let totalIncome = 0;
  let totalExpense = 0;
  let repairIncome = 0;
  let accessoriesIncome = 0;
  let otherIncome = 0;

  for (const tx of transactions) {
    const amt = Number.isFinite(tx.amount) ? tx.amount : 0;
    if (tx.type === "income") {
      totalIncome += amt;
      if (tx.category === "repair") repairIncome += amt;
      else if (tx.category === "accessories") accessoriesIncome += amt;
      else otherIncome += amt;
    } else {
      totalExpense += amt;
    }
  }

  let totalCustomerDue = 0;
  let activeJobsCount = 0;
  let deliveredJobsCount = 0;
  let returnedJobsCount = 0;
  let totalNetProfitFromJobs = 0;

  for (const job of jobs) {
    const due = Math.max(0, job.service_charge - job.paid_amount);
    totalCustomerDue += due;
    totalNetProfitFromJobs += job.service_charge - job.parts_cost;
    if (job.status === "Pending" || job.status === "Working" || job.status === "Ready") {
      activeJobsCount += 1;
    } else if (job.status === "Delivered") {
      deliveredJobsCount += 1;
    } else if (job.status === "Returned") {
      returnedJobsCount += 1;
    }
  }

  return {
    totalIncome,
    totalExpense,
    cashInHand: totalIncome - totalExpense,
    totalCustomerDue,
    activeJobsCount,
    totalNetProfitFromJobs,
    deliveredJobsCount,
    returnedJobsCount,
    repairIncome,
    accessoriesIncome,
    otherIncome,
  };
}

export function computeBudgetBuckets(
  transactions: CashTransaction[],
  rules: BudgetRules
): BudgetBucketStatus[] {
  const totalIncome = transactions
    .filter((tx) => tx.type === "income")
    .reduce((sum, tx) => sum + Math.max(0, tx.amount), 0);

  const spentByCategory: Record<ExpenseCategory, number> = {
    parts: 0,
    tools: 0,
    rent: 0,
    personal: 0,
    emergency: 0,
  };

  for (const tx of transactions) {
    if (tx.type === "expense" && tx.category in spentByCategory) {
      spentByCategory[tx.category as ExpenseCategory] += Math.max(0, tx.amount);
    }
  }

  return EXPENSE_CATEGORIES.map((category) => {
    const percent = Math.max(0, Number(rules[category]) || 0);
    const allocated = (totalIncome * percent) / 100;
    const spent = spentByCategory[category];
    const remaining = allocated - spent;
    const utilizationPct =
      allocated > 0 ? (spent / allocated) * 100 : spent > 0 ? 100 : 0;
    const overspent = remaining < -0.01;
    return {
      category,
      percent,
      allocated,
      spent,
      remaining,
      utilizationPct,
      overspent,
      overspentAmount: overspent ? Math.abs(remaining) : 0,
    };
  });
}

export function computeMicroscopeFund(
  transactions: CashTransaction[],
  settings: Pick<ShopSettings, "rules" | "microscope_goal" | "microscope_starting_fund">
): MicroscopeFundStatus {
  const buckets = computeBudgetBuckets(transactions, settings.rules);
  const toolsBucket = buckets.find((b) => b.category === "tools");
  const toolsAllocated = toolsBucket ? toolsBucket.allocated : 0;
  const toolsSpent = toolsBucket ? toolsBucket.spent : 0;
  const startingFund = Math.max(0, Number(settings.microscope_starting_fund) || 0);
  const goal = Math.max(0, Number(settings.microscope_goal) || 0);
  const rawNetBalance = startingFund + toolsAllocated - toolsSpent;
  const currentFund = Math.max(0, rawNetBalance);
  const remainingToGoal = Math.max(0, goal - currentFund);
  const progressPct = goal > 0 ? Math.min(100, (currentFund / goal) * 100) : 0;

  return {
    goal,
    startingFund,
    toolsAllocated,
    toolsSpent,
    currentFund,
    rawNetBalance,
    remainingToGoal,
    progressPct,
    goalReached: goal > 0 && currentFund >= goal,
  };
}

export function computeCategoryCashflow(transactions: CashTransaction[]): Array<{
  category: TransactionCategory;
  type: "income" | "expense";
  amount: number;
}> {
  const map = new Map<string, { category: TransactionCategory; type: "income" | "expense"; amount: number }>();
  for (const tx of transactions) {
    const key = `${tx.type}:${tx.category}`;
    const prev = map.get(key);
    if (prev) {
      prev.amount += tx.amount;
    } else {
      map.set(key, { category: tx.category, type: tx.type, amount: tx.amount });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
}

export function computeJobStatusBreakdown(jobs: RepairJob[]): Array<{
  status: JobStatus;
  count: number;
  pct: number;
}> {
  const counts: Record<JobStatus, number> = {
    Pending: 0,
    Working: 0,
    Ready: 0,
    Delivered: 0,
    Returned: 0,
  };
  for (const job of jobs) {
    counts[job.status] = (counts[job.status] || 0) + 1;
  }
  const total = jobs.length;
  return JOB_STATUSES.map((status) => ({
    status,
    count: counts[status],
    pct: total > 0 ? (counts[status] / total) * 100 : 0,
  }));
}

import { addDaysToDateKey, todayDateKey } from "./format";
import {
  CATEGORY_LABELS,
  CashTransaction,
  TransactionCategory,
  TransactionType,
} from "./types";

export type CashbookPeriodPreset =
  | "ALL"
  | "TODAY"
  | "LAST_7_DAYS"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "CUSTOM";

export interface CashbookDateRange {
  from: string | null;
  to: string | null;
}

export interface CashbookFilterOptions {
  query?: string;
  typeFilter?: "ALL" | TransactionType;
  catFilter?: "ALL" | TransactionCategory;
  periodPreset?: CashbookPeriodPreset;
  customFrom?: string;
  customTo?: string;
  today?: string;
}

export interface CashbookSummary {
  income: number;
  expense: number;
  net: number;
  incomeCount: number;
  expenseCount: number;
  totalCount: number;
}

function getPreviousMonthRange(todayKey: string): CashbookDateRange {
  const [yearStr, monthStr] = todayKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr); // 1-12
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

export function resolveCashbookDateRange(
  preset: CashbookPeriodPreset,
  customFrom = "",
  customTo = "",
  today = todayDateKey()
): CashbookDateRange {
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

export function filterCashbookTransactions(
  transactions: CashTransaction[],
  options: CashbookFilterOptions
): CashTransaction[] {
  const {
    query = "",
    typeFilter = "ALL",
    catFilter = "ALL",
    periodPreset = "ALL",
    customFrom = "",
    customTo = "",
    today = todayDateKey(),
  } = options;

  const q = query.trim().toLowerCase();
  const range = resolveCashbookDateRange(periodPreset, customFrom, customTo, today);

  return transactions.filter((tx) => {
    if (typeFilter !== "ALL" && tx.type !== typeFilter) return false;
    if (catFilter !== "ALL" && tx.category !== catFilter) return false;
    if (range.from && tx.date < range.from) return false;
    if (range.to && tx.date > range.to) return false;
    if (q) {
      const catLabel = CATEGORY_LABELS[tx.category] || "";
      const match =
        tx.id.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q) ||
        (tx.linked_job_id || "").toLowerCase().includes(q) ||
        catLabel.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });
}

export function computeCashbookSummary(
  transactions: CashTransaction[]
): CashbookSummary {
  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const tx of transactions) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (tx.type === "income") {
      income += amt;
      incomeCount += 1;
    } else {
      expense += amt;
      expenseCount += 1;
    }
  }

  return {
    income,
    expense,
    net: income - expense,
    incomeCount,
    expenseCount,
    totalCount: transactions.length,
  };
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCashbookCsv(transactions: CashTransaction[]): string {
  const header = [
    "ID",
    "Date",
    "Type",
    "Category",
    "Amount (BDT)",
    "Linked Job",
    "Description",
  ];

  const rows = transactions.map((tx) =>
    [
      tx.id,
      tx.date,
      tx.type === "income" ? "Income" : "Expense",
      CATEGORY_LABELS[tx.category] || tx.category,
      tx.amount,
      tx.linked_job_id || "",
      tx.description,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${header.join(",")}\n${rows.join("\n")}`;
}

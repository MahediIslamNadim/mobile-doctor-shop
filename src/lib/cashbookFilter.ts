import { addDaysToDateKey, todayDateKey } from "./format";
import { extractAsciiDigits, normalizeSearchText } from "./textNormalize";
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

export type CashbookSortKey =
  | "newest"
  | "oldest"
  | "amount_desc"
  | "amount_asc";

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
  sortBy?: CashbookSortKey;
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
    sortBy,
    today = todayDateKey(),
  } = options;

  const q = normalizeSearchText(query);
  const qDigits = extractAsciiDigits(query);
  const range = resolveCashbookDateRange(periodPreset, customFrom, customTo, today);

  const filtered = transactions.filter((tx) => {
    if (typeFilter !== "ALL" && tx.type !== typeFilter) return false;
    if (catFilter !== "ALL" && tx.category !== catFilter) return false;
    if (range.from && tx.date < range.from) return false;
    if (range.to && tx.date > range.to) return false;
    if (q) {
      const catLabel = CATEGORY_LABELS[tx.category] || "";
      const amountStr = String(tx.amount ?? "");
      const match =
        normalizeSearchText(tx.id).includes(q) ||
        normalizeSearchText(tx.description).includes(q) ||
        normalizeSearchText(tx.linked_job_id || "").includes(q) ||
        normalizeSearchText(catLabel).includes(q) ||
        normalizeSearchText(tx.date).includes(q) ||
        (qDigits.length > 0 && amountStr.includes(qDigits));
      if (!match) return false;
    }
    return true;
  });

  if (!sortBy) {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    if (sortBy === "oldest") {
      return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
    }
    if (sortBy === "amount_desc") {
      const diff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
      if (diff !== 0) return diff;
      return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
    }
    if (sortBy === "amount_asc") {
      const diff = (Number(a.amount) || 0) - (Number(b.amount) || 0);
      if (diff !== 0) return diff;
      return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
    }
    // newest
    return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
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

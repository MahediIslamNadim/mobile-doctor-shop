import {
  CATEGORY_SHORT_LABELS,
  CashTransaction,
  TransactionCategory,
  TransactionType,
} from "./types";

export interface CashbookStatementFilter {
  fromDate?: string; // YYYY-MM-DD
  toDate?: string; // YYYY-MM-DD
  type?: "all" | TransactionType;
  category?: "all" | TransactionCategory;
  query?: string;
}

export interface CashbookStatementRow {
  tx: CashTransaction;
  signedAmount: number;
  runningBalance: number;
}

export interface CashbookStatementReport {
  openingBalance: number;
  periodIncome: number;
  periodExpense: number;
  periodNet: number;
  closingBalance: number;
  rowCount: number;
  rows: CashbookStatementRow[];
}

export function buildCashbookStatement(
  transactions: CashTransaction[],
  filter: CashbookStatementFilter = {}
): CashbookStatementReport {
  const fromDate = (filter.fromDate || "").trim();
  const toDate = (filter.toDate || "").trim();
  const typeFilter = filter.type || "all";
  const categoryFilter = filter.category || "all";
  const q = (filter.query || "").trim().toLowerCase();

  // Sort chronologically ascending (oldest first) for accurate running balance
  const sorted = [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.id.localeCompare(b.id);
  });

  let openingBalance = 0;
  let periodIncome = 0;
  let periodExpense = 0;

  if (fromDate) {
    for (const tx of sorted) {
      if (tx.date < fromDate) {
        const amt = Math.max(0, Number(tx.amount || 0));
        openingBalance += tx.type === "income" ? amt : -amt;
      }
    }
  }

  let running = openingBalance;
  const rows: CashbookStatementRow[] = [];

  for (const tx of sorted) {
    if (fromDate && tx.date < fromDate) continue;
    if (toDate && tx.date > toDate) continue;
    if (typeFilter !== "all" && tx.type !== typeFilter) continue;
    if (categoryFilter !== "all" && tx.category !== categoryFilter) continue;

    if (q) {
      const hay = [
        tx.date,
        tx.description || "",
        tx.linked_job_id || "",
        CATEGORY_SHORT_LABELS[tx.category] || tx.category,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const amt = Math.max(0, Number(tx.amount || 0));
    const signedAmount = tx.type === "income" ? amt : -amt;
    if (tx.type === "income") {
      periodIncome += amt;
    } else {
      periodExpense += amt;
    }
    running += signedAmount;

    rows.push({
      tx,
      signedAmount,
      runningBalance: running,
    });
  }

  const periodNet = periodIncome - periodExpense;

  return {
    openingBalance,
    periodIncome,
    periodExpense,
    periodNet,
    closingBalance: running,
    rowCount: rows.length,
    rows,
  };
}

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function exportCashbookStatementCsv(
  report: CashbookStatementReport,
  filter: CashbookStatementFilter = {}
): string {
  const headers = [
    "Date",
    "Type",
    "Category",
    "Linked Job",
    "Description",
    "Income (BDT)",
    "Expense (BDT)",
    "Running Balance (BDT)",
  ];

  const lines: Array<Array<string | number>> = [headers];

  if (filter.fromDate) {
    lines.push([
      filter.fromDate,
      "OPENING",
      "Opening Balance",
      "",
      "Previous Balance Brought Forward",
      "",
      "",
      report.openingBalance,
    ]);
  }

  for (const row of report.rows) {
    const isInc = row.tx.type === "income";
    lines.push([
      row.tx.date,
      isInc ? "Income" : "Expense",
      CATEGORY_SHORT_LABELS[row.tx.category] || row.tx.category,
      row.tx.linked_job_id || "",
      row.tx.description || "",
      isInc ? row.tx.amount : "",
      !isInc ? row.tx.amount : "",
      row.runningBalance,
    ]);
  }

  lines.push([
    filter.toDate || "",
    "TOTAL",
    "Period Totals & Closing",
    "",
    `${report.rowCount} entries`,
    report.periodIncome,
    report.periodExpense,
    report.closingBalance,
  ]);

  return `\uFEFF${lines.map((r) => r.map(csvCell).join(",")).join("\n")}`;
}

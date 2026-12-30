import { CashTransaction, ExpenseCategory } from "./types";

export interface RecurringBill {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  dueDay: number; // 1..28
  active: boolean;
  note?: string;
}

export type RecurringBillStatus = "PAID" | "OVERDUE" | "DUE_SOON" | "UPCOMING";

export interface EvaluatedRecurringBill {
  bill: RecurringBill;
  status: RecurringBillStatus;
  dueDateKey: string; // YYYY-MM-DD
  daysUntilDue: number;
  paidTransactionId: string | null;
  paidDate: string | null;
  paidAmount: number;
}

export interface RecurringBillsSummary {
  monthKey: string; // YYYY-MM
  items: EvaluatedRecurringBill[];
  activeCount: number;
  totalMonthlyCommitment: number;
  paidCount: number;
  paidThisMonthTotal: number;
  unpaidCount: number;
  unpaidThisMonthTotal: number;
  overdueCount: number;
  overdueAmount: number;
  dueSoonCount: number;
}

export const RECURRING_BILLS_STORAGE_KEY = "md_recurring_bills_v1";

export const DEFAULT_RECURRING_BILLS: RecurringBill[] = [
  {
    id: "bill-shop-rent",
    title: "দোকান ভাড়া (Shop Rent)",
    category: "rent",
    amount: 4000,
    dueDay: 5,
    active: true,
    note: "মাসের শুরুতে পরিশোধযোগ্য",
  },
  {
    id: "bill-electricity",
    title: "বিদ্যুৎ বিল (Electricity)",
    category: "rent",
    amount: 1200,
    dueDay: 15,
    active: true,
    note: "পল্লী বিদ্যুৎ / প্রিপেইড মিটার",
  },
  {
    id: "bill-internet",
    title: "ওয়াই-ফাই / ইন্টারনেট বিল",
    category: "rent",
    amount: 600,
    dueDay: 10,
    active: true,
    note: "ডায়াগ্রাম, স্কিম্যাটিক ও সফটওয়্যার কাজের জন্য",
  },
  {
    id: "bill-market-guard",
    title: "বাজার নাইট গার্ড ও ক্লিনিং",
    category: "rent",
    amount: 300,
    dueDay: 5,
    active: true,
  },
];

export function makeBillMarker(billId: string, monthKey: string): string {
  return `[BILL:${billId}:${monthKey}]`;
}

export function sanitizeDueDay(day: unknown): number {
  const num = Math.floor(Number(day) || 1);
  if (num < 1) return 1;
  if (num > 28) return 28;
  return num;
}

export function loadRecurringBills(): RecurringBill[] {
  if (typeof window === "undefined") {
    return DEFAULT_RECURRING_BILLS;
  }
  try {
    const raw = window.localStorage.getItem(RECURRING_BILLS_STORAGE_KEY);
    if (!raw) return DEFAULT_RECURRING_BILLS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_RECURRING_BILLS;
    return parsed
      .filter((item) => item && typeof item.id === "string" && typeof item.title === "string")
      .map((item) => ({
        id: String(item.id),
        title: String(item.title).trim(),
        category: (item.category as ExpenseCategory) || "rent",
        amount: Math.max(0, Math.round(Number(item.amount) || 0)),
        dueDay: sanitizeDueDay(item.dueDay),
        active: item.active !== false,
        note: typeof item.note === "string" ? item.note : undefined,
      }));
  } catch {
    return DEFAULT_RECURRING_BILLS;
  }
}

export function saveRecurringBills(bills: RecurringBill[]): RecurringBill[] {
  const cleaned = bills.map((b) => ({
    ...b,
    title: b.title.trim(),
    amount: Math.max(0, Math.round(Number(b.amount) || 0)),
    dueDay: sanitizeDueDay(b.dueDay),
  }));
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        RECURRING_BILLS_STORAGE_KEY,
        JSON.stringify(cleaned)
      );
    } catch {
      // Ignore storage write errors
    }
  }
  return cleaned;
}

function parseYmdUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split("-").map((n) => Number(n));
  if (!y || !m || !d) return 0;
  return Date.UTC(y, m - 1, d);
}

export function evaluateRecurringBills(
  bills: RecurringBill[],
  transactions: CashTransaction[],
  monthKey: string, // YYYY-MM
  todayKey: string // YYYY-MM-DD
): RecurringBillsSummary {
  const cleanMonth = monthKey.slice(0, 7);
  const todayMs = parseYmdUtcMs(todayKey.slice(0, 10));

  const monthExpenses = transactions.filter(
    (tx) => tx.type === "expense" && (tx.date || "").slice(0, 7) === cleanMonth
  );

  const activeBills = bills.filter((b) => b.active);

  const items: EvaluatedRecurringBill[] = activeBills.map((bill) => {
    const dueDay = sanitizeDueDay(bill.dueDay);
    const dueDateKey = `${cleanMonth}-${String(dueDay).padStart(2, "0")}`;
    const dueMs = parseYmdUtcMs(dueDateKey);
    const daysUntilDue = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));

    const marker = makeBillMarker(bill.id, cleanMonth);
    const normalizedTitle = bill.title.trim().toLowerCase();

    const matchedTx =
      monthExpenses.find((tx) => (tx.description || "").includes(marker)) ||
      monthExpenses.find(
        (tx) =>
          tx.category === bill.category &&
          normalizedTitle.length >= 4 &&
          (tx.description || "").toLowerCase().includes(normalizedTitle)
      ) ||
      null;

    let status: RecurringBillStatus;
    if (matchedTx) {
      status = "PAID";
    } else if (daysUntilDue < 0) {
      status = "OVERDUE";
    } else if (daysUntilDue <= 5) {
      status = "DUE_SOON";
    } else {
      status = "UPCOMING";
    }

    return {
      bill,
      status,
      dueDateKey,
      daysUntilDue,
      paidTransactionId: matchedTx ? matchedTx.id : null,
      paidDate: matchedTx ? matchedTx.date : null,
      paidAmount: matchedTx ? Math.round(Number(matchedTx.amount) || 0) : 0,
    };
  });

  const statusOrder: Record<RecurringBillStatus, number> = {
    OVERDUE: 0,
    DUE_SOON: 1,
    UPCOMING: 2,
    PAID: 3,
  };
  items.sort((a, b) => {
    if (statusOrder[a.status] !== statusOrder[b.status]) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    return a.bill.dueDay - b.bill.dueDay;
  });

  let totalMonthlyCommitment = 0;
  let paidCount = 0;
  let paidThisMonthTotal = 0;
  let unpaidCount = 0;
  let unpaidThisMonthTotal = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  let dueSoonCount = 0;

  for (const item of items) {
    totalMonthlyCommitment += item.bill.amount;
    if (item.status === "PAID") {
      paidCount += 1;
      paidThisMonthTotal += item.paidAmount || item.bill.amount;
    } else {
      unpaidCount += 1;
      unpaidThisMonthTotal += item.bill.amount;
      if (item.status === "OVERDUE") {
        overdueCount += 1;
        overdueAmount += item.bill.amount;
      } else if (item.status === "DUE_SOON") {
        dueSoonCount += 1;
      }
    }
  }

  return {
    monthKey: cleanMonth,
    items,
    activeCount: items.length,
    totalMonthlyCommitment,
    paidCount,
    paidThisMonthTotal,
    unpaidCount,
    unpaidThisMonthTotal,
    overdueCount,
    overdueAmount,
    dueSoonCount,
  };
}

export function buildRecurringBillPaymentPayload(
  bill: RecurringBill,
  monthKey: string,
  paymentDate: string
): {
  date: string;
  type: "expense";
  category: ExpenseCategory;
  amount: number;
  linked_job_id: null;
  description: string;
} {
  const cleanMonth = monthKey.slice(0, 7);
  const marker = makeBillMarker(bill.id, cleanMonth);
  return {
    date: paymentDate.slice(0, 10),
    type: "expense",
    category: bill.category,
    amount: Math.max(0, Math.round(bill.amount)),
    linked_job_id: null,
    description: `${bill.title} (${cleanMonth}) ${marker}`,
  };
}

export function buildRecurringBillsCsv(summary: RecurringBillsSummary): string {
  const rows: string[][] = [
    ["Month", "Bill_Title", "Category", "Due_Date", "Amount_BDT", "Status", "Paid_Date", "Paid_Amount_BDT"],
    ...summary.items.map((item) => [
      summary.monthKey,
      item.bill.title,
      item.bill.category,
      item.dueDateKey,
      String(item.bill.amount),
      item.status,
      item.paidDate || "",
      item.paidAmount ? String(item.paidAmount) : "",
    ]),
  ];

  const escapeCsv = (val: string) =>
    /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  return "\uFEFF" + rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
}

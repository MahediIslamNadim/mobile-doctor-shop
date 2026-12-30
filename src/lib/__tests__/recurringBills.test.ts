import { describe, expect, it } from "vitest";
import {
  buildRecurringBillPaymentPayload,
  buildRecurringBillsCsv,
  evaluateRecurringBills,
  makeBillMarker,
  RecurringBill,
  sanitizeDueDay,
} from "../recurringBills";
import { CashTransaction } from "../types";

const bills: RecurringBill[] = [
  {
    id: "rent-1",
    title: "দোকান ভাড়া",
    category: "rent",
    amount: 4000,
    dueDay: 5,
    active: true,
  },
  {
    id: "elec-1",
    title: "বিদ্যুৎ বিল",
    category: "rent",
    amount: 1200,
    dueDay: 14,
    active: true,
  },
  {
    id: "wifi-1",
    title: "ওয়াই-ফাই বিল",
    category: "rent",
    amount: 600,
    dueDay: 25,
    active: true,
  },
  {
    id: "guard-1",
    title: "নাইট গার্ড",
    category: "rent",
    amount: 300,
    dueDay: 3,
    active: true,
  },
  {
    id: "inactive-1",
    title: "বন্ধ বিল",
    category: "personal",
    amount: 999,
    dueDay: 10,
    active: false,
  },
];

describe("recurringBills monthly tracker", () => {
  it("classifies PAID, OVERDUE, DUE_SOON, and UPCOMING accurately", () => {
    const transactions: CashTransaction[] = [
      {
        id: "TX-PAID-1",
        date: "2026-12-03",
        type: "expense",
        category: "rent",
        amount: 300,
        linked_job_id: null,
        description: `নাইট গার্ড (2026-12) ${makeBillMarker("guard-1", "2026-12")}`,
      },
    ];

    // Today is 2026-12-10:
    // rent-1 (due 05) -> OVERDUE (-5d)
    // elec-1 (due 14) -> DUE_SOON (+4d)
    // wifi-1 (due 25) -> UPCOMING (+15d)
    // guard-1 (due 03) -> PAID
    // inactive-1 -> excluded
    const summary = evaluateRecurringBills(
      bills,
      transactions,
      "2026-12",
      "2026-12-10"
    );

    expect(summary.activeCount).toBe(4);
    expect(summary.totalMonthlyCommitment).toBe(6100);
    expect(summary.paidCount).toBe(1);
    expect(summary.paidThisMonthTotal).toBe(300);
    expect(summary.unpaidCount).toBe(3);
    expect(summary.unpaidThisMonthTotal).toBe(5800);
    expect(summary.overdueCount).toBe(1);
    expect(summary.overdueAmount).toBe(4000);
    expect(summary.dueSoonCount).toBe(1);

    // Sorted order: OVERDUE -> DUE_SOON -> UPCOMING -> PAID
    expect(summary.items.map((i) => i.status)).toEqual([
      "OVERDUE",
      "DUE_SOON",
      "UPCOMING",
      "PAID",
    ]);
  });

  it("builds marker-tagged payment payload and exports UTF-8 BOM CSV", () => {
    const payload = buildRecurringBillPaymentPayload(
      bills[0],
      "2026-12",
      "2026-12-10"
    );
    expect(payload.type).toBe("expense");
    expect(payload.amount).toBe(4000);
    expect(payload.description).toContain("[BILL:rent-1:2026-12]");

    const summary = evaluateRecurringBills(
      bills,
      [
        {
          id: "TX-1",
          ...payload,
        },
      ],
      "2026-12",
      "2026-12-10"
    );

    const rentItem = summary.items.find((i) => i.bill.id === "rent-1");
    expect(rentItem?.status).toBe("PAID");
    expect(rentItem?.paidTransactionId).toBe("TX-1");

    const csv = buildRecurringBillsCsv(summary);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("দোকান ভাড়া");
    expect(csv).toContain("PAID");
  });

  it("clamps dueDay safely between 1 and 28", () => {
    expect(sanitizeDueDay(0)).toBe(1);
    expect(sanitizeDueDay(-5)).toBe(1);
    expect(sanitizeDueDay(31)).toBe(28);
    expect(sanitizeDueDay(15.9)).toBe(15);
  });
});

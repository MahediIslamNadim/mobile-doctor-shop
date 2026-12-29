import { describe, expect, it } from "vitest";
import {
  buildDueReminderWhatsAppUrl,
  buildReadyPickupWhatsAppUrl,
  computeDailyClosingSummary,
  computeFollowUpQueues,
} from "../dailyOps";
import {
  CashTransaction,
  DEFAULT_BUDGET_RULES,
  DEFAULT_WARRANTY_CONDITION,
  RepairJob,
  ShopSettings,
} from "../types";

const mockSettings: ShopSettings = {
  rules: DEFAULT_BUDGET_RULES,
  microscope_goal: 30000,
  microscope_starting_fund: 0,
  next_job_number: 1005,
  next_tx_number: 505,
  shop_name: "Mobile Doctor",
  shop_location: "কদমচাল বাজার",
  shop_phone: "01700000000",
  default_warranty_condition: DEFAULT_WARRANTY_CONDITION,
};

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-28T06:00:00.000Z",
    delivered_at: null,
    customer_name: "করিম উদ্দিন",
    customer_phone: "01711223344",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Ready",
    service_charge: 2500,
    parts_cost: 1400,
    paid_amount: 1000,
    due_amount: 1500,
    net_profit: 1100,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: DEFAULT_WARRANTY_CONDITION,
    notes: "",
    ...overrides,
  };
}

describe("dailyOps engine", () => {
  it("computes daily closing summary accurately for a target date", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1001",
        created_at: "2026-12-29T05:00:00.000Z",
        delivered_at: "2026-12-29T08:00:00.000Z",
        status: "Delivered",
        service_charge: 2500,
        parts_cost: 1200,
        paid_amount: 2000,
        due_amount: 500,
        net_profit: 1300,
      }),
      makeJob({
        id: "MD-1002",
        created_at: "2026-12-28T05:00:00.000Z",
        delivered_at: "2026-12-28T09:00:00.000Z",
        status: "Delivered",
        service_charge: 1800,
        parts_cost: 800,
        paid_amount: 1800,
        due_amount: 0,
        net_profit: 1000,
      }),
    ];

    const txs: CashTransaction[] = [
      {
        id: "TX-1",
        date: "2026-12-29",
        type: "income",
        category: "repair",
        amount: 2000,
        description: "MD-1001 payment",
      },
      {
        id: "TX-2",
        date: "2026-12-29",
        type: "income",
        category: "accessories",
        amount: 450,
        description: "Charger sale",
      },
      {
        id: "TX-3",
        date: "2026-12-29",
        type: "expense",
        category: "parts",
        amount: 1200,
        description: "Display purchase",
      },
      {
        id: "TX-4",
        date: "2026-12-28",
        type: "income",
        category: "repair",
        amount: 1800,
        description: "Yesterday",
      },
    ];

    const summary = computeDailyClosingSummary(jobs, txs, "2026-12-29");
    expect(summary.totalIncome).toBe(2450);
    expect(summary.repairIncome).toBe(2000);
    expect(summary.accessoriesIncome).toBe(450);
    expect(summary.totalExpense).toBe(1200);
    expect(summary.expenseByCategory.parts).toBe(1200);
    expect(summary.netCash).toBe(1250);
    expect(summary.jobsReceivedCount).toBe(1);
    expect(summary.jobsDeliveredCount).toBe(1);
    expect(summary.newDueCreated).toBe(500);
    expect(summary.deliveredNetProfit).toBe(1300);
  });

  it("builds sorted ready-for-pickup and due follow-up queues", () => {
    const nowMs = new Date("2026-12-29T10:00:00.000Z").getTime();
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1001",
        created_at: "2026-12-28T10:00:00.000Z",
        status: "Ready",
        due_amount: 500,
      }),
      makeJob({
        id: "MD-1002",
        created_at: "2026-12-25T10:00:00.000Z",
        status: "Ready",
        due_amount: 0,
      }),
      makeJob({
        id: "MD-1003",
        created_at: "2026-12-27T10:00:00.000Z",
        delivered_at: "2026-12-27T12:00:00.000Z",
        status: "Delivered",
        due_amount: 1800,
      }),
    ];

    const queues = computeFollowUpQueues(jobs, nowMs);
    expect(queues.totalReadyCount).toBe(2);
    expect(queues.readyForPickup[0].job.id).toBe("MD-1002");
    expect(queues.readyForPickup[0].waitingDays).toBe(4);
    expect(queues.totalDueCount).toBe(2);
    expect(queues.totalDueAmount).toBe(2300);
    expect(queues.dueFollowUps[0].job.id).toBe("MD-1003");
  });

  it("builds valid WhatsApp URLs with BD country code and returns null on empty phone", () => {
    const job = makeJob({
      id: "MD-1010",
      customer_phone: "01711223344",
      due_amount: 800,
    });

    const readyUrl = buildReadyPickupWhatsAppUrl(job, mockSettings);
    expect(readyUrl).toContain("https://wa.me/8801711223344?text=");
    expect(decodeURIComponent(readyUrl || "")).toContain("MD-1010");
    expect(decodeURIComponent(readyUrl || "")).toContain("রেডি আছে");

    const dueUrl = buildDueReminderWhatsAppUrl(job, mockSettings);
    expect(dueUrl).toContain("https://wa.me/8801711223344?text=");
    expect(decodeURIComponent(dueUrl || "")).toContain("বকেয়া হিসাবের রিমাইন্ডার");

    const noPhoneJob = makeJob({ customer_phone: "" });
    expect(buildReadyPickupWhatsAppUrl(noPhoneJob, mockSettings)).toBeNull();
    expect(buildDueReminderWhatsAppUrl(noPhoneJob, mockSettings)).toBeNull();
  });
});

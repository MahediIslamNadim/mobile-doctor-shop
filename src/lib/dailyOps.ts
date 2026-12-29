import { formatWhatsAppPhoneBD } from "./b2b";
import { formatBDT, toShopDateKey } from "./format";
import {
  CashTransaction,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  RepairJob,
  ShopSettings,
} from "./types";

export interface DailyClosingSummary {
  dateKey: string;
  totalIncome: number;
  repairIncome: number;
  accessoriesIncome: number;
  otherIncome: number;
  totalExpense: number;
  expenseByCategory: Record<ExpenseCategory, number>;
  netCash: number;
  incomeEntries: CashTransaction[];
  expenseEntries: CashTransaction[];
  receivedJobs: RepairJob[];
  deliveredJobs: RepairJob[];
  jobsReceivedCount: number;
  jobsDeliveredCount: number;
  newDueCreated: number;
  deliveredNetProfit: number;
}

export interface FollowUpJobItem {
  job: RepairJob;
  waitingDays: number;
}

export interface FollowUpQueues {
  readyForPickup: FollowUpJobItem[];
  dueFollowUps: FollowUpJobItem[];
  totalReadyCount: number;
  totalDueCount: number;
  totalDueAmount: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeDaysSince(isoTimestamp: string, nowMs = Date.now()): number {
  const ts = new Date(isoTimestamp).getTime();
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, Math.floor((nowMs - ts) / DAY_MS));
}

export function computeDailyClosingSummary(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  dateKey: string
): DailyClosingSummary {
  const expenseByCategory: Record<ExpenseCategory, number> = {
    parts: 0,
    tools: 0,
    rent: 0,
    personal: 0,
    emergency: 0,
  };

  let totalIncome = 0;
  let repairIncome = 0;
  let accessoriesIncome = 0;
  let otherIncome = 0;
  let totalExpense = 0;

  const incomeEntries: CashTransaction[] = [];
  const expenseEntries: CashTransaction[] = [];

  for (const tx of transactions) {
    if (tx.date !== dateKey) continue;
    const amount = Number(tx.amount) || 0;
    if (tx.type === "income") {
      totalIncome += amount;
      if (tx.category === "repair") repairIncome += amount;
      else if (tx.category === "accessories") accessoriesIncome += amount;
      else otherIncome += amount;
      incomeEntries.push(tx);
    } else if (tx.type === "expense") {
      totalExpense += amount;
      if ((EXPENSE_CATEGORIES as string[]).includes(tx.category)) {
        expenseByCategory[tx.category as ExpenseCategory] += amount;
      }
      expenseEntries.push(tx);
    }
  }

  const receivedJobs: RepairJob[] = [];
  const deliveredJobs: RepairJob[] = [];
  let newDueCreated = 0;
  let deliveredNetProfit = 0;

  for (const job of jobs) {
    const createdKey = toShopDateKey(job.created_at);
    const deliveredKey = job.delivered_at ? toShopDateKey(job.delivered_at) : null;

    if (createdKey === dateKey) {
      receivedJobs.push(job);
      if (job.due_amount > 0) {
        newDueCreated += job.due_amount;
      }
    }

    if (job.status === "Delivered" && deliveredKey === dateKey) {
      deliveredJobs.push(job);
      deliveredNetProfit += Number(job.net_profit) || 0;
    }
  }

  return {
    dateKey,
    totalIncome,
    repairIncome,
    accessoriesIncome,
    otherIncome,
    totalExpense,
    expenseByCategory,
    netCash: totalIncome - totalExpense,
    incomeEntries,
    expenseEntries,
    receivedJobs,
    deliveredJobs,
    jobsReceivedCount: receivedJobs.length,
    jobsDeliveredCount: deliveredJobs.length,
    newDueCreated,
    deliveredNetProfit,
  };
}

export function computeFollowUpQueues(
  jobs: RepairJob[],
  nowMs = Date.now()
): FollowUpQueues {
  const readyForPickup: FollowUpJobItem[] = [];
  const dueFollowUps: FollowUpJobItem[] = [];
  let totalDueAmount = 0;

  for (const job of jobs) {
    if (job.status === "Ready") {
      readyForPickup.push({
        job,
        waitingDays: computeDaysSince(job.created_at, nowMs),
      });
    }

    if (job.due_amount > 0) {
      totalDueAmount += job.due_amount;
      dueFollowUps.push({
        job,
        waitingDays: computeDaysSince(job.delivered_at || job.created_at, nowMs),
      });
    }
  }

  // Oldest ready phones first so shelf stock is cleared promptly
  readyForPickup.sort((a, b) => b.waitingDays - a.waitingDays);

  // Highest due amount first, then oldest
  dueFollowUps.sort((a, b) => {
    if (b.job.due_amount !== a.job.due_amount) {
      return b.job.due_amount - a.job.due_amount;
    }
    return b.waitingDays - a.waitingDays;
  });

  return {
    readyForPickup,
    dueFollowUps,
    totalReadyCount: readyForPickup.length,
    totalDueCount: dueFollowUps.length,
    totalDueAmount,
  };
}

export function buildReadyPickupWhatsAppUrl(
  job: RepairJob,
  settings: ShopSettings
): string | null {
  const phone = formatWhatsAppPhoneBD(job.customer_phone);
  if (!phone) return null;

  const dueLine =
    job.due_amount > 0
      ? `• বাকি বিল: ${formatBDT(job.due_amount)} (মোট ${formatBDT(job.service_charge)}, জমা ${formatBDT(job.paid_amount)})`
      : `• বিল: পরিশোধিত (মোট ${formatBDT(job.service_charge)})`;

  const text = [
    `আসসালামু আলাইকুম ${job.customer_name},`,
    `${settings.shop_name} (${settings.shop_location}) থেকে জানাচ্ছি যে আপনার ফোনটি রিপেয়ার শেষে ডেলিভারির জন্য রেডি আছে:`,
    `• Job ID: ${job.id}`,
    `• মডেল: ${job.device_model} (${job.problem})`,
    dueLine,
    `দয়া করে সুবিধামতো সময়ে দোকান থেকে ফোনটি সংগ্রহ করুন।`,
    `যোগাযোগ: ${settings.shop_phone}`,
  ].join("\n");

  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function buildDueReminderWhatsAppUrl(
  job: RepairJob,
  settings: ShopSettings
): string | null {
  const phone = formatWhatsAppPhoneBD(job.customer_phone);
  if (!phone) return null;

  const text = [
    `আসসালামু আলাইকুম ${job.customer_name},`,
    `${settings.shop_name} (${settings.shop_location}) থেকে আপনার বকেয়া হিসাবের রিমাইন্ডার:`,
    `• Job ID: ${job.id} (${job.device_model})`,
    `• মোট বিল: ${formatBDT(job.service_charge)} | জমা: ${formatBDT(job.paid_amount)}`,
    `• বর্তমান বাকি: ${formatBDT(job.due_amount)}`,
    `সুবিধামতো সময়ে বকেয়া পরিশোধ করার জন্য অনুরোধ রইল। ধন্যবাদ — ${settings.shop_name} (${settings.shop_phone})`,
  ].join("\n");

  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

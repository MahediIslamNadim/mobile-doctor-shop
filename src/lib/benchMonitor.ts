import { diffDaysFromDateKeys, normalizeBdPhoneForWa } from "./dueAging";
import { formatBDT, todayDateKey, toShopDateKey } from "./format";
import { RepairJob, ShopSettings } from "./types";

export interface BenchSlaThresholds {
  pendingMaxDays: number;
  workingMaxDays: number;
  readyUnclaimedDays: number;
}

export const DEFAULT_SLA_THRESHOLDS: BenchSlaThresholds = {
  pendingMaxDays: 2,
  workingMaxDays: 4,
  readyUnclaimedDays: 7,
};

export type BenchSlaCategory =
  | "overdue_pending"
  | "stuck_working"
  | "unclaimed_ready"
  | "on_track";

export interface BenchJobItem {
  job: RepairJob;
  dateKey: string;
  ageDays: number;
  slaCategory: BenchSlaCategory;
  isOverdue: boolean;
}

export interface BenchMonitorReport {
  referenceDateKey: string;
  totalActive: number;
  overduePendingCount: number;
  stuckWorkingCount: number;
  unclaimedReadyCount: number;
  onTrackCount: number;
  totalOverdueCount: number;
  items: BenchJobItem[];
}

export function classifyBenchJob(
  job: RepairJob,
  referenceDateKey: string = todayDateKey(),
  thresholds: BenchSlaThresholds = DEFAULT_SLA_THRESHOLDS
): BenchJobItem {
  const dateKey = toShopDateKey(job.created_at);
  const ageDays = diffDaysFromDateKeys(dateKey, referenceDateKey);

  let slaCategory: BenchSlaCategory = "on_track";
  if (job.status === "Pending" && ageDays >= thresholds.pendingMaxDays) {
    slaCategory = "overdue_pending";
  } else if (job.status === "Working" && ageDays >= thresholds.workingMaxDays) {
    slaCategory = "stuck_working";
  } else if (job.status === "Ready" && ageDays >= thresholds.readyUnclaimedDays) {
    slaCategory = "unclaimed_ready";
  }

  return {
    job,
    dateKey,
    ageDays,
    slaCategory,
    isOverdue: slaCategory !== "on_track",
  };
}

export function computeBenchMonitorReport(
  jobs: RepairJob[],
  referenceDateKey: string = todayDateKey(),
  thresholds: BenchSlaThresholds = DEFAULT_SLA_THRESHOLDS
): BenchMonitorReport {
  const items: BenchJobItem[] = [];
  let overduePendingCount = 0;
  let stuckWorkingCount = 0;
  let unclaimedReadyCount = 0;
  let onTrackCount = 0;

  for (const job of jobs) {
    if (
      job.status !== "Pending" &&
      job.status !== "Working" &&
      job.status !== "Ready"
    ) {
      continue;
    }

    const classified = classifyBenchJob(job, referenceDateKey, thresholds);
    items.push(classified);

    if (classified.slaCategory === "overdue_pending") overduePendingCount += 1;
    else if (classified.slaCategory === "stuck_working") stuckWorkingCount += 1;
    else if (classified.slaCategory === "unclaimed_ready") unclaimedReadyCount += 1;
    else onTrackCount += 1;
  }

  items.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    return b.ageDays - a.ageDays;
  });

  const totalOverdueCount =
    overduePendingCount + stuckWorkingCount + unclaimedReadyCount;

  return {
    referenceDateKey,
    totalActive: items.length,
    overduePendingCount,
    stuckWorkingCount,
    unclaimedReadyCount,
    onTrackCount,
    totalOverdueCount,
    items,
  };
}

export function buildBenchStatusWhatsAppUrl(
  item: BenchJobItem,
  settings: Pick<ShopSettings, "shop_name" | "shop_location" | "shop_phone">
): string | null {
  const waPhone = normalizeBdPhoneForWa(item.job.customer_phone);
  if (!waPhone) return null;

  const { job, ageDays } = item;
  let message = "";

  if (job.status === "Ready") {
    const dueText =
      job.due_amount > 0
        ? `বকেয়া বিল: ${formatBDT(job.due_amount)}`
        : "বিল পরিশোধিত";
    message = `আসসালামু আলাইকুম ${job.customer_name},
${settings.shop_name} (${settings.shop_location}) থেকে জানানো যাচ্ছে যে আপনার ${job.device_model} (Job: ${job.id}) ফোনটি রিপেয়ার শেষে রেডি আছে (${ageDays} দিন)।
• ${dueText}
অনুগ্রহ করে সুবিধামতো দোকান থেকে ফোনটি সংগ্রহ করুন। যোগাযোগ: ${settings.shop_phone}।`;
  } else {
    const statusText =
      job.status === "Working"
        ? "বর্তমানে আমাদের ওয়ার্কবেঞ্চে কাজ চলছে"
        : "চেকিং কিউতে রয়েছে এবং শীঘ্রই কাজ শুরু হবে";
    message = `আসসালামু আলাইকুম ${job.customer_name},
${settings.shop_name} (${settings.shop_location}) থেকে আপনার ${job.device_model} (Job: ${job.id}) ফোনের আপডেট:
ফোনটি ${statusText}। কাজ শেষ হলেই আমরা আপনাকে জানিয়ে দেব।
কোনো প্রশ্ন থাকলে যোগাযোগ করুন: ${settings.shop_phone}।`;
  }

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

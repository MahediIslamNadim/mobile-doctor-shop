import { formatWhatsAppPhoneBD } from "./b2b";
import { formatBDT, todayDateKey, toShopDateKey } from "./format";
import { RepairJob, ShopSettings } from "./types";

export interface FifoJobAllocation {
  jobId: string;
  deviceModel: string;
  problem: string;
  createdAt: string;
  currentDue: number;
  allocateAmount: number;
  remainingDueAfter: number;
  willBeFullyPaid: boolean;
}

export interface FifoSettlementPlan {
  totalPartnerDue: number;
  dueJobCount: number;
  requestedAmount: number;
  appliedAmount: number;
  excessAmount: number;
  remainingPartnerDue: number;
  fullySettledCount: number;
  partiallySettledCount: number;
  allocations: FifoJobAllocation[];
}

export const B2B_PAYMENT_METHODS = [
  "নগদ (Cash)",
  "বিকাশ (bKash)",
  "নগদ (Nagad)",
  "ব্যাংক / চেক",
] as const;

/**
 * Computes a FIFO (oldest-first) lump-sum due settlement plan across a B2B partner's jobs.
 * Pure, browser-safe calculation without mutating input jobs.
 */
export function computeFifoSettlementPlan(
  partnerJobs: RepairJob[],
  lumpSumAmount: number
): FifoSettlementPlan {
  const dueJobs = partnerJobs
    .filter((job) => (Number(job.due_amount) || 0) > 0)
    .sort((a, b) => {
      const timeCmp = (a.created_at || "").localeCompare(b.created_at || "");
      if (timeCmp !== 0) return timeCmp;
      return a.id.localeCompare(b.id);
    });

  const totalPartnerDue = dueJobs.reduce(
    (sum, job) => sum + Math.max(0, Number(job.due_amount) || 0),
    0
  );

  const requestedAmount = Number.isFinite(lumpSumAmount)
    ? Math.max(0, Math.round(lumpSumAmount))
    : 0;

  let remainingToApply = Math.min(requestedAmount, totalPartnerDue);
  const appliedAmount = remainingToApply;
  const excessAmount = Math.max(0, requestedAmount - totalPartnerDue);

  const allocations: FifoJobAllocation[] = [];
  let fullySettledCount = 0;
  let partiallySettledCount = 0;

  for (const job of dueJobs) {
    if (remainingToApply <= 0) break;
    const currentDue = Math.max(0, Number(job.due_amount) || 0);
    if (currentDue <= 0) continue;

    const allocateAmount = Math.min(currentDue, remainingToApply);
    const remainingDueAfter = Math.max(0, currentDue - allocateAmount);
    const willBeFullyPaid = remainingDueAfter === 0;

    if (willBeFullyPaid) {
      fullySettledCount += 1;
    } else {
      partiallySettledCount += 1;
    }

    allocations.push({
      jobId: job.id,
      deviceModel: job.device_model,
      problem: job.problem,
      createdAt: job.created_at,
      currentDue,
      allocateAmount,
      remainingDueAfter,
      willBeFullyPaid,
    });

    remainingToApply -= allocateAmount;
  }

  return {
    totalPartnerDue,
    dueJobCount: dueJobs.length,
    requestedAmount,
    appliedAmount,
    excessAmount,
    remainingPartnerDue: Math.max(0, totalPartnerDue - appliedAmount),
    fullySettledCount,
    partiallySettledCount,
    allocations,
  };
}

export function buildB2BSettlementReceiptText(
  partnerName: string,
  plan: FifoSettlementPlan,
  settings: ShopSettings,
  paymentMethod: string = B2B_PAYMENT_METHODS[0],
  customNote?: string
): string {
  const dateStr = todayDateKey();
  const lines: string[] = [
    `*${settings.shop_name}* — B2B বকেয়া জমা রশিদ`,
    `${settings.shop_location}${settings.shop_phone ? ` · ${settings.shop_phone}` : ""}`,
    `তারিখ: ${dateStr}`,
    `পার্টনার দোকান: ${partnerName}`,
    `পেমেন্ট মাধ্যম: ${paymentMethod}`,
  ];

  if (customNote && customNote.trim()) {
    lines.push(`নোট: ${customNote.trim()}`);
  }

  lines.push("");
  lines.push(`পূর্বের মোট বাকি: ${formatBDT(plan.totalPartnerDue)}`);
  lines.push(`আজকের মোট জমা: ${formatBDT(plan.appliedAmount)}`);
  lines.push(
    plan.remainingPartnerDue > 0
      ? `অবশিষ্ট বাকি: ${formatBDT(plan.remainingPartnerDue)}`
      : `অবশিষ্ট বাকি: ৳0 (সম্পূর্ণ পরিশোধিত)`
  );

  if (plan.allocations.length > 0) {
    lines.push("");
    lines.push(`সমন্বিত জবসমূহ (FIFO — ${plan.allocations.length}টি):`);
    for (const item of plan.allocations) {
      const statusText = item.willBeFullyPaid
        ? "পরিশোধিত"
        : `বাকি ${formatBDT(item.remainingDueAfter)}`;
      lines.push(
        `• ${item.jobId} (${toShopDateKey(item.createdAt)}) · ${item.deviceModel} — জমা ${formatBDT(item.allocateAmount)} [${statusText}]`
      );
    }
  }

  lines.push("");
  lines.push(`ধন্যবাদান্তে, ${settings.shop_name}`);
  return lines.join("\n");
}

export function buildB2BSettlementWhatsAppUrl(
  partnerName: string,
  partnerPhone: string,
  plan: FifoSettlementPlan,
  settings: ShopSettings,
  paymentMethod: string = B2B_PAYMENT_METHODS[0],
  customNote?: string
): string {
  const text = buildB2BSettlementReceiptText(
    partnerName,
    plan,
    settings,
    paymentMethod,
    customNote
  );
  const waPhone = formatWhatsAppPhoneBD(partnerPhone);
  const base = waPhone ? `https://wa.me/${waPhone}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

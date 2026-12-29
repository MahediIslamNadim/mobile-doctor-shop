import type { AnalyticsPeriodFilter } from "@/lib/analytics";
import { todayDateKey, toShopDateKey } from "@/lib/format";
import type { RepairJob } from "@/lib/types";

export type RepairProblemCategory =
  | "Display / Touch"
  | "IC / Motherboard"
  | "Battery"
  | "Charging / Port"
  | "Software / FRP"
  | "অন্যান্য (Other)";

export interface CategoryTurnaroundStat {
  category: RepairProblemCategory;
  deliveredCount: number;
  avgHours: number;
  sameDayRatePct: number;
  fastestHours: number;
  slowestHours: number;
}

export interface TurnaroundAnalyticsReport {
  deliveredCount: number;
  avgHours: number;
  medianHours: number;
  fastestHours: number | null;
  slowestHours: number | null;
  sameDayCount: number;
  sameDayRatePct: number;
  within48hCount: number;
  within48hRatePct: number;
  over72hCount: number;
  activePendingCount: number;
  activeWorkingCount: number;
  activeReadyCount: number;
  byCategory: CategoryTurnaroundStat[];
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function parseDateKeyToUtcMs(dateKey: string): number {
  const parts = dateKey.split("-").map((p) => Number(p));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return Number.NaN;
  }
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function matchesPeriod(
  dateKey: string,
  period: AnalyticsPeriodFilter,
  referenceDateKey: string
): boolean {
  if (period === "ALL") return true;
  if (period === "LAST_7_DAYS") {
    const targetMs = parseDateKeyToUtcMs(dateKey);
    const refMs = parseDateKeyToUtcMs(referenceDateKey);
    if (!Number.isFinite(targetMs) || !Number.isFinite(refMs)) return false;
    const diffDays = Math.floor((refMs - targetMs) / 86_400_000);
    return diffDays >= 0 && diffDays <= 6;
  }
  return dateKey.startsWith(period);
}

export function classifyRepairCategory(problem: string): RepairProblemCategory {
  const text = (problem || "").trim();
  if (/display|lcd|oled|amoled|touch|glass|screen|ডিসপ্লে|টাচ|গ্লাস/i.test(text)) {
    return "Display / Touch";
  }
  if (/\bic\b|motherboard|board|cpu|emmc|ufs|pmic|short|dead|water|reball|মাদারবোর্ড|ডেড|শর্ট|আইসি/i.test(text)) {
    return "IC / Motherboard";
  }
  if (/battery|backup|ব্যাটারি|ব্যাকআপ/i.test(text)) {
    return "Battery";
  }
  if (/charg|port|usb|type-c|c-port|socket|চার্জ|পোর্ট|সকেট/i.test(text)) {
    return "Charging / Port";
  }
  if (/software|frp|flash|unlock|hang|logo|boot|সফটওয়্যার|লক|ফ্ল্যাশ/i.test(text)) {
    return "Software / FRP";
  }
  return "অন্যান্য (Other)";
}

function computeMedian(sortedValues: number[]): number {
  if (sortedValues.length === 0) return 0;
  const mid = Math.floor(sortedValues.length / 2);
  if (sortedValues.length % 2 === 1) {
    return sortedValues[mid];
  }
  return (sortedValues[mid - 1] + sortedValues[mid]) / 2;
}

export function computeTurnaroundAnalytics(
  jobs: RepairJob[],
  period: AnalyticsPeriodFilter = "ALL",
  referenceDateKey: string = todayDateKey()
): TurnaroundAnalyticsReport {
  let activePendingCount = 0;
  let activeWorkingCount = 0;
  let activeReadyCount = 0;

  const durations: number[] = [];
  const categoryMap = new Map<RepairProblemCategory, number[]>();

  for (const job of jobs) {
    if (job.status === "Pending") {
      activePendingCount += 1;
      continue;
    }
    if (job.status === "Working") {
      activeWorkingCount += 1;
      continue;
    }
    if (job.status === "Ready") {
      activeReadyCount += 1;
      continue;
    }

    if (job.status !== "Delivered" || !job.delivered_at) {
      continue;
    }

    const deliveredKey = toShopDateKey(job.delivered_at);
    if (!matchesPeriod(deliveredKey, period, referenceDateKey)) {
      continue;
    }

    const createdMs = Date.parse(job.created_at);
    const deliveredMs = Date.parse(job.delivered_at);
    if (!Number.isFinite(createdMs) || !Number.isFinite(deliveredMs) || deliveredMs < createdMs) {
      continue;
    }

    const hours = (deliveredMs - createdMs) / 3_600_000;
    durations.push(hours);

    const category = classifyRepairCategory(job.problem);
    const list = categoryMap.get(category) ?? [];
    list.push(hours);
    categoryMap.set(category, list);
  }

  durations.sort((a, b) => a - b);
  const deliveredCount = durations.length;

  const totalHours = durations.reduce((sum, h) => sum + h, 0);
  const avgHours = deliveredCount > 0 ? roundOneDecimal(totalHours / deliveredCount) : 0;
  const medianHours = deliveredCount > 0 ? roundOneDecimal(computeMedian(durations)) : 0;
  const fastestHours = deliveredCount > 0 ? roundOneDecimal(durations[0]) : null;
  const slowestHours = deliveredCount > 0 ? roundOneDecimal(durations[deliveredCount - 1]) : null;

  const sameDayCount = durations.filter((h) => h <= 24).length;
  const within48hCount = durations.filter((h) => h <= 48).length;
  const over72hCount = durations.filter((h) => h > 72).length;

  const sameDayRatePct =
    deliveredCount > 0 ? Math.round((sameDayCount / deliveredCount) * 100) : 0;
  const within48hRatePct =
    deliveredCount > 0 ? Math.round((within48hCount / deliveredCount) * 100) : 0;

  const byCategory: CategoryTurnaroundStat[] = Array.from(categoryMap.entries())
    .map(([category, list]) => {
      const sorted = [...list].sort((a, b) => a - b);
      const count = sorted.length;
      const sum = sorted.reduce((acc, h) => acc + h, 0);
      const catSameDay = sorted.filter((h) => h <= 24).length;
      return {
        category,
        deliveredCount: count,
        avgHours: roundOneDecimal(sum / count),
        sameDayRatePct: Math.round((catSameDay / count) * 100),
        fastestHours: roundOneDecimal(sorted[0]),
        slowestHours: roundOneDecimal(sorted[count - 1]),
      };
    })
    .sort((a, b) => {
      if (b.deliveredCount !== a.deliveredCount) {
        return b.deliveredCount - a.deliveredCount;
      }
      return a.avgHours - b.avgHours;
    });

  return {
    deliveredCount,
    avgHours,
    medianHours,
    fastestHours,
    slowestHours,
    sameDayCount,
    sameDayRatePct,
    within48hCount,
    within48hRatePct,
    over72hCount,
    activePendingCount,
    activeWorkingCount,
    activeReadyCount,
    byCategory,
  };
}

export function formatTurnaroundDuration(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours) || hours < 0) {
    return "—";
  }
  if (hours < 1) {
    return `${Math.max(1, Math.round(hours * 60))} মি.`;
  }
  if (hours < 24) {
    return `${roundOneDecimal(hours)} ঘণ্টা`;
  }
  return `${roundOneDecimal(hours / 24)} দিন`;
}

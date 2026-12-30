import type { AnalyticsPeriodFilter } from "@/lib/analytics";
import { todayDateKey, toShopDateKey } from "@/lib/format";
import type { CashTransaction, RepairJob } from "@/lib/types";

export interface WeekdayStat {
  dayIndex: number; // 0 = Sun .. 6 = Sat
  labelBn: string;
  shortBn: string;
  jobCount: number;
  cashIncome: number;
  repairProfit: number;
  avgJobValue: number;
  jobSharePct: number;
  incomeSharePct: number;
}

export interface WeekdayAnalyticsReport {
  days: WeekdayStat[];
  totalJobs: number;
  totalIncome: number;
  peakByJobs: WeekdayStat | null;
  peakByIncome: WeekdayStat | null;
  quietestDay: WeekdayStat | null;
}

// Saturday-first Bangladesh shop week ordering
const WEEKDAY_ORDER: Array<{ dayIndex: number; labelBn: string; shortBn: string }> = [
  { dayIndex: 6, labelBn: "শনিবার (Sat)", shortBn: "শনি" },
  { dayIndex: 0, labelBn: "রবিবার (Sun)", shortBn: "রবি" },
  { dayIndex: 1, labelBn: "সোমবার (Mon)", shortBn: "সোম" },
  { dayIndex: 2, labelBn: "মঙ্গলবার (Tue)", shortBn: "মঙ্গল" },
  { dayIndex: 3, labelBn: "বুধবার (Wed)", shortBn: "বুধ" },
  { dayIndex: 4, labelBn: "বৃহস্পতিবার (Thu)", shortBn: "বৃহঃ" },
  { dayIndex: 5, labelBn: "শুক্রবার (Fri)", shortBn: "শুক্র" },
];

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

export function getWeekdayFromDateKey(dateKey: string): number | null {
  const ms = parseDateKeyToUtcMs(dateKey);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).getUTCDay();
}

export function computeWeekdayAnalytics(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  period: AnalyticsPeriodFilter = "ALL",
  referenceDateKey: string = todayDateKey()
): WeekdayAnalyticsReport {
  const buckets = new Map<
    number,
    { jobCount: number; billedTotal: number; repairProfit: number; cashIncome: number }
  >();
  for (const w of WEEKDAY_ORDER) {
    buckets.set(w.dayIndex, {
      jobCount: 0,
      billedTotal: 0,
      repairProfit: 0,
      cashIncome: 0,
    });
  }

  let totalJobs = 0;
  for (const job of jobs) {
    if (job.status === "Returned") continue;
    const dateKey = toShopDateKey(job.created_at);
    if (!matchesPeriod(dateKey, period, referenceDateKey)) continue;
    const dayIndex = getWeekdayFromDateKey(dateKey);
    if (dayIndex === null) continue;
    const bucket = buckets.get(dayIndex);
    if (!bucket) continue;

    const serviceCharge = Number(job.service_charge) || 0;
    const partsCost = Number(job.parts_cost) || 0;
    bucket.jobCount += 1;
    bucket.billedTotal += serviceCharge;
    bucket.repairProfit += serviceCharge - partsCost;
    totalJobs += 1;
  }

  let totalIncome = 0;
  for (const tx of transactions) {
    if (tx.type !== "income" || !tx.date) continue;
    if (!matchesPeriod(tx.date, period, referenceDateKey)) continue;
    const dayIndex = getWeekdayFromDateKey(tx.date);
    if (dayIndex === null) continue;
    const bucket = buckets.get(dayIndex);
    if (!bucket) continue;

    const amt = Number(tx.amount) || 0;
    bucket.cashIncome += amt;
    totalIncome += amt;
  }

  const days: WeekdayStat[] = WEEKDAY_ORDER.map((w) => {
    const b = buckets.get(w.dayIndex)!;
    return {
      dayIndex: w.dayIndex,
      labelBn: w.labelBn,
      shortBn: w.shortBn,
      jobCount: b.jobCount,
      cashIncome: b.cashIncome,
      repairProfit: b.repairProfit,
      avgJobValue: b.jobCount > 0 ? Math.round(b.billedTotal / b.jobCount) : 0,
      jobSharePct: totalJobs > 0 ? Math.round((b.jobCount / totalJobs) * 100) : 0,
      incomeSharePct:
        totalIncome > 0 ? Math.round((b.cashIncome / totalIncome) * 100) : 0,
    };
  });

  const peakByJobs =
    totalJobs > 0
      ? days.reduce((best, cur) => (cur.jobCount > best.jobCount ? cur : best), days[0])
      : null;

  const peakByIncome =
    totalIncome > 0
      ? days.reduce((best, cur) => (cur.cashIncome > best.cashIncome ? cur : best), days[0])
      : null;

  const quietestDay =
    totalJobs > 0
      ? days.reduce((min, cur) => (cur.jobCount < min.jobCount ? cur : min), days[0])
      : null;

  return {
    days,
    totalJobs,
    totalIncome,
    peakByJobs,
    peakByIncome,
    quietestDay,
  };
}

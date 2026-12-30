import { AnalyticsPeriodFilter } from "./analytics";
import { todayDateKey, toShopDateKey } from "./format";
import { CustomerType, JobEvent, RepairJob } from "./types";

export interface ChannelMetrics {
  channel: CustomerType;
  labelBn: string;
  totalJobs: number;
  billableJobs: number;
  returnedJobs: number;
  returnRatePct: number;
  warrantyClaims: number;
  revenue: number;
  partsCost: number;
  netProfit: number;
  paidAmount: number;
  dueAmount: number;
  revenueSharePct: number;
  profitSharePct: number;
  avgTicket: number;
  avgNetProfit: number;
  grossMarginPct: number;
  collectionRatePct: number;
}

export interface MonthlyChannelMixRow {
  monthKey: string;
  retailJobs: number;
  b2bJobs: number;
  retailProfit: number;
  b2bProfit: number;
  b2bProfitSharePct: number;
}

export interface ChannelAnalyticsReport {
  period: AnalyticsPeriodFilter;
  totalBillableJobs: number;
  totalRevenue: number;
  totalNetProfit: number;
  retail: ChannelMetrics;
  b2b: ChannelMetrics;
  higherProfitPerJobChannel: CustomerType | "TIE" | null;
  monthlyMix: MonthlyChannelMixRow[];
  insightBn: string;
}

function getLast7DaysCutoffKey(now: Date): string {
  const cutoff = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  return toShopDateKey(cutoff.toISOString());
}

function matchesPeriod(
  dateKey: string,
  period: AnalyticsPeriodFilter,
  now: Date
): boolean {
  if (period === "ALL") return true;
  if (period === "LAST_7_DAYS") {
    const today = now ? toShopDateKey(now.toISOString()) : todayDateKey();
    const cutoff = getLast7DaysCutoffKey(now);
    return dateKey >= cutoff && dateKey <= today;
  }
  return dateKey.startsWith(period);
}

function buildChannelMetrics(
  channel: CustomerType,
  labelBn: string,
  channelJobs: RepairJob[],
  jobEvents: Record<string, JobEvent[]>,
  totalRevenue: number,
  totalPositiveProfit: number
): ChannelMetrics {
  const totalJobs = channelJobs.length;
  let billableJobs = 0;
  let returnedJobs = 0;
  let warrantyClaims = 0;
  let revenue = 0;
  let partsCost = 0;
  let netProfit = 0;
  let paidAmount = 0;
  let dueAmount = 0;

  for (const job of channelJobs) {
    const events = jobEvents[job.id] || [];
    for (const ev of events) {
      if (ev.type === "warranty_claim") {
        warrantyClaims += 1;
      }
    }

    if (job.status === "Returned") {
      returnedJobs += 1;
      continue;
    }

    billableJobs += 1;
    revenue += Math.max(0, Number(job.service_charge) || 0);
    partsCost += Math.max(0, Number(job.parts_cost) || 0);
    netProfit += Number(job.net_profit) || 0;
    paidAmount += Math.max(0, Number(job.paid_amount) || 0);
    dueAmount += Math.max(0, Number(job.due_amount) || 0);
  }

  const returnRatePct =
    totalJobs > 0 ? Math.round((returnedJobs / totalJobs) * 100) : 0;
  const revenueSharePct =
    totalRevenue > 0 ? Math.round((revenue / totalRevenue) * 100) : 0;
  const profitSharePct =
    totalPositiveProfit > 0 && netProfit > 0
      ? Math.round((netProfit / totalPositiveProfit) * 100)
      : 0;
  const avgTicket = billableJobs > 0 ? Math.round(revenue / billableJobs) : 0;
  const avgNetProfit =
    billableJobs > 0 ? Math.round(netProfit / billableJobs) : 0;
  const grossMarginPct =
    revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;
  const collectionRatePct =
    revenue > 0
      ? Math.min(100, Math.round((paidAmount / revenue) * 100))
      : 0;

  return {
    channel,
    labelBn,
    totalJobs,
    billableJobs,
    returnedJobs,
    returnRatePct,
    warrantyClaims,
    revenue,
    partsCost,
    netProfit,
    paidAmount,
    dueAmount,
    revenueSharePct,
    profitSharePct,
    avgTicket,
    avgNetProfit,
    grossMarginPct,
    collectionRatePct,
  };
}

function buildMonthlyMix(jobs: RepairJob[], maxMonths = 6): MonthlyChannelMixRow[] {
  const map = new Map<
    string,
    { retailJobs: number; b2bJobs: number; retailProfit: number; b2bProfit: number }
  >();

  for (const job of jobs) {
    if (job.status === "Returned") continue;
    const dateKey = toShopDateKey(job.delivered_at || job.created_at);
    const monthKey = dateKey.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;

    const bucket = map.get(monthKey) || {
      retailJobs: 0,
      b2bJobs: 0,
      retailProfit: 0,
      b2bProfit: 0,
    };
    const profit = Number(job.net_profit) || 0;
    if (job.customer_type === "B2B") {
      bucket.b2bJobs += 1;
      bucket.b2bProfit += profit;
    } else {
      bucket.retailJobs += 1;
      bucket.retailProfit += profit;
    }
    map.set(monthKey, bucket);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-maxMonths)
    .map(([monthKey, b]) => {
      const posRetail = Math.max(0, b.retailProfit);
      const posB2b = Math.max(0, b.b2bProfit);
      const totalPos = posRetail + posB2b;
      return {
        monthKey,
        retailJobs: b.retailJobs,
        b2bJobs: b.b2bJobs,
        retailProfit: b.retailProfit,
        b2bProfit: b.b2bProfit,
        b2bProfitSharePct:
          totalPos > 0 ? Math.round((posB2b / totalPos) * 100) : 0,
      };
    });
}

function buildChannelInsight(
  retail: ChannelMetrics,
  b2b: ChannelMetrics,
  higherChannel: CustomerType | "TIE" | null
): string {
  if (retail.billableJobs === 0 && b2b.billableJobs === 0) {
    return "এই সময়কালে চ্যানেল তুলনার জন্য কোনো বিলযোগ্য জব পাওয়া যায়নি।";
  }
  if (b2b.billableJobs === 0) {
    return `এই সময়কালে ১০০% আয় রিটেইল কাস্টমার থেকে এসেছে (গড় নিট লাভ ৳${retail.avgNetProfit.toLocaleString("en-US")}/জব)। B2B পার্টনার দোকানদারদের IC কাজ বাড়ালে ব্যাকএন্ড ভলিউম বাড়বে।`;
  }
  if (retail.billableJobs === 0) {
    return `এই সময়কালে ১০০% আয় B2B পার্টনার চ্যানেল থেকে এসেছে (গড় নিট লাভ ৳${b2b.avgNetProfit.toLocaleString("en-US")}/জব, আদায় হার ${b2b.collectionRatePct}%)।`;
  }

  const diff = Math.abs(retail.avgNetProfit - b2b.avgNetProfit);
  if (higherChannel === "B2B") {
    return `B2B পার্টনার জবে গড় নিট লাভ রিটেইলের চেয়ে ৳${diff.toLocaleString("en-US")} বেশি (মোট লাভের ${b2b.profitSharePct}% B2B থেকে)। B2B আদায় হার ${b2b.collectionRatePct}% বনাম রিটেইল ${retail.collectionRatePct}%।`;
  }
  if (higherChannel === "Retail") {
    return `রিটেইল জবে গড় নিট লাভ B2B-এর চেয়ে ৳${diff.toLocaleString("en-US")} বেশি (মার্জিন ${retail.grossMarginPct}% বনাম B2B ${b2b.grossMarginPct}%)। B2B চ্যানেল মোট নিট লাভের ${b2b.profitSharePct}% জোগান দিচ্ছে।`;
  }
  return `রিটেইল ও B2B উভয় চ্যানেলে জবপ্রতি গড় নিট লাভ সমান (৳${retail.avgNetProfit.toLocaleString("en-US")})। রিটেইল আদায় হার ${retail.collectionRatePct}% ও B2B ${b2b.collectionRatePct}%।`;
}

/**
 * Computes side-by-side Retail vs. B2B channel profitability, margin, collection rate,
 * return/warranty quality, and 6-month profit mix trend.
 */
export function computeChannelAnalytics(
  jobs: RepairJob[],
  jobEvents: Record<string, JobEvent[]> = {},
  period: AnalyticsPeriodFilter = "ALL",
  now: Date = new Date()
): ChannelAnalyticsReport {
  const periodJobs = jobs.filter((job) => {
    const dateKey = toShopDateKey(job.delivered_at || job.created_at);
    return matchesPeriod(dateKey, period, now);
  });

  const retailJobs = periodJobs.filter((j) => j.customer_type !== "B2B");
  const b2bJobs = periodJobs.filter((j) => j.customer_type === "B2B");

  const billablePeriodJobs = periodJobs.filter((j) => j.status !== "Returned");
  const totalRevenue = billablePeriodJobs.reduce(
    (sum, j) => sum + Math.max(0, Number(j.service_charge) || 0),
    0
  );
  const totalNetProfit = billablePeriodJobs.reduce(
    (sum, j) => sum + (Number(j.net_profit) || 0),
    0
  );

  const retailProfitRaw = retailJobs
    .filter((j) => j.status !== "Returned")
    .reduce((sum, j) => sum + (Number(j.net_profit) || 0), 0);
  const b2bProfitRaw = b2bJobs
    .filter((j) => j.status !== "Returned")
    .reduce((sum, j) => sum + (Number(j.net_profit) || 0), 0);
  const totalPositiveProfit =
    Math.max(0, retailProfitRaw) + Math.max(0, b2bProfitRaw);

  const retail = buildChannelMetrics(
    "Retail",
    "রিটেইল (Walk-in)",
    retailJobs,
    jobEvents,
    totalRevenue,
    totalPositiveProfit
  );
  const b2b = buildChannelMetrics(
    "B2B",
    "B2B পার্টনার",
    b2bJobs,
    jobEvents,
    totalRevenue,
    totalPositiveProfit
  );

  let higherProfitPerJobChannel: CustomerType | "TIE" | null = null;
  if (retail.billableJobs > 0 && b2b.billableJobs > 0) {
    if (retail.avgNetProfit > b2b.avgNetProfit) {
      higherProfitPerJobChannel = "Retail";
    } else if (b2b.avgNetProfit > retail.avgNetProfit) {
      higherProfitPerJobChannel = "B2B";
    } else {
      higherProfitPerJobChannel = "TIE";
    }
  } else if (retail.billableJobs > 0) {
    higherProfitPerJobChannel = "Retail";
  } else if (b2b.billableJobs > 0) {
    higherProfitPerJobChannel = "B2B";
  }

  return {
    period,
    totalBillableJobs: retail.billableJobs + b2b.billableJobs,
    totalRevenue,
    totalNetProfit,
    retail,
    b2b,
    higherProfitPerJobChannel,
    monthlyMix: buildMonthlyMix(jobs, 6),
    insightBn: buildChannelInsight(retail, b2b, higherProfitPerJobChannel),
  };
}

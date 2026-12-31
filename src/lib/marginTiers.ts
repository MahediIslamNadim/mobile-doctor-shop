import { RepairJob } from "./types";

export type TicketTierKey = "micro" | "mid" | "high" | "premium";

export interface TicketTierRow {
  key: TicketTierKey;
  label: string;
  rangeLabel: string;
  jobCount: number;
  jobSharePct: number;
  totalRevenue: number;
  totalPartsCost: number;
  totalProfit: number;
  revenueSharePct: number;
  profitSharePct: number;
  avgTicket: number;
  avgMarginPct: number;
}

export interface LowMarginJobAlert {
  job: RepairJob;
  netProfit: number;
  marginPct: number;
}

export interface MarginTiersReport {
  evaluatedJobCount: number;
  totalRevenue: number;
  totalPartsCost: number;
  totalProfit: number;
  overallMarginPct: number;
  avgTicketSize: number;
  topProfitTier: TicketTierRow | null;
  tiers: TicketTierRow[];
  lowMarginJobs: LowMarginJobAlert[];
}

interface TierSpec {
  key: TicketTierKey;
  label: string;
  rangeLabel: string;
  matches: (charge: number) => boolean;
}

const TIER_SPECS: TierSpec[] = [
  {
    key: "micro",
    label: "ছোট / কুইক কাজ",
    rangeLabel: "≤ ৳500",
    matches: (c) => c <= 500,
  },
  {
    key: "mid",
    label: "মাঝারি রিপেয়ার",
    rangeLabel: "৳501 – ৳1,500",
    matches: (c) => c > 500 && c <= 1500,
  },
  {
    key: "high",
    label: "বড় ডিসপ্লে / IC",
    rangeLabel: "৳1,501 – ৳3,000",
    matches: (c) => c > 1500 && c <= 3000,
  },
  {
    key: "premium",
    label: "প্রিমিয়াম / মাদারবোর্ড",
    rangeLabel: "> ৳3,000",
    matches: (c) => c > 3000,
  },
];

export function classifyTicketTier(serviceCharge: number): TicketTierKey {
  for (const spec of TIER_SPECS) {
    if (spec.matches(serviceCharge)) return spec.key;
  }
  return "premium";
}

export function computeMarginTiersReport(
  jobs: RepairJob[],
  lowMarginThresholdPct = 25
): MarginTiersReport {
  // Exclude Returned jobs from revenue/margin performance tiers
  const validJobs = jobs.filter(
    (j) => j.status !== "Returned" && j.service_charge > 0
  );

  const buckets: Record<
    TicketTierKey,
    { count: number; revenue: number; parts: number; profit: number }
  > = {
    micro: { count: 0, revenue: 0, parts: 0, profit: 0 },
    mid: { count: 0, revenue: 0, parts: 0, profit: 0 },
    high: { count: 0, revenue: 0, parts: 0, profit: 0 },
    premium: { count: 0, revenue: 0, parts: 0, profit: 0 },
  };

  let totalRevenue = 0;
  let totalPartsCost = 0;
  let totalProfit = 0;
  const lowMarginJobs: LowMarginJobAlert[] = [];

  for (const job of validJobs) {
    const charge = Math.max(0, Number(job.service_charge) || 0);
    const parts = Math.max(0, Number(job.parts_cost) || 0);
    const profit = charge - parts;
    const marginPct = charge > 0 ? Math.round((profit / charge) * 100) : 0;

    const key = classifyTicketTier(charge);
    buckets[key].count += 1;
    buckets[key].revenue += charge;
    buckets[key].parts += parts;
    buckets[key].profit += profit;

    totalRevenue += charge;
    totalPartsCost += parts;
    totalProfit += profit;

    if (marginPct < lowMarginThresholdPct || profit <= 0) {
      lowMarginJobs.push({ job, netProfit: profit, marginPct });
    }
  }

  const totalCount = validJobs.length;
  const positiveProfitDenominator = Math.max(1, totalProfit);

  const tiers: TicketTierRow[] = TIER_SPECS.map((spec) => {
    const b = buckets[spec.key];
    return {
      key: spec.key,
      label: spec.label,
      rangeLabel: spec.rangeLabel,
      jobCount: b.count,
      jobSharePct:
        totalCount > 0 ? Math.round((b.count / totalCount) * 100) : 0,
      totalRevenue: b.revenue,
      totalPartsCost: b.parts,
      totalProfit: b.profit,
      revenueSharePct:
        totalRevenue > 0 ? Math.round((b.revenue / totalRevenue) * 100) : 0,
      profitSharePct:
        totalProfit > 0
          ? Math.round((b.profit / positiveProfitDenominator) * 100)
          : 0,
      avgTicket: b.count > 0 ? Math.round(b.revenue / b.count) : 0,
      avgMarginPct:
        b.revenue > 0 ? Math.round((b.profit / b.revenue) * 100) : 0,
    };
  });

  let topProfitTier: TicketTierRow | null = null;
  for (const row of tiers) {
    if (
      row.jobCount > 0 &&
      (!topProfitTier || row.totalProfit > topProfitTier.totalProfit)
    ) {
      topProfitTier = row;
    }
  }

  lowMarginJobs.sort((a, b) => a.marginPct - b.marginPct);

  return {
    evaluatedJobCount: totalCount,
    totalRevenue,
    totalPartsCost,
    totalProfit,
    overallMarginPct:
      totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 100) : 0,
    avgTicketSize: totalCount > 0 ? Math.round(totalRevenue / totalCount) : 0,
    topProfitTier,
    tiers,
    lowMarginJobs,
  };
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildMarginTiersCsv(report: MarginTiersReport): string {
  const headers = [
    "Tier",
    "Bill Range",
    "Jobs",
    "Job Share %",
    "Total Revenue (BDT)",
    "Parts Cost (BDT)",
    "Net Profit (BDT)",
    "Profit Share %",
    "Avg Ticket (BDT)",
    "Avg Margin %",
  ];

  const rows = report.tiers.map((t) =>
    [
      t.label,
      t.rangeLabel,
      t.jobCount,
      t.jobSharePct,
      t.totalRevenue,
      t.totalPartsCost,
      t.totalProfit,
      t.profitSharePct,
      t.avgTicket,
      t.avgMarginPct,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

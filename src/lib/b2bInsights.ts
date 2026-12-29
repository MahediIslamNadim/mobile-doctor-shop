import { B2BPartnerSummary } from "./b2b";

export type PartnerRiskLevel = "high_risk" | "watch" | "healthy";

export interface B2BPartnerInsight {
  key: string;
  partner: B2BPartnerSummary;
  collectionRatePct: number;
  oldestDueDays: number;
  unpaidJobsCount: number;
  avgProfitPerJob: number;
  riskLevel: PartnerRiskLevel;
}

export interface B2BCollectionInsights {
  overallCollectionRatePct: number;
  totalB2BNetProfit: number;
  avgProfitPerJob: number;
  highRiskCount: number;
  watchCount: number;
  healthyCount: number;
  byKey: Record<string, B2BPartnerInsight>;
  priorityCollection: B2BPartnerInsight[];
}

const MS_PER_DAY = 86_400_000;

function riskRank(level: PartnerRiskLevel): number {
  if (level === "high_risk") return 0;
  if (level === "watch") return 1;
  return 2;
}

export function computeB2BCollectionInsights(
  partners: B2BPartnerSummary[],
  nowMs: number = Date.now()
): B2BCollectionInsights {
  let totalBilled = 0;
  let totalPaid = 0;
  let totalNetProfit = 0;
  let totalJobs = 0;
  let highRiskCount = 0;
  let watchCount = 0;
  let healthyCount = 0;

  const byKey: Record<string, B2BPartnerInsight> = {};
  const dueInsights: B2BPartnerInsight[] = [];

  for (const partner of partners) {
    totalBilled += Math.max(0, partner.totalBilled);
    totalPaid += Math.max(0, partner.totalPaid);
    totalNetProfit += partner.netProfit;
    totalJobs += partner.totalJobs;

    const collectionRatePct =
      partner.totalBilled > 0
        ? Math.min(
            100,
            Math.round((partner.totalPaid / partner.totalBilled) * 1000) / 10
          )
        : 100;

    let oldestDueDays = 0;
    let unpaidJobsCount = 0;

    for (const job of partner.jobs) {
      if (job.status === "Returned") continue;
      if (Number(job.due_amount || 0) > 0) {
        unpaidJobsCount += 1;
        const refIso = job.delivered_at || job.created_at;
        const refMs = Date.parse(refIso);
        if (!Number.isNaN(refMs)) {
          const days = Math.max(0, Math.floor((nowMs - refMs) / MS_PER_DAY));
          if (days > oldestDueDays) oldestDueDays = days;
        }
      }
    }

    let riskLevel: PartnerRiskLevel = "healthy";
    if (partner.totalDue > 0) {
      if (
        oldestDueDays >= 14 ||
        partner.totalDue >= 10000 ||
        collectionRatePct < 50
      ) {
        riskLevel = "high_risk";
        highRiskCount += 1;
      } else if (oldestDueDays >= 7 || collectionRatePct < 80) {
        riskLevel = "watch";
        watchCount += 1;
      } else {
        healthyCount += 1;
      }
    } else {
      healthyCount += 1;
    }

    const insight: B2BPartnerInsight = {
      key: partner.key,
      partner,
      collectionRatePct,
      oldestDueDays,
      unpaidJobsCount,
      avgProfitPerJob:
        partner.totalJobs > 0
          ? Math.round(partner.netProfit / partner.totalJobs)
          : 0,
      riskLevel,
    };

    byKey[partner.key] = insight;
    if (partner.totalDue > 0) {
      dueInsights.push(insight);
    }
  }

  dueInsights.sort((a, b) => {
    const rDiff = riskRank(a.riskLevel) - riskRank(b.riskLevel);
    if (rDiff !== 0) return rDiff;
    if (b.oldestDueDays !== a.oldestDueDays) {
      return b.oldestDueDays - a.oldestDueDays;
    }
    return b.partner.totalDue - a.partner.totalDue;
  });

  const overallCollectionRatePct =
    totalBilled > 0
      ? Math.min(100, Math.round((totalPaid / totalBilled) * 1000) / 10)
      : 100;

  return {
    overallCollectionRatePct,
    totalB2BNetProfit: totalNetProfit,
    avgProfitPerJob: totalJobs > 0 ? Math.round(totalNetProfit / totalJobs) : 0,
    highRiskCount,
    watchCount,
    healthyCount,
    byKey,
    priorityCollection: dueInsights,
  };
}

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function exportB2BPartnersCsv(
  partners: B2BPartnerSummary[],
  insights: B2BCollectionInsights
): string {
  const headers = [
    "Partner Shop",
    "Phone",
    "Total Jobs",
    "Active Jobs",
    "Total Billed (BDT)",
    "Total Paid (BDT)",
    "Total Due (BDT)",
    "Net Profit (BDT)",
    "Collection Rate (%)",
    "Oldest Due (Days)",
    "Risk Level",
  ];

  const rows = partners.map((p) => {
    const ins = insights.byKey[p.key];
    return [
      p.shopName,
      p.phone,
      p.totalJobs,
      p.activeJobs,
      p.totalBilled,
      p.totalPaid,
      p.totalDue,
      p.netProfit,
      ins ? ins.collectionRatePct : 100,
      ins ? ins.oldestDueDays : 0,
      ins ? ins.riskLevel : "healthy",
    ];
  });

  return `\uFEFF${[headers, ...rows]
    .map((r) => r.map(csvCell).join(","))
    .join("\n")}`;
}

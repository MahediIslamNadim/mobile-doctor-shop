import { extractAsciiDigits } from "./textNormalize";
import { AnalyticsPeriodFilter } from "./analytics";
import { todayDateKey, toShopDateKey } from "./format";
import { RepairJob } from "./types";

export type QualityGrade = "EXCELLENT" | "GOOD" | "NEEDS_ATTENTION" | "NO_DATA";

export interface ProblemReturnRow {
  category: string;
  closedCount: number;
  deliveredCount: number;
  returnedCount: number;
  returnRatePct: number;
  returnedPartsCost: number;
}

export interface ComebackCase {
  currentJobId: string;
  previousJobId: string;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  problem: string;
  previousDate: string;
  currentDate: string;
  daysBetween: number;
  withinWarranty: boolean;
}

export interface RepairQualityReport {
  period: AnalyticsPeriodFilter;
  closedCount: number;
  deliveredCount: number;
  returnedCount: number;
  firstTimeFixRatePct: number;
  returnRatePct: number;
  returnedPartsCost: number;
  comebackCount: number;
  warrantyComebackCount: number;
  grade: QualityGrade;
  problemReturnRates: ProblemReturnRow[];
  comebackCases: ComebackCase[];
  insightBn: string;
}

function isDateInPeriod(dateKey: string, period: AnalyticsPeriodFilter): boolean {
  if (period === "ALL") return true;
  if (period === "LAST_7_DAYS") {
    const today = new Date(`${todayDateKey()}T00:00:00Z`).getTime();
    const target = new Date(`${dateKey}T00:00:00Z`).getTime();
    if (!Number.isFinite(today) || !Number.isFinite(target)) return false;
    const diffDays = (today - target) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= 6;
  }
  return dateKey.startsWith(period);
}

function normalizePhone(phone: string): string {
  const digits = extractAsciiDigits(phone);
  if (digits.length >= 11 && digits.startsWith("880")) {
    return digits.slice(2);
  }
  return digits;
}

function normalizeModel(model: string): string {
  return (model || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function classifyProblemCategory(problem: string): string {
  const p = (problem || "").toLowerCase();
  if (/display|lcd|oled|touch|glass|screen|ডিসপ্লে|টাচ/.test(p)) {
    return "Display / Touch";
  }
  if (/ic|motherboard|board|cpu|emmc|dead|short|power|pmi|network|মাদারবোর্ড|আইসি|ডেড/.test(p)) {
    return "IC / Motherboard";
  }
  if (/battery|ব্যাটারি/.test(p)) {
    return "Battery";
  }
  if (/charg|port|usb|type-c|pin|চার্জিং|পোর্ট/.test(p)) {
    return "Charging / Port";
  }
  if (/frp|software|flash|unlock|lock|সফটওয়্যার|ফ্ল্যাশ|লক/.test(p)) {
    return "Software / FRP";
  }
  if (/speaker|mic|earpiece|camera|sensor|স্পিকার|মাইক|ক্যামেরা/.test(p)) {
    return "Audio / Camera";
  }
  return "অন্যান্য রিপেয়ার";
}

function daysBetweenDateKeys(earlierKey: string, laterKey: string): number {
  const t1 = new Date(`${earlierKey}T00:00:00Z`).getTime();
  const t2 = new Date(`${laterKey}T00:00:00Z`).getTime();
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return -1;
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

/**
 * Audits repair quality: First-Time Fix Rate, Return Rate, Parts Loss on Returns,
 * category-level return hotspots, and repeat device comeback / warranty rework detection.
 */
export function computeRepairQualityAudit(
  allJobs: RepairJob[],
  period: AnalyticsPeriodFilter = "ALL"
): RepairQualityReport {
  const periodJobs = allJobs.filter((j) =>
    isDateInPeriod(toShopDateKey(j.created_at), period)
  );

  const closedJobs = periodJobs.filter(
    (j) => j.status === "Delivered" || j.status === "Returned"
  );

  const deliveredCount = closedJobs.filter((j) => j.status === "Delivered").length;
  const returnedJobs = closedJobs.filter((j) => j.status === "Returned");
  const returnedCount = returnedJobs.length;
  const closedCount = closedJobs.length;

  const firstTimeFixRatePct =
    closedCount > 0 ? Math.round((deliveredCount / closedCount) * 1000) / 10 : 100;
  const returnRatePct =
    closedCount > 0 ? Math.round((returnedCount / closedCount) * 1000) / 10 : 0;

  const returnedPartsCost = returnedJobs.reduce(
    (sum, j) => sum + Math.max(0, Number(j.parts_cost) || 0),
    0
  );

  // Category-level return breakdown
  const catMap = new Map<
    string,
    { delivered: number; returned: number; partsLoss: number }
  >();
  for (const job of closedJobs) {
    const cat = classifyProblemCategory(job.problem);
    const entry = catMap.get(cat) || { delivered: 0, returned: 0, partsLoss: 0 };
    if (job.status === "Returned") {
      entry.returned += 1;
      entry.partsLoss += Math.max(0, Number(job.parts_cost) || 0);
    } else {
      entry.delivered += 1;
    }
    catMap.set(cat, entry);
  }

  const problemReturnRates: ProblemReturnRow[] = Array.from(catMap.entries())
    .map(([category, stats]) => {
      const total = stats.delivered + stats.returned;
      return {
        category,
        closedCount: total,
        deliveredCount: stats.delivered,
        returnedCount: stats.returned,
        returnRatePct: total > 0 ? Math.round((stats.returned / total) * 1000) / 10 : 0,
        returnedPartsCost: stats.partsLoss,
      };
    })
    .sort((a, b) => {
      if (b.returnRatePct !== a.returnRatePct) return b.returnRatePct - a.returnRatePct;
      if (b.returnedCount !== a.returnedCount) return b.returnedCount - a.returnedCount;
      return b.closedCount - a.closedCount;
    });

  // Repeat comeback / warranty rework detection across full history,
  // scoped to current jobs falling inside the selected period.
  const deviceGroups = new Map<string, RepairJob[]>();
  for (const job of allJobs) {
    const phone = normalizePhone(job.customer_phone);
    const model = normalizeModel(job.device_model);
    if (!phone || !model) continue;
    const key = `${phone}::${model}`;
    const list = deviceGroups.get(key) || [];
    list.push(job);
    deviceGroups.set(key, list);
  }

  const comebackCases: ComebackCase[] = [];
  for (const group of deviceGroups.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) =>
      (a.created_at || "").localeCompare(b.created_at || "")
    );
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const currDate = toShopDateKey(curr.created_at);
      if (!isDateInPeriod(currDate, period)) continue;

      const prevDate = toShopDateKey(prev.delivered_at || prev.created_at);
      const daysBetween = daysBetweenDateKeys(prevDate, currDate);
      if (daysBetween < 0) continue;

      const warrantyWindow = Math.max(0, Number(prev.warranty_days) || 0);
      const withinWarranty = warrantyWindow > 0 && daysBetween <= warrantyWindow;
      const isShortComeback = daysBetween <= 30;

      if (withinWarranty || isShortComeback) {
        comebackCases.push({
          currentJobId: curr.id,
          previousJobId: prev.id,
          customerName: curr.customer_name,
          customerPhone: curr.customer_phone,
          deviceModel: curr.device_model,
          problem: curr.problem,
          previousDate: prevDate,
          currentDate: currDate,
          daysBetween,
          withinWarranty,
        });
      }
    }
  }

  comebackCases.sort((a, b) => b.currentDate.localeCompare(a.currentDate));
  const comebackCount = comebackCases.length;
  const warrantyComebackCount = comebackCases.filter((c) => c.withinWarranty).length;

  let grade: QualityGrade = "NO_DATA";
  if (closedCount > 0) {
    if (firstTimeFixRatePct >= 95 && warrantyComebackCount === 0) {
      grade = "EXCELLENT";
    } else if (firstTimeFixRatePct >= 88) {
      grade = "GOOD";
    } else {
      grade = "NEEDS_ATTENTION";
    }
  }

  let insightBn = "কোয়ালিটি অডিটের জন্য পর্যাপ্ত সম্পন্ন বা রিটার্ন জব নেই।";
  if (closedCount > 0) {
    const worstCat = problemReturnRates.find((r) => r.returnedCount > 0);
    if (returnedCount === 0 && comebackCount === 0) {
      insightBn = `চমৎকার পারফরম্যান্স! এই সময়ে ${deliveredCount}টি ডেলিভার্ড জবে কোনো রিটার্ন বা ওয়ারেন্টি রি-ওয়ার্ক হয়নি।`;
    } else if (worstCat) {
      insightBn = `সফল রিপেয়ার রেট ${firstTimeFixRatePct}%। সবচেয়ে বেশি রিটার্ন হয়েছে "${worstCat.category}" খাতে (${worstCat.returnedCount}টি, ${worstCat.returnRatePct}%) — এই খাতের পার্টস কোয়ালিটি ও টেস্টিং যাচাই করুন।`;
    } else {
      insightBn = `সফল রিপেয়ার রেট ${firstTimeFixRatePct}%, তবে ৩০ দিন/ওয়ারেন্টির মধ্যে ${comebackCount}টি ডিভাইস পুনরায় ফিরে এসেছে।`;
    }
  }

  return {
    period,
    closedCount,
    deliveredCount,
    returnedCount,
    firstTimeFixRatePct,
    returnRatePct,
    returnedPartsCost,
    comebackCount,
    warrantyComebackCount,
    grade,
    problemReturnRates,
    comebackCases: comebackCases.slice(0, 8),
    insightBn,
  };
}

import { AnalyticsPeriodFilter } from "./analytics";
import { todayDateKey, toShopDateKey } from "./format";
import { JobEvent, RepairJob } from "./types";

export type DeviceBrand =
  | "Xiaomi / Redmi"
  | "Samsung"
  | "iPhone / Apple"
  | "Oppo / Realme"
  | "Vivo"
  | "Tecno / Infinix / Itel"
  | "Poco"
  | "OnePlus / Pixel"
  | "Symphony / Walton"
  | "অন্যান্য (Other)";

export interface BrandProfitRow {
  brand: DeviceBrand;
  totalJobs: number;
  deliveredJobs: number;
  returnedJobs: number;
  warrantyClaims: number;
  revenue: number;
  partsCost: number;
  netProfit: number;
  avgProfitPerJob: number;
  returnRatePct: number;
}

export interface ModelProfitRow {
  model: string;
  brand: DeviceBrand;
  totalJobs: number;
  deliveredJobs: number;
  returnedJobs: number;
  warrantyClaims: number;
  revenue: number;
  netProfit: number;
  avgProfitPerJob: number;
}

export interface DeviceAnalyticsReport {
  totalJobs: number;
  deliveredCount: number;
  returnedCount: number;
  warrantyClaimCount: number;
  successRatePct: number;
  returnRatePct: number;
  warrantyClaimRatePct: number;
  topBrand: BrandProfitRow | null;
  brands: BrandProfitRow[];
  topModels: ModelProfitRow[];
}

export function detectDeviceBrand(deviceModel: string): DeviceBrand {
  const m = (deviceModel || "").trim().toLowerCase();
  if (!m) return "অন্যান্য (Other)";
  if (/\bpoco\b/.test(m)) return "Poco";
  if (/\b(redmi|xiaomi|mi\s*\d|mi\s*note|mi\s*a\d)\b/.test(m)) {
    return "Xiaomi / Redmi";
  }
  if (/\b(samsung|galaxy|sm-)\b/.test(m)) return "Samsung";
  if (/\b(iphone|ipad|apple)\b/.test(m)) return "iPhone / Apple";
  if (/\b(oppo|realme|narzo|reno)\b/.test(m)) return "Oppo / Realme";
  if (/\b(vivo|iqoo)\b/.test(m)) return "Vivo";
  if (/\b(tecno|infinix|itel|camon|spark|hot\s*\d)\b/.test(m)) {
    return "Tecno / Infinix / Itel";
  }
  if (/\b(oneplus|pixel|google)\b/.test(m)) return "OnePlus / Pixel";
  if (/\b(symphony|walton|primo)\b/.test(m)) return "Symphony / Walton";
  return "অন্যান্য (Other)";
}

function matchesPeriod(
  dateKey: string,
  period: AnalyticsPeriodFilter,
  referenceDateKey: string
): boolean {
  if (period === "ALL") return true;
  if (period === "LAST_7_DAYS") {
    const refMs = Date.parse(`${referenceDateKey}T00:00:00Z`);
    const curMs = Date.parse(`${dateKey}T00:00:00Z`);
    if (Number.isNaN(refMs) || Number.isNaN(curMs)) return true;
    const diffDays = Math.floor((refMs - curMs) / 86_400_000);
    return diffDays >= 0 && diffDays < 7;
  }
  return dateKey.startsWith(period);
}

export function computeDeviceProfitability(
  jobs: RepairJob[],
  jobEvents: Record<string, JobEvent[]> = {},
  period: AnalyticsPeriodFilter = "ALL",
  referenceDateKey: string = todayDateKey()
): DeviceAnalyticsReport {
  const brandMap = new Map<DeviceBrand, BrandProfitRow>();
  const modelMap = new Map<string, ModelProfitRow>();

  let totalJobs = 0;
  let deliveredCount = 0;
  let returnedCount = 0;
  let warrantyClaimCount = 0;

  for (const job of jobs) {
    const dateKey = toShopDateKey(job.created_at);
    if (!matchesPeriod(dateKey, period, referenceDateKey)) continue;

    totalJobs += 1;
    const isDelivered = job.status === "Delivered";
    const isReturned = job.status === "Returned";
    if (isDelivered) deliveredCount += 1;
    if (isReturned) returnedCount += 1;

    const events = jobEvents[job.id] || [];
    const claims = events.filter((e) => e.type === "warranty_claim").length;
    warrantyClaimCount += claims;

    const brand = detectDeviceBrand(job.device_model);
    const revenue = isReturned ? 0 : Math.max(0, Number(job.service_charge || 0));
    const partsCost = isReturned ? 0 : Math.max(0, Number(job.parts_cost || 0));
    const netProfit = isReturned ? 0 : Number(job.net_profit || 0);

    const bRow = brandMap.get(brand) || {
      brand,
      totalJobs: 0,
      deliveredJobs: 0,
      returnedJobs: 0,
      warrantyClaims: 0,
      revenue: 0,
      partsCost: 0,
      netProfit: 0,
      avgProfitPerJob: 0,
      returnRatePct: 0,
    };
    bRow.totalJobs += 1;
    if (isDelivered) bRow.deliveredJobs += 1;
    if (isReturned) bRow.returnedJobs += 1;
    bRow.warrantyClaims += claims;
    bRow.revenue += revenue;
    bRow.partsCost += partsCost;
    bRow.netProfit += netProfit;
    brandMap.set(brand, bRow);

    const modelLabel = (job.device_model || "অজানা মডেল").trim();
    const modelKey = modelLabel.toLowerCase();
    const mRow = modelMap.get(modelKey) || {
      model: modelLabel,
      brand,
      totalJobs: 0,
      deliveredJobs: 0,
      returnedJobs: 0,
      warrantyClaims: 0,
      revenue: 0,
      netProfit: 0,
      avgProfitPerJob: 0,
    };
    mRow.totalJobs += 1;
    if (isDelivered) mRow.deliveredJobs += 1;
    if (isReturned) mRow.returnedJobs += 1;
    mRow.warrantyClaims += claims;
    mRow.revenue += revenue;
    mRow.netProfit += netProfit;
    modelMap.set(modelKey, mRow);
  }

  const brands = Array.from(brandMap.values())
    .map((b) => {
      const nonReturned = Math.max(1, b.totalJobs - b.returnedJobs);
      return {
        ...b,
        avgProfitPerJob:
          b.totalJobs - b.returnedJobs > 0
            ? Math.round(b.netProfit / nonReturned)
            : 0,
        returnRatePct:
          b.totalJobs > 0
            ? Math.round((b.returnedJobs / b.totalJobs) * 1000) / 10
            : 0,
      };
    })
    .sort((a, b) => {
      if (b.netProfit !== a.netProfit) return b.netProfit - a.netProfit;
      return b.totalJobs - a.totalJobs;
    });

  const topModels = Array.from(modelMap.values())
    .map((m) => {
      const nonReturned = m.totalJobs - m.returnedJobs;
      return {
        ...m,
        avgProfitPerJob:
          nonReturned > 0 ? Math.round(m.netProfit / nonReturned) : 0,
      };
    })
    .sort((a, b) => {
      if (b.netProfit !== a.netProfit) return b.netProfit - a.netProfit;
      return b.totalJobs - a.totalJobs;
    })
    .slice(0, 8);

  const finalizedCount = deliveredCount + returnedCount;
  const successRatePct =
    finalizedCount > 0
      ? Math.round((deliveredCount / finalizedCount) * 1000) / 10
      : 0;
  const returnRatePct =
    totalJobs > 0 ? Math.round((returnedCount / totalJobs) * 1000) / 10 : 0;
  const warrantyClaimRatePct =
    deliveredCount > 0
      ? Math.round((warrantyClaimCount / deliveredCount) * 1000) / 10
      : 0;

  return {
    totalJobs,
    deliveredCount,
    returnedCount,
    warrantyClaimCount,
    successRatePct,
    returnRatePct,
    warrantyClaimRatePct,
    topBrand: brands[0] || null,
    brands,
    topModels,
  };
}

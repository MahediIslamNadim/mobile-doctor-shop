import { todayDateKey } from "./format";

export type AssetCategory =
  | "microscope_optics"
  | "rework_soldering"
  | "power_diagnostics"
  | "display_separator"
  | "programmer_software"
  | "furniture_power"
  | "other";

export type AssetStatus = "active" | "needs_service" | "retired";

export interface WorkshopAsset {
  id: string;
  name: string;
  category: AssetCategory;
  brandModel: string;
  purchaseDate: string; // YYYY-MM-DD
  purchaseCost: number;
  warrantyMonths: number;
  status: AssetStatus;
  serviceIntervalDays: number;
  lastServicedDate: string; // YYYY-MM-DD or ""
  notes: string;
}

export interface AssetCategoryBreakdown {
  category: AssetCategory;
  label: string;
  count: number;
  totalCost: number;
  sharePct: number;
}

export interface WorkshopAssetsSummary {
  totalAssets: number;
  activeAssets: number;
  needsServiceCount: number;
  serviceDueCount: number;
  underWarrantyCount: number;
  totalCapitalInvested: number;
  retiredValue: number;
  byCategory: AssetCategoryBreakdown[];
}

export const WORKSHOP_ASSETS_STORAGE_KEY = "mobile_doctor_workshop_assets_v1";

export const ASSET_CATEGORIES: AssetCategory[] = [
  "microscope_optics",
  "rework_soldering",
  "power_diagnostics",
  "display_separator",
  "programmer_software",
  "furniture_power",
  "other",
];

export const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
  microscope_optics: "মাইক্রোস্কোপ ও অপটিক্স",
  rework_soldering: "হট এয়ার ও সোল্ডারিং",
  power_diagnostics: "ডিসি পাওয়ার ও মাল্টিমিটার",
  display_separator: "সেপারেটর ও গ্লাস মেশিন",
  programmer_software: "ডঙ্গল ও প্রোগ্রামার",
  furniture_power: "IPS / লাইটিং / বেঞ্চ",
  other: "অন্যান্য টুলস",
};

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  active: "সচল",
  needs_service: "সার্ভিস দরকার",
  retired: "অব্যবহৃত / বাতিল",
};

export const STARTER_WORKSHOP_ASSETS: Omit<WorkshopAsset, "id">[] = [
  {
    name: "হট এয়ার রিওয়ার্ক স্টেশন",
    category: "rework_soldering",
    brandModel: "Quick 861DW / Sugon 8610DX",
    purchaseDate: todayDateKey(),
    purchaseCost: 22500,
    warrantyMonths: 6,
    status: "active",
    serviceIntervalDays: 90,
    lastServicedDate: todayDateKey(),
    notes: "হিট গান নজল ও এয়ারফ্লো ক্যালিব্রেশন",
  },
  {
    name: "ডিসি পাওয়ার সাপ্লাই (30V 5A)",
    category: "power_diagnostics",
    brandModel: "Korad KA3005D / Sunshine P-3005D",
    purchaseDate: todayDateKey(),
    purchaseCost: 6800,
    warrantyMonths: 6,
    status: "active",
    serviceIntervalDays: 180,
    lastServicedDate: todayDateKey(),
    notes: "শর্ট-কিলার ও বুট কেবলসহ",
  },
  {
    name: "ডিজিটাল মাল্টিমিটার",
    category: "power_diagnostics",
    brandModel: "Sunshine DT-17N / UNI-T UT61E+",
    purchaseDate: todayDateKey(),
    purchaseCost: 3200,
    warrantyMonths: 12,
    status: "active",
    serviceIntervalDays: 180,
    lastServicedDate: todayDateKey(),
    notes: "ডায়োড মোড ও প্রোব চেক",
  },
  {
    name: "LCD সেপারেটর হট প্লেট",
    category: "display_separator",
    brandModel: "TBK-988 / Mechanic 361",
    purchaseDate: todayDateKey(),
    purchaseCost: 5500,
    warrantyMonths: 6,
    status: "active",
    serviceIntervalDays: 90,
    lastServicedDate: todayDateKey(),
    notes: "ভ্যাকুয়াম সিলিকন ম্যাট পরিষ্কার",
  },
  {
    name: "ট্রাইনোকুলার স্টেরিও মাইক্রোস্কোপ",
    category: "microscope_optics",
    brandModel: "Relife M-11 / Mechanic MC75T",
    purchaseDate: todayDateKey(),
    purchaseCost: 32000,
    warrantyMonths: 12,
    status: "active",
    serviceIntervalDays: 90,
    lastServicedDate: todayDateKey(),
    notes: "0.5x বার্লো লেন্স ও LED রিং লাইট",
  },
];

function parseDateUtc(dateKey: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatDateUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeWarrantyRemainingDays(
  asset: WorkshopAsset,
  referenceDateKey: string = todayDateKey()
): number {
  if (!asset.warrantyMonths || asset.warrantyMonths <= 0) return 0;
  const purchase = parseDateUtc(asset.purchaseDate);
  const ref = parseDateUtc(referenceDateKey);
  if (!purchase || !ref) return 0;
  const expiry = new Date(
    Date.UTC(
      purchase.getUTCFullYear(),
      purchase.getUTCMonth() + asset.warrantyMonths,
      purchase.getUTCDate()
    )
  );
  const diffMs = expiry.getTime() - ref.getTime();
  return Math.max(0, Math.ceil(diffMs / 86_400_000));
}

export function computeNextServiceDate(asset: WorkshopAsset): string | null {
  if (asset.status === "retired" || !asset.serviceIntervalDays || asset.serviceIntervalDays <= 0) {
    return null;
  }
  const baseKey = asset.lastServicedDate || asset.purchaseDate;
  const base = parseDateUtc(baseKey);
  if (!base) return null;
  const next = new Date(base.getTime() + asset.serviceIntervalDays * 86_400_000);
  return formatDateUtc(next);
}

export function isServiceDue(
  asset: WorkshopAsset,
  referenceDateKey: string = todayDateKey()
): boolean {
  if (asset.status === "retired") return false;
  if (asset.status === "needs_service") return true;
  const nextKey = computeNextServiceDate(asset);
  if (!nextKey) return false;
  return nextKey <= referenceDateKey;
}

export function generateNextAssetId(existing: WorkshopAsset[]): string {
  let maxNum = 100;
  for (const a of existing) {
    const match = /^EQ-(\d+)$/i.exec(a.id);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `EQ-${maxNum + 1}`;
}

export function computeWorkshopAssetsSummary(
  assets: WorkshopAsset[],
  referenceDateKey: string = todayDateKey()
): WorkshopAssetsSummary {
  let activeAssets = 0;
  let needsServiceCount = 0;
  let serviceDueCount = 0;
  let underWarrantyCount = 0;
  let totalCapitalInvested = 0;
  let retiredValue = 0;

  const catMap = new Map<AssetCategory, { count: number; totalCost: number }>();
  for (const c of ASSET_CATEGORIES) {
    catMap.set(c, { count: 0, totalCost: 0 });
  }

  for (const asset of assets) {
    const cost = Math.max(0, Number(asset.purchaseCost) || 0);
    if (asset.status === "retired") {
      retiredValue += cost;
      continue;
    }
    totalCapitalInvested += cost;
    if (asset.status === "active") activeAssets += 1;
    if (asset.status === "needs_service") needsServiceCount += 1;
    if (isServiceDue(asset, referenceDateKey)) serviceDueCount += 1;
    if (computeWarrantyRemainingDays(asset, referenceDateKey) > 0) {
      underWarrantyCount += 1;
    }
    const bucket = catMap.get(asset.category) || { count: 0, totalCost: 0 };
    bucket.count += 1;
    bucket.totalCost += cost;
    catMap.set(asset.category, bucket);
  }

  const byCategory: AssetCategoryBreakdown[] = ASSET_CATEGORIES.map((cat) => {
    const b = catMap.get(cat) || { count: 0, totalCost: 0 };
    return {
      category: cat,
      label: ASSET_CATEGORY_LABELS[cat],
      count: b.count,
      totalCost: b.totalCost,
      sharePct:
        totalCapitalInvested > 0
          ? Math.round((b.totalCost / totalCapitalInvested) * 1000) / 10
          : 0,
    };
  })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.totalCost - a.totalCost);

  return {
    totalAssets: assets.length,
    activeAssets,
    needsServiceCount,
    serviceDueCount,
    underWarrantyCount,
    totalCapitalInvested,
    retiredValue,
    byCategory,
  };
}

export function loadWorkshopAssets(): WorkshopAsset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WORKSHOP_ASSETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as WorkshopAsset[]) : [];
  } catch {
    return [];
  }
}

export function saveWorkshopAssets(assets: WorkshopAsset[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      WORKSHOP_ASSETS_STORAGE_KEY,
      JSON.stringify(assets)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function csvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildWorkshopAssetsCsv(
  assets: WorkshopAsset[],
  referenceDateKey: string = todayDateKey()
): string {
  const header = [
    "Asset ID",
    "Name",
    "Category",
    "Brand / Model",
    "Purchase Date",
    "Cost (BDT)",
    "Status",
    "Warranty Days Left",
    "Next Service Date",
    "Notes",
  ].join(",");

  const rows = assets.map((a) =>
    [
      a.id,
      a.name,
      ASSET_CATEGORY_LABELS[a.category],
      a.brandModel,
      a.purchaseDate,
      a.purchaseCost,
      ASSET_STATUS_LABELS[a.status],
      computeWarrantyRemainingDays(a, referenceDateKey),
      computeNextServiceDate(a) || "",
      a.notes,
    ]
      .map(csvCell)
      .join(",")
  );

  return `\uFEFF${[header, ...rows].join("\n")}`;
}

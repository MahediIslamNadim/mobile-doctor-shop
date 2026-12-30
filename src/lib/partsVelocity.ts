import { todayDateKey, toShopDateKey } from "@/lib/format";
import type { InventoryPart, RepairJob } from "@/lib/types";

export interface PartVelocityItem {
  part: InventoryPart;
  used30d: number;
  used90d: number;
  usedAllTime: number;
  lastUsedDateKey: string | null;
  stockValue: number;
  daysOfStockLeft: number | null;
  isDeadStock: boolean;
}

export interface PartsVelocityReport {
  fastMovingParts: PartVelocityItem[];
  deadStockParts: PartVelocityItem[];
  totalUsedUnits30d: number;
  totalUsedUnits90d: number;
  deadStockCount: number;
  deadStockValue: number;
  urgentReorderCount: number;
}

function parseDateKeyToUtcMs(dateKey: string): number {
  const parts = dateKey.split("-").map((p) => Number(p));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return Number.NaN;
  }
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

export function computePartsVelocityReport(
  parts: InventoryPart[],
  jobs: RepairJob[],
  referenceDateKey: string = todayDateKey(),
  limit: number = 6
): PartsVelocityReport {
  const refMs = parseDateKeyToUtcMs(referenceDateKey);
  const usageMap = new Map<
    string,
    { used30d: number; used90d: number; usedAllTime: number; lastUsedDateKey: string | null }
  >();

  let totalUsedUnits30d = 0;
  let totalUsedUnits90d = 0;

  for (const job of jobs) {
    if (job.status === "Returned") continue;
    const partId = job.used_part_id;
    if (!partId) continue;

    const qty = Math.max(1, Number(job.used_part_qty) || 1);
    const jobDateKey = toShopDateKey(job.created_at);
    const jobMs = parseDateKeyToUtcMs(jobDateKey);

    const rec = usageMap.get(partId) ?? {
      used30d: 0,
      used90d: 0,
      usedAllTime: 0,
      lastUsedDateKey: null,
    };

    rec.usedAllTime += qty;
    if (!rec.lastUsedDateKey || jobDateKey > rec.lastUsedDateKey) {
      rec.lastUsedDateKey = jobDateKey;
    }

    if (Number.isFinite(refMs) && Number.isFinite(jobMs)) {
      const diffDays = Math.floor((refMs - jobMs) / 86_400_000);
      if (diffDays >= 0 && diffDays <= 29) {
        rec.used30d += qty;
        totalUsedUnits30d += qty;
      }
      if (diffDays >= 0 && diffDays <= 89) {
        rec.used90d += qty;
        totalUsedUnits90d += qty;
      }
    }

    usageMap.set(partId, rec);
  }

  const allItems: PartVelocityItem[] = parts.map((part) => {
    const rec = usageMap.get(part.id) ?? {
      used30d: 0,
      used90d: 0,
      usedAllTime: 0,
      lastUsedDateKey: null,
    };
    const qtyInStock = Math.max(0, Number(part.qty_in_stock) || 0);
    const unitBuyPrice = Math.max(0, Number(part.unit_buy_price) || 0);
    const stockValue = qtyInStock * unitBuyPrice;

    const monthlyRate = rec.used30d > 0 ? rec.used30d : rec.used90d / 3;
    const daysOfStockLeft =
      monthlyRate > 0 ? Math.round(qtyInStock / (monthlyRate / 30)) : null;

    const isDeadStock = qtyInStock > 0 && rec.used90d === 0;

    return {
      part,
      used30d: rec.used30d,
      used90d: rec.used90d,
      usedAllTime: rec.usedAllTime,
      lastUsedDateKey: rec.lastUsedDateKey,
      stockValue,
      daysOfStockLeft,
      isDeadStock,
    };
  });

  const fastMovingAll = allItems
    .filter((i) => i.used90d > 0)
    .sort((a, b) => {
      if (b.used90d !== a.used90d) return b.used90d - a.used90d;
      return (a.daysOfStockLeft ?? 9999) - (b.daysOfStockLeft ?? 9999);
    });

  const deadStockAll = allItems
    .filter((i) => i.isDeadStock)
    .sort((a, b) => {
      if (b.stockValue !== a.stockValue) return b.stockValue - a.stockValue;
      return b.part.qty_in_stock - a.part.qty_in_stock;
    });

  const deadStockCount = deadStockAll.length;
  const deadStockValue = deadStockAll.reduce((sum, i) => sum + i.stockValue, 0);
  const urgentReorderCount = fastMovingAll.filter(
    (i) => i.daysOfStockLeft !== null && i.daysOfStockLeft <= 14
  ).length;

  return {
    fastMovingParts: fastMovingAll.slice(0, limit),
    deadStockParts: deadStockAll.slice(0, limit),
    totalUsedUnits30d,
    totalUsedUnits90d,
    deadStockCount,
    deadStockValue,
    urgentReorderCount,
  };
}

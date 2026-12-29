import { isLowStock, isOutOfStock } from "./inventory";
import {
  InventoryPart,
  PART_CATEGORIES,
  PART_CATEGORY_LABELS,
  PartCategory,
} from "./types";

export interface CategoryValuationRow {
  category: PartCategory;
  label: string;
  skuCount: number;
  totalUnits: number;
  totalValue: number;
  sharePct: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface TopCapitalPartRow {
  part: InventoryPart;
  stockValue: number;
  sharePct: number;
  isLow: boolean;
  isOut: boolean;
}

export interface InventoryValuationReport {
  totalStockValue: number;
  totalUnits: number;
  totalSkus: number;
  avgUnitCost: number;
  topCategory: CategoryValuationRow | null;
  categories: CategoryValuationRow[];
  topCapitalParts: TopCapitalPartRow[];
}

export function computeInventoryValuation(
  parts: InventoryPart[],
  topPartsLimit: number = 6
): InventoryValuationReport {
  const catMap = new Map<PartCategory, CategoryValuationRow>();

  for (const cat of PART_CATEGORIES) {
    catMap.set(cat, {
      category: cat,
      label: PART_CATEGORY_LABELS[cat],
      skuCount: 0,
      totalUnits: 0,
      totalValue: 0,
      sharePct: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
    });
  }

  let totalStockValue = 0;
  let totalUnits = 0;

  const valuedParts: Array<{
    part: InventoryPart;
    stockValue: number;
    isLow: boolean;
    isOut: boolean;
  }> = [];

  for (const part of parts) {
    const qty = Math.max(0, Number(part.qty_in_stock || 0));
    const unitPrice = Math.max(0, Number(part.unit_buy_price || 0));
    const value = Math.round(qty * unitPrice);
    const low = isLowStock(part);
    const out = isOutOfStock(part);

    totalUnits += qty;
    totalStockValue += value;

    const row = catMap.get(part.category) || catMap.get("other")!;
    row.skuCount += 1;
    row.totalUnits += qty;
    row.totalValue += value;
    if (low) row.lowStockCount += 1;
    if (out) row.outOfStockCount += 1;

    valuedParts.push({
      part,
      stockValue: value,
      isLow: low,
      isOut: out,
    });
  }

  const categories = Array.from(catMap.values())
    .filter((c) => c.skuCount > 0)
    .map((c) => ({
      ...c,
      sharePct:
        totalStockValue > 0
          ? Math.round((c.totalValue / totalStockValue) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => {
      if (b.totalValue !== a.totalValue) return b.totalValue - a.totalValue;
      return b.skuCount - a.skuCount;
    });

  const topCapitalParts: TopCapitalPartRow[] = valuedParts
    .filter((p) => p.stockValue > 0)
    .sort((a, b) => b.stockValue - a.stockValue)
    .slice(0, topPartsLimit)
    .map((p) => ({
      ...p,
      sharePct:
        totalStockValue > 0
          ? Math.round((p.stockValue / totalStockValue) * 1000) / 10
          : 0,
    }));

  return {
    totalStockValue,
    totalUnits,
    totalSkus: parts.length,
    avgUnitCost: totalUnits > 0 ? Math.round(totalStockValue / totalUnits) : 0,
    topCategory: categories[0] || null,
    categories,
    topCapitalParts,
  };
}

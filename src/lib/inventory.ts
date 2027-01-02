import { normalizeBengaliDigits } from "./textNormalize";
import { InventoryPart, PartCategory } from "./types";

export type InventorySortKey =
  | "updated_desc"
  | "stock_asc"
  | "stock_desc"
  | "value_desc"
  | "price_desc"
  | "name_asc";

export interface InventorySummary {
  totalSkus: number;
  totalUnits: number;
  totalStockValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  lowStockParts: InventoryPart[];
}

export function isOutOfStock(part: InventoryPart): boolean {
  return part.qty_in_stock <= 0;
}

export function isLowStock(part: InventoryPart): boolean {
  return part.qty_in_stock <= part.low_stock_threshold;
}

export function computeInventorySummary(
  parts: InventoryPart[]
): InventorySummary {
  let totalUnits = 0;
  let totalStockValue = 0;
  let outOfStockCount = 0;
  const lowStockParts: InventoryPart[] = [];

  for (const part of parts) {
    const qty = Math.max(0, Number(part.qty_in_stock) || 0);
    const price = Math.max(0, Number(part.unit_buy_price) || 0);
    totalUnits += qty;
    totalStockValue += qty * price;
    if (isOutOfStock(part)) {
      outOfStockCount += 1;
    }
    if (isLowStock(part)) {
      lowStockParts.push(part);
    }
  }

  lowStockParts.sort(
    (a, b) => a.qty_in_stock - b.qty_in_stock || a.part_name.localeCompare(b.part_name)
  );

  return {
    totalSkus: parts.length,
    totalUnits,
    totalStockValue,
    lowStockCount: lowStockParts.length,
    outOfStockCount,
    lowStockParts,
  };
}

export function adjustPartStock(
  parts: InventoryPart[],
  partId: string,
  delta: number,
  nowIso: string = new Date().toISOString()
): InventoryPart[] {
  if (!Number.isFinite(delta) || delta === 0) return parts;
  return parts.map((p) => {
    if (p.id !== partId) return p;
    const nextQty = Math.max(0, Math.round(p.qty_in_stock + delta));
    return {
      ...p,
      qty_in_stock: nextQty,
      updated_at: nowIso,
    };
  });
}

export function deductPartStock(
  parts: InventoryPart[],
  partId: string,
  qty: number,
  nowIso: string = new Date().toISOString()
): InventoryPart[] {
  const safeQty = Math.max(0, Math.round(Number(qty) || 0));
  if (safeQty <= 0) return parts;
  return adjustPartStock(parts, partId, -safeQty, nowIso);
}

export function filterInventoryParts(
  parts: InventoryPart[],
  query: string,
  category: PartCategory | "ALL" = "ALL",
  onlyLowStock = false
): InventoryPart[] {
  const q = normalizeBengaliDigits(query).trim().toLowerCase();
  return parts.filter((p) => {
    if (category !== "ALL" && p.category !== category) return false;
    if (onlyLowStock && !isLowStock(p)) return false;
    if (!q) return true;
    const idNorm = normalizeBengaliDigits(p.id).toLowerCase();
    const nameNorm = normalizeBengaliDigits(p.part_name).toLowerCase();
    const modelNorm = normalizeBengaliDigits(p.model_compatibility).toLowerCase();
    const notesNorm = normalizeBengaliDigits(p.notes || "").toLowerCase();
    return (
      idNorm.includes(q) ||
      nameNorm.includes(q) ||
      modelNorm.includes(q) ||
      notesNorm.includes(q)
    );
  });
}

export function sortInventoryParts(
  parts: InventoryPart[],
  sortBy: InventorySortKey = "updated_desc"
): InventoryPart[] {
  const copy = [...parts];
  copy.sort((a, b) => {
    switch (sortBy) {
      case "stock_asc":
        return (
          a.qty_in_stock - b.qty_in_stock ||
          a.part_name.localeCompare(b.part_name)
        );
      case "stock_desc":
        return (
          b.qty_in_stock - a.qty_in_stock ||
          a.part_name.localeCompare(b.part_name)
        );
      case "value_desc": {
        const valA = Math.max(0, a.qty_in_stock) * Math.max(0, a.unit_buy_price);
        const valB = Math.max(0, b.qty_in_stock) * Math.max(0, b.unit_buy_price);
        return valB - valA || a.part_name.localeCompare(b.part_name);
      }
      case "price_desc":
        return (
          b.unit_buy_price - a.unit_buy_price ||
          a.part_name.localeCompare(b.part_name)
        );
      case "name_asc":
        return a.part_name.localeCompare(b.part_name) || a.id.localeCompare(b.id);
      case "updated_desc":
      default:
        return (
          (b.updated_at || "").localeCompare(a.updated_at || "") ||
          a.id.localeCompare(b.id)
        );
    }
  });
  return copy;
}

export function filterAndSortInventoryParts(
  parts: InventoryPart[],
  query: string,
  category: PartCategory | "ALL" = "ALL",
  onlyLowStock = false,
  sortBy: InventorySortKey = "updated_desc"
): InventoryPart[] {
  const filtered = filterInventoryParts(parts, query, category, onlyLowStock);
  return sortInventoryParts(filtered, sortBy);
}

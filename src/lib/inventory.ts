import { InventoryPart, PartCategory } from "./types";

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
  const q = query.trim().toLowerCase();
  return parts.filter((p) => {
    if (category !== "ALL" && p.category !== category) return false;
    if (onlyLowStock && !isLowStock(p)) return false;
    if (!q) return true;
    return (
      p.id.toLowerCase().includes(q) ||
      p.part_name.toLowerCase().includes(q) ||
      p.model_compatibility.toLowerCase().includes(q) ||
      (p.notes || "").toLowerCase().includes(q)
    );
  });
}

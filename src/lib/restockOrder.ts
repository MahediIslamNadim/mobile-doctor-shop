import { formatWhatsAppPhoneBD } from "./b2b";
import { formatBDT } from "./format";
import { isLowStock, isOutOfStock } from "./inventory";
import { InventoryPart, PART_CATEGORY_LABELS } from "./types";

export interface RestockOrderItem {
  part: InventoryPart;
  suggestedQty: number;
  orderQty: number;
  estimatedLineCost: number;
  isOut: boolean;
}

export interface RestockOrderSummary {
  items: RestockOrderItem[];
  totalItemsCount: number;
  outOfStockCount: number;
  totalUnitsToOrder: number;
  totalEstimatedBudget: number;
}

export function computeSuggestedOrderQty(
  part: InventoryPart,
  targetMultiplier = 2
): number {
  const current = Math.max(0, Number(part.qty_in_stock) || 0);
  const threshold = Math.max(1, Number(part.low_stock_threshold) || 1);
  const targetStock = Math.max(2, Math.ceil(threshold * targetMultiplier));
  return Math.max(1, targetStock - current);
}

export function computeRestockOrder(
  parts: InventoryPart[],
  customQuantities: Record<string, number> = {},
  targetMultiplier = 2
): RestockOrderSummary {
  const lowParts = parts.filter(isLowStock);

  const items: RestockOrderItem[] = lowParts.map((part) => {
    const suggestedQty = computeSuggestedOrderQty(part, targetMultiplier);
    const override = customQuantities[part.id];
    const orderQty =
      typeof override === "number" && Number.isFinite(override)
        ? Math.max(0, Math.floor(override))
        : suggestedQty;
    const unitPrice = Math.max(0, Number(part.unit_buy_price) || 0);
    return {
      part,
      suggestedQty,
      orderQty,
      estimatedLineCost: orderQty * unitPrice,
      isOut: isOutOfStock(part),
    };
  });

  // Out-of-stock first, then lowest remaining qty, then highest estimated line cost
  items.sort((a, b) => {
    if (a.isOut !== b.isOut) return a.isOut ? -1 : 1;
    if (a.part.qty_in_stock !== b.part.qty_in_stock) {
      return a.part.qty_in_stock - b.part.qty_in_stock;
    }
    return b.estimatedLineCost - a.estimatedLineCost;
  });

  const activeItems = items.filter((item) => item.orderQty > 0);
  const totalUnitsToOrder = activeItems.reduce(
    (sum, item) => sum + item.orderQty,
    0
  );
  const totalEstimatedBudget = activeItems.reduce(
    (sum, item) => sum + item.estimatedLineCost,
    0
  );
  const outOfStockCount = items.filter((item) => item.isOut).length;

  return {
    items,
    totalItemsCount: activeItems.length,
    outOfStockCount,
    totalUnitsToOrder,
    totalEstimatedBudget,
  };
}

export function formatRestockOrderMessage(
  order: RestockOrderSummary,
  shopName: string,
  dateKey: string,
  supplierName?: string
): string {
  const activeItems = order.items.filter((item) => item.orderQty > 0);
  const headerLines = [
    `${shopName} — পার্টস রিস্টক অর্ডার লিস্ট (${dateKey})`,
    supplierName?.trim() ? `সাপ্লায়ার: ${supplierName.trim()}` : null,
    `মোট আইটেম: ${activeItems.length}টি | মোট পিস: ${order.totalUnitsToOrder}টি`,
    "",
  ].filter((line): line is string => line !== null);

  if (activeItems.length === 0) {
    return [...headerLines, "বর্তমানে অর্ডার করার মতো কোনো লো-স্টক পার্টস নেই।"].join(
      "\n"
    );
  }

  const itemLines = activeItems.map((item, idx) => {
    const catLabel = PART_CATEGORY_LABELS[item.part.category] || item.part.category;
    const priceInfo =
      item.part.unit_buy_price > 0
        ? ` — আনুমানিক ${formatBDT(item.estimatedLineCost)} (${formatBDT(item.part.unit_buy_price)}/পিস)`
        : "";
    return `${idx + 1}. ${item.part.part_name} [${item.part.model_compatibility}] (${catLabel}) — অর্ডার: ${item.orderQty} পিস${priceInfo}`;
  });

  return [
    ...headerLines,
    ...itemLines,
    "",
    `মোট আনুমানিক বাজেট: ${formatBDT(order.totalEstimatedBudget)}`,
  ].join("\n");
}

export function buildRestockWhatsAppUrl(
  order: RestockOrderSummary,
  shopName: string,
  dateKey: string,
  supplierPhone?: string,
  supplierName?: string
): string {
  const text = formatRestockOrderMessage(order, shopName, dateKey, supplierName);
  const phone = supplierPhone ? formatWhatsAppPhoneBD(supplierPhone) : "";
  if (phone) {
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

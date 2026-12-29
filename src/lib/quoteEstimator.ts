import { normalizeBdPhoneForWa } from "./dueAging";
import { formatBDT, todayDateKey } from "./format";
import { InventoryPart, ShopSettings, WarrantyDays } from "./types";

export interface QuoteLineItem {
  id: string;
  label: string;
  qty: number;
  unitPrice: number; // Customer-facing unit price
  unitBuyCost: number; // Owner-only internal cost (never shown on customer quote)
  partId?: string | null;
}

export interface QuoteDraftInput {
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  estimatedTime: string;
  warrantyDays: WarrantyDays;
  validDays: number;
  discount: number;
  notes: string;
  items: QuoteLineItem[];
  quoteDateKey?: string;
}

export interface QuoteCalculation {
  subtotal: number;
  discount: number;
  grandTotal: number;
  totalPartsCost: number;
  estimatedNetProfit: number;
  profitMarginPct: number;
  itemCount: number;
}

export function buildQuoteLineFromPart(
  part: InventoryPart,
  laborMarkup: number = 400
): QuoteLineItem {
  const buyCost = Math.max(0, Number(part.unit_buy_price || 0));
  const suggestedUnitPrice = buyCost + Math.max(0, laborMarkup);
  return {
    id: `part-${part.id}-${Date.now()}`,
    label: part.model_compatibility
      ? `${part.part_name} (${part.model_compatibility})`
      : part.part_name,
    qty: 1,
    unitPrice: suggestedUnitPrice,
    unitBuyCost: buyCost,
    partId: part.id,
  };
}

export function computeQuoteTotals(
  items: QuoteLineItem[],
  rawDiscount: number = 0
): QuoteCalculation {
  let subtotal = 0;
  let totalPartsCost = 0;
  let itemCount = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.qty || 0));
    const unitPrice = Math.max(0, Number(item.unitPrice || 0));
    const unitBuyCost = Math.max(0, Number(item.unitBuyCost || 0));
    if (qty <= 0) continue;

    subtotal += qty * unitPrice;
    totalPartsCost += qty * unitBuyCost;
    itemCount += qty;
  }

  const safeDiscount = Math.min(subtotal, Math.max(0, Number(rawDiscount || 0)));
  const grandTotal = Math.max(0, subtotal - safeDiscount);
  const estimatedNetProfit = grandTotal - totalPartsCost;
  const profitMarginPct =
    grandTotal > 0 ? Math.round((estimatedNetProfit / grandTotal) * 1000) / 10 : 0;

  return {
    subtotal,
    discount: safeDiscount,
    grandTotal,
    totalPartsCost,
    estimatedNetProfit,
    profitMarginPct,
    itemCount,
  };
}

export function buildQuotePlainText(
  draft: QuoteDraftInput,
  calc: QuoteCalculation,
  settings: Pick<ShopSettings, "shop_name" | "shop_location" | "shop_phone">
): string {
  const dateKey = draft.quoteDateKey || todayDateKey();
  const validDays = Math.max(1, Number(draft.validDays || 3));
  const customerGreeting = draft.customerName.trim()
    ? `আসসালামু আলাইকুম ${draft.customerName.trim()},`
    : "আসসালামু আলাইকুম,";

  const lines = draft.items
    .filter((i) => i.label.trim() && i.qty > 0)
    .map((item, idx) => {
      const lineTotal = Math.max(0, item.qty) * Math.max(0, item.unitPrice);
      const qtyPart = item.qty > 1 ? ` × ${item.qty}` : "";
      return `${idx + 1}. ${item.label.trim()}${qtyPart} — ${formatBDT(lineTotal)}`;
    })
    .join("\n");

  const discountLine =
    calc.discount > 0 ? `\n• ডিসকাউন্ট: -${formatBDT(calc.discount)}` : "";
  const warrantyLine =
    draft.warrantyDays > 0
      ? `${draft.warrantyDays} দিন (ড্যামেজ/পানি লাগলে প্রযোজ্য নয়)`
      : "ওয়ারেন্টি নেই";
  const noteLine = draft.notes.trim() ? `\n• নোট: ${draft.notes.trim()}` : "";

  return `${customerGreeting}
${settings.shop_name} (${settings.shop_location}) থেকে রিপেয়ার প্রাইস কোটেশন (${dateKey}):
${draft.deviceModel.trim() ? `• ডিভাইস মডেল: ${draft.deviceModel.trim()}\n` : ""}
কাজের বিবরণ:
${lines || "• এখনো কোনো আইটেম যুক্ত করা হয়নি"}
${discountLine}
• সর্বমোট সম্ভাব্য বিল: ${formatBDT(calc.grandTotal)}
• সম্ভাব্য সময়: ${draft.estimatedTime.trim() || "আলোচনা সাপেক্ষে"}
• ওয়ারেন্টি: ${warrantyLine}${noteLine}

বি.দ্র.: এই প্রাইস কোটেশনটি আগামী ${validDays} দিন পর্যন্ত প্রযোজ্য (পার্টসের বাজারদর ও ফোনের ভেতরের কন্ডিশন অনুযায়ী সামান্য পরিবর্তন হতে পারে)।
যোগাযোগ: ${settings.shop_phone} — ${settings.shop_name}`;
}

export function buildQuoteWhatsAppUrl(
  draft: QuoteDraftInput,
  calc: QuoteCalculation,
  settings: Pick<ShopSettings, "shop_name" | "shop_location" | "shop_phone">
): string | null {
  const waPhone = normalizeBdPhoneForWa(draft.customerPhone);
  if (!waPhone) return null;
  const text = buildQuotePlainText(draft, calc, settings);
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

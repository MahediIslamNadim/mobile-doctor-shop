import { describe, expect, it } from "vitest";
import {
  buildQuoteLineFromPart,
  buildQuotePlainText,
  buildQuoteWhatsAppUrl,
  computeQuoteTotals,
  QuoteDraftInput,
} from "../quoteEstimator";
import { InventoryPart } from "../types";

describe("quoteEstimator helpers", () => {
  it("computes multi-item totals, clamps discount, and calculates internal profit margin", () => {
    const calc = computeQuoteTotals(
      [
        {
          id: "1",
          label: "Redmi Note 12 Display (OLED)",
          qty: 1,
          unitPrice: 2800,
          unitBuyCost: 1900,
        },
        {
          id: "2",
          label: "Tempered Glass",
          qty: 2,
          unitPrice: 150,
          unitBuyCost: 50,
        },
      ],
      100
    );

    expect(calc.subtotal).toBe(3100);
    expect(calc.discount).toBe(100);
    expect(calc.grandTotal).toBe(3000);
    expect(calc.totalPartsCost).toBe(2000);
    expect(calc.estimatedNetProfit).toBe(1000);
    expect(calc.profitMarginPct).toBe(33.3);
    expect(calc.itemCount).toBe(3);

    // Discount cannot make grandTotal negative
    const clamped = computeQuoteTotals(
      [{ id: "x", label: "FRP Unlock", qty: 1, unitPrice: 500, unitBuyCost: 0 }],
      999
    );
    expect(clamped.discount).toBe(500);
    expect(clamped.grandTotal).toBe(0);
  });

  it("maps an InventoryPart into a quote line with internal buy cost and suggested markup", () => {
    const part: InventoryPart = {
      id: "PT-101",
      part_name: "Charging IC PMI632",
      category: "ic",
      model_compatibility: "Redmi Note 8/9",
      qty_in_stock: 5,
      unit_buy_price: 350,
      low_stock_threshold: 2,
      updated_at: "2026-12-29T00:00:00.000Z",
    };

    const line = buildQuoteLineFromPart(part, 650);
    expect(line.partId).toBe("PT-101");
    expect(line.label).toBe("Charging IC PMI632 (Redmi Note 8/9)");
    expect(line.unitBuyCost).toBe(350);
    expect(line.unitPrice).toBe(1000);
  });

  it("formats customer quote text and WhatsApp URL without leaking internal buy cost or profit", () => {
    const draft: QuoteDraftInput = {
      customerName: "তারেক",
      customerPhone: "01712345678",
      deviceModel: "Samsung A52",
      estimatedTime: "২ ঘণ্টা",
      warrantyDays: 30,
      validDays: 3,
      discount: 100,
      notes: "অরিজিনাল ফ্রেমসহ ডিসপ্লে",
      quoteDateKey: "2026-12-29",
      items: [
        {
          id: "1",
          label: "Display Change (OLED)",
          qty: 1,
          unitPrice: 3600,
          unitBuyCost: 2345, // internal secret cost
        },
      ],
    };

    const calc = computeQuoteTotals(draft.items, draft.discount);
    const settings = {
      shop_name: "Mobile Doctor",
      shop_location: "কদমচাল বাজার",
      shop_phone: "01700000000",
    };

    const text = buildQuotePlainText(draft, calc, settings);
    expect(text).toContain("Samsung A52");
    expect(text).toContain("3,500");
    expect(text).toContain("30 দিন");
    // Internal buy cost & profit must never leak to customer text
    expect(text).not.toContain("2345");
    expect(text).not.toContain("2,345");
    expect(text).not.toContain("1,155");

    const waUrl = buildQuoteWhatsAppUrl(draft, calc, settings);
    expect(waUrl).toContain("https://wa.me/8801712345678?text=");
    expect(decodeURIComponent(waUrl || "")).not.toContain("2345");
  });
});

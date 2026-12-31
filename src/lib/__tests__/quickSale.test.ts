import { describe, expect, it } from "vitest";
import {
  buildQuickSaleCashbookDescription,
  buildQuickSaleReceiptText,
  buildQuickSalesCsv,
  computeQuickSaleCartTotals,
  createQuickSaleRecord,
  QuickSaleCartItem,
  suggestRetailPrice,
  summarizeQuickSales,
} from "../quickSale";

const sampleCart: QuickSaleCartItem[] = [
  {
    partId: "PT-106",
    partName: "Super D Tempered Glass",
    category: "accessories",
    unitBuyPrice: 35,
    unitSellPrice: 100,
    qty: 2,
    maxStock: 18,
  },
  {
    partId: "PT-104",
    partName: "Type-C Charging Sub-Board",
    category: "charging",
    unitBuyPrice: 170,
    unitSellPrice: 250,
    qty: 1,
    maxStock: 6,
  },
];

describe("Quick Accessories & Counter POS engine", () => {
  it("suggests rounded Bangladesh retail prices by category", () => {
    expect(suggestRetailPrice(35, "accessories")).toBe(60);
    expect(suggestRetailPrice(500, "battery")).toBe(700);
    expect(suggestRetailPrice(1000, "display")).toBe(1300);
    expect(suggestRetailPrice(0, "accessories")).toBe(0);
  });

  it("computes cart totals, clamps discount, and calculates net profit and margin", () => {
    const totals = computeQuickSaleCartTotals(sampleCart, 50);
    expect(totals.subtotal).toBe(450);
    expect(totals.discount).toBe(50);
    expect(totals.netTotal).toBe(400);
    expect(totals.totalCost).toBe(240);
    expect(totals.netProfit).toBe(160);
    expect(totals.marginPct).toBe(40);
    expect(totals.totalUnits).toBe(3);

    const overDiscount = computeQuickSaleCartTotals(sampleCart, 9999);
    expect(overDiscount.discount).toBe(450);
    expect(overDiscount.netTotal).toBe(0);
  });

  it("creates sale records, summarizes today vs all-time, and builds cashbook/receipt/CSV outputs", () => {
    const rec1 = createQuickSaleRecord({
      id: "QS-261231-101",
      date: "2026-12-31",
      customerName: "রাকিব",
      customerPhone: "01711223344",
      paymentMethod: "bkash",
      items: sampleCart,
      discount: 50,
      notes: "কাউন্টার ক্যাশ মেমো",
    });

    const rec2 = createQuickSaleRecord({
      id: "QS-261230-100",
      date: "2026-12-30",
      paymentMethod: "cash",
      items: [sampleCart[0]],
      discount: 0,
    });

    const summary = summarizeQuickSales([rec1, rec2], "2026-12-31");
    expect(summary.totalSalesCount).toBe(2);
    expect(summary.todaySalesCount).toBe(1);
    expect(summary.todayRevenue).toBe(400);
    expect(summary.todayProfit).toBe(160);
    expect(summary.totalRevenue).toBe(600);
    expect(summary.totalProfit).toBe(290);
    expect(summary.totalUnitsSold).toBe(5);

    const desc = buildQuickSaleCashbookDescription(rec1);
    expect(desc).toContain("QS-261231-101");
    expect(desc).toContain("Super D Tempered Glass ×2");
    expect(desc).toContain("রাকিব");

    const receipt = buildQuickSaleReceiptText(
      rec1,
      "Mobile Doctor",
      "Kodomchal Bazar, Austagram, Kishoreganj",
      "01700-000000",
      "https://maps.app.goo.gl/P89XnwHCfN6ReppS7"
    );
    expect(receipt).toContain("QS-261231-101");
    expect(receipt).toContain("Kodomchal Bazar, Austagram, Kishoreganj");
    expect(receipt).toContain("https://maps.app.goo.gl/P89XnwHCfN6ReppS7");

    const csv = buildQuickSalesCsv([rec1]);
    expect(csv.startsWith("\uFEFFMemo ID,Date,Customer")).toBe(true);
    expect(csv).toContain("QS-261231-101");
    expect(csv).toContain("'01711223344");
  });
});

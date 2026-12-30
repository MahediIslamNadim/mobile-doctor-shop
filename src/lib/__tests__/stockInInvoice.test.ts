import { describe, expect, it } from "vitest";
import {
  buildPurchaseInvoicesCsv,
  buildStockInLineItem,
  computePurchaseHistorySummary,
  computePurchaseInvoiceTotals,
  computeWeightedAverageCost,
  generateNextInvoiceNo,
  PurchaseInvoiceRecord,
  resolveUpdatedUnitPrice,
} from "../stockInInvoice";
import { InventoryPart } from "../types";

const samplePart: InventoryPart = {
  id: "PT-101",
  part_name: "Redmi Note 11 OG Display",
  category: "display",
  model_compatibility: "Redmi Note 11 / 11S",
  qty_in_stock: 2,
  unit_buy_price: 1800,
  low_stock_threshold: 3,
  updated_at: "2026-12-30T10:00:00.000Z",
};

describe("stockInInvoice engine", () => {
  it("computes weighted average unit cost accurately", () => {
    // (2 * 1800 + 3 * 1600) / 5 = (3600 + 4800) / 5 = 1680
    expect(computeWeightedAverageCost(2, 1800, 3, 1600)).toBe(1680);
    // When previous stock is 0, takes new price directly
    expect(computeWeightedAverageCost(0, 1800, 4, 1550)).toBe(1550);
  });

  it("resolves unit price according to CostUpdateMode", () => {
    expect(resolveUpdatedUnitPrice("weighted_avg", 2, 1800, 3, 1600)).toBe(1680);
    expect(resolveUpdatedUnitPrice("latest_price", 2, 1800, 3, 1600)).toBe(1600);
    expect(resolveUpdatedUnitPrice("keep_existing", 2, 1800, 3, 1600)).toBe(1800);
  });

  it("builds normalized stock-in line items and invoice totals", () => {
    const line = buildStockInLineItem(samplePart, 3, 1600, "weighted_avg");
    expect(line.receivedQty).toBe(3);
    expect(line.lineTotal).toBe(4800);
    expect(line.newUnitPrice).toBe(1680);

    const totals = computePurchaseInvoiceTotals([line], 150);
    expect(totals.partsSubtotal).toBe(4800);
    expect(totals.courierFee).toBe(150);
    expect(totals.grandTotal).toBe(4950);
    expect(totals.totalUnits).toBe(3);
  });

  it("generates sequential invoice numbers per date", () => {
    const existing: PurchaseInvoiceRecord[] = [
      {
        id: "inv-1",
        invoiceNo: "INV-20261231-01",
        date: "2026-12-31",
        supplierName: "মতালেব প্লাজা ডিসপ্লে হাউস",
        courierFee: 120,
        costMode: "weighted_avg",
        partsSubtotal: 4800,
        grandTotal: 4920,
        totalUnits: 3,
        loggedCashbookExpense: true,
        items: [],
        createdAt: "2026-12-31T08:00:00.000Z",
      },
    ];
    expect(generateNextInvoiceNo(existing, "2026-12-31")).toBe("INV-20261231-02");
    expect(generateNextInvoiceNo(existing, "2027-01-01")).toBe("INV-20270101-01");
  });

  it("summarizes purchase history and exports UTF-8 BOM CSV", () => {
    const line = buildStockInLineItem(samplePart, 2, 1700, "latest_price");
    const invoices: PurchaseInvoiceRecord[] = [
      {
        id: "inv-a",
        invoiceNo: "INV-20261231-01",
        date: "2026-12-31",
        supplierName: "মতালেব প্লাজা",
        courierFee: 100,
        costMode: "latest_price",
        partsSubtotal: 3400,
        grandTotal: 3500,
        totalUnits: 2,
        loggedCashbookExpense: true,
        notes: "সুন্দরবন কুরিয়ার",
        items: [line],
        createdAt: "2026-12-31T09:00:00.000Z",
      },
      {
        id: "inv-b",
        invoiceNo: "INV-20261230-01",
        date: "2026-12-30",
        supplierName: "পাতুয়াটুলী IC",
        courierFee: 150,
        costMode: "weighted_avg",
        partsSubtotal: 2000,
        grandTotal: 2150,
        totalUnits: 10,
        loggedCashbookExpense: false,
        items: [],
        createdAt: "2026-12-30T11:00:00.000Z",
      },
    ];

    const summary = computePurchaseHistorySummary(invoices);
    expect(summary.invoiceCount).toBe(2);
    expect(summary.totalSpend).toBe(5650);
    expect(summary.totalCourierFee).toBe(250);
    expect(summary.totalUnitsReceived).toBe(12);
    expect(summary.topSuppliers[0].supplierName).toBe("মতালেব প্লাজা");

    const csv = buildPurchaseInvoicesCsv(invoices);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("INV-20261231-01");
    expect(csv).toContain("Redmi Note 11 OG Display");
    expect(csv).toContain("3500");
  });
});

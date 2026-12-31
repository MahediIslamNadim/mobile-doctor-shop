import { describe, expect, it } from "vitest";
import {
  buildPriceWatchCsv,
  computePriceWatchSummary,
  createPriceQuote,
  deletePriceQuote,
  filterPriceQuotes,
  getPriceDelta,
  PriceQuoteEntry,
  updateQuotePrice,
} from "../partsPriceWatch";

describe("partsPriceWatch wholesale supplier rate engine", () => {
  it("creates quotes and shifts old unitPrice into previousPrice on update", () => {
    let list: PriceQuoteEntry[] = [];
    list = createPriceQuote(list, {
      partName: "OLED Display",
      category: "Display",
      modelCompatibility: "Redmi Note 11",
      supplierName: "Motalib Telecom",
      unitPrice: 2200,
      qualityGrade: "Original",
      updatedDate: "2026-12-28",
    });

    expect(list).toHaveLength(1);
    const id = list[0].id;
    expect(list[0].previousPrice).toBeUndefined();

    list = updateQuotePrice(list, id, 1980, "2026-12-31");
    expect(list[0].unitPrice).toBe(1980);
    expect(list[0].previousPrice).toBe(2200);
    expect(list[0].updatedDate).toBe("2026-12-31");

    const delta = getPriceDelta(list[0]);
    expect(delta).toEqual({ diff: -220, pct: -10 });
  });

  it("identifies cheapest supplier per part+model and computes total unit savings", () => {
    let list: PriceQuoteEntry[] = [];
    list = createPriceQuote(list, {
      partName: "OLED Display",
      category: "Display",
      modelCompatibility: "Redmi Note 11",
      supplierName: "Supplier A",
      unitPrice: 2300,
      qualityGrade: "Original",
      updatedDate: "2026-12-30",
    });
    list = createPriceQuote(list, {
      partName: "  oled display ",
      category: "Display",
      modelCompatibility: "redmi note 11",
      supplierName: "Supplier B",
      unitPrice: 1950,
      qualityGrade: "Original",
      updatedDate: "2026-12-31",
    });
    list = createPriceQuote(list, {
      partName: "PM632 Charging IC",
      category: "IC / Board",
      modelCompatibility: "Universal Qualcomm",
      supplierName: "IC House",
      unitPrice: 240,
      qualityGrade: "Original",
      updatedDate: "2026-12-31",
    });

    // Trigger one price hike
    list = updateQuotePrice(list, list[0].id, 280, "2026-12-31");

    const summary = computePriceWatchSummary(list);
    expect(summary.totalQuotes).toBe(3);
    expect(summary.uniquePartsCount).toBe(2);
    expect(summary.totalPotentialUnitSavings).toBe(350);
    expect(summary.priceHikeCount).toBe(1);
    expect(summary.bestQuoteIds.has(list[1].id)).toBe(true);
    expect(summary.bestQuoteIds.has(list[2].id)).toBe(false);
  });

  it("filters quotes by query and category and deletes entries cleanly", () => {
    let list: PriceQuoteEntry[] = [];
    list = createPriceQuote(list, {
      partName: "Battery 5000mAh",
      category: "Battery",
      modelCompatibility: "Samsung A14",
      supplierName: "Dhaka Cell",
      unitPrice: 650,
      qualityGrade: "Service Pack",
      updatedDate: "2026-12-31",
    });
    list = createPriceQuote(list, {
      partName: "Charging Sub-board",
      category: "Charging / Flex",
      modelCompatibility: "Vivo Y20",
      supplierName: "Kishoreganj Parts",
      unitPrice: 180,
      qualityGrade: "OEM / High Copy",
      updatedDate: "2026-12-31",
    });

    expect(filterPriceQuotes(list, { category: "Battery" })).toHaveLength(1);
    expect(filterPriceQuotes(list, { query: "vivo" })).toHaveLength(1);

    list = deletePriceQuote(list, list[0].id);
    expect(list).toHaveLength(1);
  });

  it("exports UTF-8 BOM CSV with supplier rate columns", () => {
    const list = createPriceQuote([], {
      partName: "Display, Original",
      category: "Display",
      modelCompatibility: "Poco X3",
      supplierName: "Motalib Hub",
      unitPrice: 1850,
      qualityGrade: "Original",
      updatedDate: "2026-12-31",
      notes: "Warranty 7d",
    });

    const csv = buildPriceWatchCsv(list);
    expect(csv.startsWith("\uFEFFPart Name,Category,Model Compatibility,")).toBe(
      true
    );
    expect(csv).toContain('"Display, Original",Display,Poco X3,Original,Motalib Hub,1850,,2026-12-31,Warranty 7d');
  });
});

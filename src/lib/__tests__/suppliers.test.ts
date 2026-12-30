import { describe, expect, it } from "vitest";
import {
  buildSupplierOrderWhatsAppUrl,
  buildSuppliersCsv,
  computeSuggestedOrderQty,
  matchLowStockToSuppliers,
  normalizeBdPhoneForWhatsApp,
  WholesaleSupplier,
} from "../suppliers";
import { InventoryPart } from "../types";

const sampleSuppliers: WholesaleSupplier[] = [
  {
    id: "s1",
    name: "Motalib Display Hub",
    marketLocation: "Dhaka",
    phone: "01712-345678",
    specialties: ["display", "battery"],
    paymentTerms: "Courier COD",
    courierSupport: true,
    notes: "Fast courier",
  },
  {
    id: "s2",
    name: "Patuatuli IC Mart",
    marketLocation: "Gulistan",
    phone: "+8801812345678",
    specialties: ["ic"],
    paymentTerms: "Cash",
    courierSupport: false,
  },
];

const sampleParts: InventoryPart[] = [
  {
    id: "PT-1",
    part_name: "Samsung A14 LCD",
    category: "display",
    model_compatibility: "A14 4G/5G",
    qty_in_stock: 1,
    unit_buy_price: 1200,
    low_stock_threshold: 2,
    updated_at: "2026-12-30T10:00:00Z",
  },
  {
    id: "PT-2",
    part_name: "PMI632 Charging IC",
    category: "ic",
    model_compatibility: "Redmi / Poco",
    qty_in_stock: 0,
    unit_buy_price: 250,
    low_stock_threshold: 3,
    updated_at: "2026-12-30T10:00:00Z",
  },
  {
    id: "PT-3",
    part_name: "iPhone 11 Battery",
    category: "battery",
    model_compatibility: "iPhone 11",
    qty_in_stock: 8,
    unit_buy_price: 900,
    low_stock_threshold: 2,
    updated_at: "2026-12-30T10:00:00Z",
  },
];

describe("wholesale suppliers directory engine", () => {
  it("normalizes Bangladeshi phone numbers for WhatsApp links", () => {
    expect(normalizeBdPhoneForWhatsApp("01712-345678")).toBe("8801712345678");
    expect(normalizeBdPhoneForWhatsApp("+880 1812 345678")).toBe("8801812345678");
    expect(normalizeBdPhoneForWhatsApp("")).toBeNull();
  });

  it("matches low-stock parts to suppliers by specialty and estimates restock cost", () => {
    const matches = matchLowStockToSuppliers(sampleSuppliers, sampleParts);

    // s1 covers display & battery; PT-1 is low stock (qty 1 <= 2), PT-3 is healthy (qty 8 > 2)
    expect(matches[0].matchedCount).toBe(1);
    expect(matches[0].matchedLowStockParts[0].part.id).toBe("PT-1");
    expect(computeSuggestedOrderQty(sampleParts[0])).toBe(3); // target max(4, 4) - 1 = 3
    expect(matches[0].estimatedOrderTotal).toBe(3600);

    // s2 covers ic; PT-2 is out of stock (qty 0 <= 3), target max(6, 5) - 0 = 6
    expect(matches[1].matchedCount).toBe(1);
    expect(matches[1].matchedLowStockParts[0].suggestedOrderQty).toBe(6);
    expect(matches[1].estimatedOrderTotal).toBe(1500);
  });

  it("builds WhatsApp restock dispatch URL and UTF-8 BOM CSV", () => {
    const matches = matchLowStockToSuppliers(sampleSuppliers, sampleParts);
    const url = buildSupplierOrderWhatsAppUrl(
      matches[0],
      "Mobile Doctor",
      "Kadamchal Bazar"
    );
    expect(url).toContain("https://wa.me/8801712345678?text=");
    expect(decodeURIComponent(url || "")).toContain("Samsung A14 LCD");
    expect(decodeURIComponent(url || "")).toContain("3 পিস");

    const csv = buildSuppliersCsv(matches);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Motalib Display Hub");
    expect(csv).toContain("3600");
  });
});

import { describe, expect, it } from "vitest";
import {
  buildRestockWhatsAppUrl,
  computeRestockOrder,
  computeSuggestedOrderQty,
  formatRestockOrderMessage,
} from "../restockOrder";
import { InventoryPart } from "../types";

function makePart(overrides: Partial<InventoryPart>): InventoryPart {
  return {
    id: "PT-101",
    part_name: "Redmi Note 12 OLED Display",
    category: "display",
    model_compatibility: "Redmi Note 12 / 12 5G",
    qty_in_stock: 1,
    unit_buy_price: 1400,
    low_stock_threshold: 2,
    updated_at: "2026-12-29T08:00:00.000Z",
    ...overrides,
  };
}

describe("restockOrder engine", () => {
  it("computes suggested order quantity based on threshold multiplier", () => {
    const outPart = makePart({ qty_in_stock: 0, low_stock_threshold: 3 });
    expect(computeSuggestedOrderQty(outPart, 2)).toBe(6);

    const lowPart = makePart({ qty_in_stock: 1, low_stock_threshold: 2 });
    expect(computeSuggestedOrderQty(lowPart, 2)).toBe(3);
  });

  it("prioritizes out-of-stock parts and applies custom quantity overrides", () => {
    const parts: InventoryPart[] = [
      makePart({
        id: "PT-101",
        part_name: "Battery A12",
        category: "battery",
        qty_in_stock: 1,
        low_stock_threshold: 2,
        unit_buy_price: 500,
      }),
      makePart({
        id: "PT-102",
        part_name: "PMI632 Charging IC",
        category: "ic",
        qty_in_stock: 0,
        low_stock_threshold: 3,
        unit_buy_price: 250,
      }),
      makePart({
        id: "PT-103",
        part_name: "Type-C Cable",
        category: "accessories",
        qty_in_stock: 15,
        low_stock_threshold: 5,
        unit_buy_price: 80,
      }),
    ];

    const order = computeRestockOrder(parts, { "PT-102": 10 });
    expect(order.items).toHaveLength(2);
    expect(order.outOfStockCount).toBe(1);
    expect(order.items[0].part.id).toBe("PT-102");
    expect(order.items[0].orderQty).toBe(10);
    expect(order.items[0].estimatedLineCost).toBe(2500);
    expect(order.items[1].part.id).toBe("PT-101");
    expect(order.items[1].orderQty).toBe(3);
    expect(order.totalUnitsToOrder).toBe(13);
    expect(order.totalEstimatedBudget).toBe(4000);
  });

  it("formats wholesale restock order message and WhatsApp URL cleanly", () => {
    const parts: InventoryPart[] = [
      makePart({
        id: "PT-201",
        part_name: "Samsung A12 LCD",
        model_compatibility: "A12 / M12",
        qty_in_stock: 0,
        low_stock_threshold: 2,
        unit_buy_price: 1100,
      }),
    ];

    const order = computeRestockOrder(parts);
    const msg = formatRestockOrderMessage(
      order,
      "Mobile Doctor",
      "2026-12-29",
      "মোতালেব প্লাজা পার্টস"
    );
    expect(msg).toContain("Mobile Doctor — পার্টস রিস্টক অর্ডার লিস্ট (2026-12-29)");
    expect(msg).toContain("সাপ্লায়ার: মোতালেব প্লাজা পার্টস");
    expect(msg).toContain("Samsung A12 LCD");
    expect(msg).toContain("অর্ডার: 4 পিস");

    const urlWithPhone = buildRestockWhatsAppUrl(
      order,
      "Mobile Doctor",
      "2026-12-29",
      "01711223344"
    );
    expect(urlWithPhone).toContain("https://wa.me/8801711223344?text=");

    const urlWithoutPhone = buildRestockWhatsAppUrl(
      order,
      "Mobile Doctor",
      "2026-12-29"
    );
    expect(urlWithoutPhone).toContain("https://wa.me/?text=");
  });
});

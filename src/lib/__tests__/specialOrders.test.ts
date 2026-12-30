import { describe, expect, it } from "vitest";
import {
  SpecialPartOrder,
  buildCustomerArrivalWhatsAppUrl,
  buildSpecialOrdersCsv,
  buildSupplierPreOrderListText,
  computeSpecialOrderSummary,
  createSpecialOrder,
  filterSpecialOrders,
  isSpecialOrderOverdue,
  normalizeBdWhatsAppPhone,
} from "../specialOrders";

const sampleOrders: SpecialPartOrder[] = [
  {
    id: "SO-20261228-001",
    created_date: "2026-12-28",
    customer_name: "রহিম উদ্দিন",
    customer_phone: "01711223344",
    device_model: "Samsung A52",
    part_description: "Original OLED Display",
    supplier_name: "রহমান টেলিকম, জিন্দাবাজার",
    expected_date: "2026-12-29",
    quoted_price: 5200,
    estimated_cost: 3600,
    advance_paid: 1500,
    status: "ordered",
    notes: "ব্ল্যাক ফ্রেমসহ",
    updated_at: "2026-12-28T10:00:00.000Z",
  },
  {
    id: "SO-20261229-001",
    created_date: "2026-12-29",
    customer_name: "করিম মিয়া",
    customer_phone: "+8801812345678",
    device_model: "Redmi Note 11",
    part_description: "PMI632 Charging IC",
    supplier_name: "ঢাকা পার্টস হাউস",
    expected_date: "2027-01-02",
    quoted_price: 1800,
    estimated_cost: 450,
    advance_paid: 500,
    status: "requested",
    notes: "",
    updated_at: "2026-12-29T12:00:00.000Z",
  },
  {
    id: "SO-20261227-001",
    created_date: "2026-12-27",
    customer_name: "সালমা বেগম",
    customer_phone: "01911000111",
    device_model: "iPhone 11",
    part_description: "GX OLED Display",
    supplier_name: "জিন্দাবাজার",
    expected_date: "2026-12-28",
    quoted_price: 4500,
    estimated_cost: 2900,
    advance_paid: 1000,
    status: "arrived",
    notes: "চেক করা হয়েছে",
    updated_at: "2026-12-29T15:00:00.000Z",
  },
  {
    id: "SO-20261220-001",
    created_date: "2026-12-20",
    customer_name: "জামাল",
    customer_phone: "01611000222",
    device_model: "Vivo Y20",
    part_description: "Charging Sub-Board",
    supplier_name: "",
    expected_date: "2026-12-22",
    quoted_price: 900,
    estimated_cost: 300,
    advance_paid: 300,
    status: "installed",
    notes: "ডেলিভারি শেষ",
    updated_at: "2026-12-22T15:00:00.000Z",
  },
];

describe("specialOrders engine", () => {
  it("generates sequential order IDs and clamps negative prices", () => {
    const created = createSpecialOrder(
      {
        customer_name: "নতুন কাস্টমার",
        customer_phone: "01700000000",
        device_model: "Poco X3 Pro",
        part_description: "CPU Reball Stencil & PMIC",
        quoted_price: 3500,
        estimated_cost: -100,
        advance_paid: 1000,
      },
      sampleOrders,
      "2026-12-28"
    );

    expect(created.id).toBe("SO-20261228-002");
    expect(created.estimated_cost).toBe(0);
    expect(created.status).toBe("requested");
  });

  it("detects overdue status only on requested/ordered active orders", () => {
    expect(isSpecialOrderOverdue(sampleOrders[0], "2026-12-31")).toBe(true);
    expect(isSpecialOrderOverdue(sampleOrders[1], "2026-12-31")).toBe(false);
    // arrived order is not overdue even if expected_date is past
    expect(isSpecialOrderOverdue(sampleOrders[2], "2026-12-31")).toBe(false);
    expect(isSpecialOrderOverdue(sampleOrders[3], "2026-12-31")).toBe(false);
  });

  it("computes accurate active summary metrics and held deposits", () => {
    const summary = computeSpecialOrderSummary(sampleOrders, "2026-12-31");
    expect(summary.totalCount).toBe(4);
    expect(summary.activeCount).toBe(3);
    expect(summary.requestedCount).toBe(1);
    expect(summary.orderedCount).toBe(1);
    expect(summary.arrivedCount).toBe(1);
    expect(summary.installedCount).toBe(1);
    expect(summary.overdueCount).toBe(1);
    expect(summary.totalAdvanceHeld).toBe(1500 + 500 + 1000);
    expect(summary.totalExpectedRevenue).toBe(5200 + 1800 + 4500);
    expect(summary.totalEstimatedCost).toBe(3600 + 450 + 2900);
    expect(summary.totalExpectedProfit).toBe(11500 - 6950);
    expect(summary.totalRemainingCollectible).toBe(3700 + 1300 + 3500);
  });

  it("filters active orders and sorts arrived orders first", () => {
    const active = filterSpecialOrders(sampleOrders, "", "ACTIVE");
    expect(active.map((o) => o.id)).toEqual([
      "SO-20261227-001", // arrived
      "SO-20261229-001", // requested
      "SO-20261228-001", // ordered
    ]);

    const matched = filterSpecialOrders(sampleOrders, "PMI632", "ALL");
    expect(matched).toHaveLength(1);
    expect(matched[0].customer_name).toBe("করিম মিয়া");
  });

  it("normalizes BD phone numbers and builds WhatsApp arrival URL", () => {
    expect(normalizeBdWhatsAppPhone("01711-223344")).toBe("8801711223344");
    expect(normalizeBdWhatsAppPhone("+8801812345678")).toBe("8801812345678");

    const url = buildCustomerArrivalWhatsAppUrl(
      sampleOrders[2],
      "মোবাইল ডক্টর",
      "01700000000"
    );
    expect(url).toContain("https://wa.me/8801911000111?text=");
    expect(decodeURIComponent(url || "")).toContain("GX OLED Display");
    expect(decodeURIComponent(url || "")).toContain("বাকি: ৳3500");
  });

  it("builds supplier pre-order list and UTF-8 BOM CSV export", () => {
    const listText = buildSupplierPreOrderListText(sampleOrders, "মোবাইল ডক্টর");
    expect(listText).toContain("Redmi Note 11");
    expect(listText).toContain("PMI632 Charging IC");
    expect(listText).not.toContain("Samsung A52");

    const csv = buildSpecialOrdersCsv(sampleOrders);
    expect(csv.startsWith("\uFEFFOrder ID,Date,")).toBe(true);
    expect(csv).toContain('"রহমান টেলিকম, জিন্দাবাজার"');
  });
});

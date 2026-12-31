import { describe, expect, it } from "vitest";
import {
  PartsRmaEntry,
  buildPartsRmaCsv,
  buildSupplierRmaWhatsAppUrl,
  computePartsRmaSummary,
  createPartsRmaEntry,
  filterPartsRma,
  getWarrantyDaysLeft,
} from "../partsRma";

const sampleRma: PartsRmaEntry[] = [
  {
    id: "RMA-001",
    created_date: "2026-12-25",
    part_name: "Redmi Note 11 OLED Display",
    device_model: "Redmi Note 11",
    defect_reason: "touch_dead",
    supplier_name: "Motalib Parts House",
    supplier_phone: "01711223344",
    invoice_ref: "INV-881",
    qty: 1,
    unit_cost: 2200,
    purchase_date: "2026-12-24",
    warranty_days: 7,
    status: "pending_send",
    notes: "Bottom half touch unresponsive",
    updated_at: "2026-12-25T10:00:00.000Z",
  },
  {
    id: "RMA-002",
    created_date: "2026-12-26",
    part_name: "Samsung A12 Battery",
    device_model: "Galaxy A12",
    defect_reason: "battery_drain_swollen",
    supplier_name: "Kishoreganj Wholesale",
    supplier_phone: "01811223344",
    invoice_ref: "INV-902",
    qty: 2,
    unit_cost: 450,
    purchase_date: "2026-12-20",
    warranty_days: 15,
    status: "sent_to_supplier",
    notes: "Sent via courier",
    updated_at: "2026-12-27T10:00:00.000Z",
  },
  {
    id: "RMA-003",
    created_date: "2026-12-15",
    part_name: "iPhone 11 LCD",
    device_model: "iPhone 11",
    defect_reason: "display_line_spot",
    supplier_name: "Motalib Parts House",
    supplier_phone: "01711223344",
    invoice_ref: "INV-720",
    qty: 1,
    unit_cost: 1850,
    purchase_date: "2026-12-12",
    warranty_days: 7,
    status: "replaced",
    notes: "Replaced with tested unit",
    updated_at: "2026-12-18T10:00:00.000Z",
  },
  {
    id: "RMA-004",
    created_date: "2026-12-10",
    part_name: "Realme C35 Sub-board",
    device_model: "Realme C35",
    defect_reason: "charging_fault",
    supplier_name: "Local Dealer",
    supplier_phone: "",
    invoice_ref: "",
    qty: 2,
    unit_cost: 200,
    purchase_date: "2026-12-08",
    warranty_days: 7,
    status: "rejected",
    notes: "Flex torn during install",
    updated_at: "2026-12-14T10:00:00.000Z",
  },
];

describe("partsRma engine", () => {
  it("generates sequential RMA-XXX IDs and enforces positive qty", () => {
    const created = createPartsRmaEntry(
      {
        part_name: "Poco M3 Charging IC",
        device_model: "Poco M3",
        defect_reason: "doa_no_power",
        supplier_name: "Dhaka IC Hub",
        qty: 0,
        unit_cost: 350,
      },
      sampleRma,
      "2026-12-31"
    );
    expect(created.id).toBe("RMA-005");
    expect(created.qty).toBe(1);
    expect(created.status).toBe("pending_send");
  });

  it("calculates warranty days remaining accurately", () => {
    // Purchase 2026-12-24, 7-day warranty, today 2026-12-31 => 0 days left
    expect(getWarrantyDaysLeft(sampleRma[0], "2026-12-31")).toBe(0);
    // Purchase 2026-12-20, 15-day warranty, today 2026-12-31 => 4 days left
    expect(getWarrantyDaysLeft(sampleRma[1], "2026-12-31")).toBe(4);
  });

  it("computes open value, expiring soon, recovered value, and rejected loss", () => {
    const summary = computePartsRmaSummary(sampleRma, "2026-12-31");
    expect(summary.totalClaims).toBe(4);
    expect(summary.openCount).toBe(2);
    expect(summary.openClaimValue).toBe(2200 + 2 * 450);
    expect(summary.expiringSoonCount).toBe(1);
    expect(summary.recoveredValue).toBe(1850);
    expect(summary.rejectedLoss).toBe(400);
  });

  it("filters by OPEN status and supplier query, sorting pending_send first", () => {
    const open = filterPartsRma(sampleRma, "", "OPEN");
    expect(open.map((e) => e.id)).toEqual(["RMA-001", "RMA-002"]);

    const bySupplier = filterPartsRma(sampleRma, "Motalib", "ALL");
    expect(bySupplier).toHaveLength(2);
    expect(bySupplier[0].id).toBe("RMA-001");
  });

  it("builds valid WhatsApp URL for BD mobile number and null when missing", () => {
    const url = buildSupplierRmaWhatsAppUrl(sampleRma[0], "Mobile Doctor");
    expect(url).toContain("https://wa.me/8801711223344?text=");
    expect(url).toContain(encodeURIComponent("RMA-001"));
    expect(buildSupplierRmaWhatsAppUrl(sampleRma[3])).toBeNull();
  });

  it("exports UTF-8 BOM CSV with claim amounts", () => {
    const csv = buildPartsRmaCsv(sampleRma);
    expect(csv.startsWith("\uFEFFRMA ID,Created Date,Part Name,")).toBe(true);
    expect(csv).toContain("RMA-002,2026-12-26,Samsung A12 Battery");
    expect(csv).toContain(",2,450,900,");
  });
});

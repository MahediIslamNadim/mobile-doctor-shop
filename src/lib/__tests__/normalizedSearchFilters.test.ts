import { describe, expect, it } from "vitest";
import { buildCashbookStatement } from "../cashbookStatement";
import { filterMfsEntries, MfsEntry } from "../mfsLedger";
import { filterPartsRma, PartsRmaEntry } from "../partsRma";
import { filterRepairQuotations, RepairQuotation } from "../repairQuotations";
import { filterSpecialOrders, SpecialPartOrder } from "../specialOrders";
import { CashTransaction } from "../types";

describe("normalized Bengali numeral & formatted phone search across lib filters", () => {
  it("matches Parts RMA entries with Bengali numerals and formatted phone numbers", () => {
    const entries: PartsRmaEntry[] = [
      {
        id: "RMA-001",
        created_date: "2026-12-25",
        part_name: "Redmi Note 11 OLED Display",
        device_model: "Redmi Note 11",
        defect_reason: "touch_dead",
        supplier_name: "Motalib Parts House",
        supplier_phone: "01711-223344",
        invoice_ref: "INV-881",
        qty: 1,
        unit_cost: 2200,
        purchase_date: "2026-12-24",
        warranty_days: 7,
        status: "pending_send",
        notes: "Touch dead",
        updated_at: "2026-12-25T10:00:00.000Z",
      },
    ];

    expect(filterPartsRma(entries, "০১৭১১২২৩৩৪৪")).toHaveLength(1);
    expect(filterPartsRma(entries, "INV-৮৮১")).toHaveLength(1);
    expect(filterPartsRma(entries, "+880 1711 223344")).toHaveLength(1);
    expect(filterPartsRma(entries, "০১৯৯৯৯৯৯৯৯৯")).toHaveLength(0);
  });

  it("matches Repair Quotations with Bengali phone digits and model numbers", () => {
    const quotes: RepairQuotation[] = [
      {
        id: "QT-105",
        created_date: "2026-12-28",
        customer_name: "রহমান টেলিকম",
        customer_phone: "01711-000111",
        channel: "b2b",
        device_model: "Poco X3 Pro",
        problem_summary: "CPU Reball",
        estimated_parts_cost: 300,
        quoted_charge: 2500,
        warranty_days: 15,
        valid_days: 7,
        status: "sent",
        notes: "B2B partner",
        updated_at: "2026-12-28T10:00:00.000Z",
      },
    ];

    expect(filterRepairQuotations(quotes, "০১৭১১০০০১১১", "ALL", "ALL", "2026-12-30")).toHaveLength(1);
    expect(filterRepairQuotations(quotes, "QT-১০৫", "ALL", "ALL", "2026-12-30")).toHaveLength(1);
    expect(filterRepairQuotations(quotes, "X৩", "ALL", "ALL", "2026-12-30")).toHaveLength(1);
  });

  it("matches Special Part Orders with Bengali phone digits and order IDs", () => {
    const orders: SpecialPartOrder[] = [
      {
        id: "SO-20261228-009",
        created_date: "2026-12-28",
        customer_name: "রহিম উদ্দিন",
        customer_phone: "+880 1812-345678",
        device_model: "Samsung A52",
        part_description: "Original OLED Display",
        supplier_name: "ঢাকা পার্টস হাউস",
        expected_date: "2026-12-29",
        quoted_price: 5200,
        estimated_cost: 3600,
        advance_paid: 1500,
        status: "ordered",
        notes: "ব্ল্যাক ফ্রেমসহ",
        updated_at: "2026-12-28T10:00:00.000Z",
      },
    ];

    expect(filterSpecialOrders(orders, "০১৮১২৩৪৫৬৭৮", "ALL")).toHaveLength(1);
    expect(filterSpecialOrders(orders, "A৫২", "ALL")).toHaveLength(1);
    expect(filterSpecialOrders(orders, "০০৯", "ALL")).toHaveLength(1);
  });

  it("matches MFS Ledger entries with Bengali TrxID, job ID, and date digits", () => {
    const entries: MfsEntry[] = [
      {
        id: "mfs-1",
        date: "2026-12-31",
        channel: "bKash",
        type: "customer_in",
        amount: 2500,
        fee: 0,
        reference: "MD-402 / TRX9921",
        note: "01711-889900 থেকে প্রাপ্ত",
      },
    ];

    expect(filterMfsEntries(entries, { query: "MD-৪০২" })).toHaveLength(1);
    expect(filterMfsEntries(entries, { query: "৯৯২১" })).toHaveLength(1);
    expect(filterMfsEntries(entries, { query: "০১৭১১৮৮৯৯০০" })).toHaveLength(1);
    expect(filterMfsEntries(entries, { query: "২০২৬-১২-৩১" })).toHaveLength(1);
  });

  it("matches Cashbook Statement rows with Bengali job IDs and dates", () => {
    const txs: CashTransaction[] = [
      {
        id: "tx-1",
        date: "2026-12-15",
        type: "income",
        category: "repair",
        amount: 3200,
        linked_job_id: "MD-205",
        description: "আইসি রিপেয়ার বিল (01711-556677)",
      },
    ];

    expect(buildCashbookStatement(txs, { query: "MD-২০৫" }).rowCount).toBe(1);
    expect(buildCashbookStatement(txs, { query: "০১৭১১৫৫৬৬৭৭" }).rowCount).toBe(1);
    expect(buildCashbookStatement(txs, { query: "২০২৬-১২-১৫" }).rowCount).toBe(1);
  });
});

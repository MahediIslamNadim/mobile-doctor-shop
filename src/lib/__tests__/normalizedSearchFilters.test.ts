import { describe, expect, it } from "vitest";
import type { AuditLogEntry } from "../auditLog";
import { filterAuditLogs } from "../auditReport";
import { buildBenchBoardState } from "../benchBoard";
import { buildCashbookStatement } from "../cashbookStatement";
import { DonorBoard, filterDonorBoards } from "../donorBoards";
import { filterMfsEntries, MfsEntry } from "../mfsLedger";
import { filterPriceQuotes, PriceQuoteEntry } from "../partsPriceWatch";
import { filterPartsRma, PartsRmaEntry } from "../partsRma";
import { filterRepairCases, RepairCaseEntry } from "../repairCasebook";
import { filterRepairQuotations, RepairQuotation } from "../repairQuotations";
import { filterSpecialOrders, SpecialPartOrder } from "../specialOrders";
import { CashTransaction, RepairJob } from "../types";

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

  it("matches Audit Logs with Bengali timestamps and IP digits", () => {
    const logs: AuditLogEntry[] = [
      {
        id: "aud-1",
        timestamp: "2026-12-31T22:15:00.000Z",
        action: "backup_deleted",
        severity: "warning",
        ip: "103.10.20.30",
        summary: "সার্ভার ব্যাকআপ ডিলিট: manual-2026.json",
      },
    ];

    expect(filterAuditLogs(logs, { query: "১০৩.১০" })).toHaveLength(1);
    expect(filterAuditLogs(logs, { query: "২০২৬-১২-৩১" })).toHaveLength(1);
  });

  it("matches Bench Board jobs with Bengali phone numbers, job IDs, and seal codes", () => {
    const jobs: RepairJob[] = [
      {
        id: "MD-1042",
        created_at: "2026-12-30T10:00:00.000Z",
        delivered_at: null,
        customer_name: "রহিম উদ্দিন",
        customer_phone: "01711-000001",
        customer_type: "Retail",
        device_model: "Redmi Note 11",
        problem: "Display Change",
        imei: "",
        seal_code: "SL-884",
        device_color_mark: "",
        photo_url: "",
        status: "Working",
        service_charge: 2200,
        parts_cost: 1400,
        paid_amount: 500,
        due_amount: 1700,
        net_profit: 800,
        warranty_days: 30,
        warranty_expires_at: null,
        warranty_condition: "",
        notes: "",
      },
    ];

    expect(
      buildBenchBoardState(jobs, "2026-12-31", {
        query: "০১৭১১০০০০০১",
        customerType: "ALL",
        onlyUrgent: false,
      }).columns.Working
    ).toHaveLength(1);
    expect(
      buildBenchBoardState(jobs, "2026-12-31", {
        query: "SL-৮৮৪",
        customerType: "ALL",
        onlyUrgent: false,
      }).columns.Working
    ).toHaveLength(1);
  });

  it("matches Donor Boards with Bengali IC codes, model digits, and linked job IDs", () => {
    const boards: DonorBoard[] = [
      {
        id: "DB-007",
        added_date: "2026-12-20",
        brand: "Xiaomi",
        device_model: "Redmi Note 10 Pro",
        board_code: "SM7150 / PMI632",
        storage_bin: "ট্রে-A1",
        source: "wholesale_buy",
        purchase_cost: 600,
        available_parts: ["PM7150L", "PMI632"],
        harvested_logs: [
          {
            id: "HV-1",
            part_name: "Backlight Coil",
            harvested_date: "2026-12-25",
            linked_job_id: "MD-20261225-002",
            saved_value: 350,
            note: "শর্ট লাইন ফিক্স",
          },
        ],
        status: "partial",
        notes: "",
        updated_at: "2026-12-25T10:00:00.000Z",
      },
    ];

    expect(filterDonorBoards(boards, "PMI৬৩২", "ALL")).toHaveLength(1);
    expect(filterDonorBoards(boards, "Note ১০", "ALL")).toHaveLength(1);
    expect(filterDonorBoards(boards, "MD-২০২৬১২২৫-০০২", "ALL")).toHaveLength(1);
  });

  it("matches Parts Price Watch quotes with Bengali model numbers", () => {
    const quotes: PriceQuoteEntry[] = [
      {
        id: "pq-1",
        partName: "OLED Display",
        category: "Display",
        modelCompatibility: "Redmi Note 11 / 11S",
        supplierName: "Motalib Telecom",
        unitPrice: 2200,
        qualityGrade: "Original",
        updatedDate: "2026-12-28",
      },
    ];

    expect(filterPriceQuotes(quotes, { query: "Note ১১" })).toHaveLength(1);
    expect(filterPriceQuotes(quotes, { query: "১১S" })).toHaveLength(1);
  });

  it("matches Repair Casebook entries with Bengali IC/model/case ID digits", () => {
    const cases: RepairCaseEntry[] = [
      {
        id: "KB-019",
        created_date: "2026-12-20",
        brand: "Xiaomi",
        device_model: "Redmi Note 10 Pro",
        fault_category: "charging",
        symptom: "0.4A stuck",
        ic_or_line: "PMI632 / VBUS_OVP",
        solution_steps: "PMI632 reball",
        estimated_minutes: 45,
        typical_charge: 1200,
        difficulty: "advanced_ic",
        times_reused: 4,
        updated_at: "2026-12-28T10:00:00.000Z",
      },
    ];

    expect(filterRepairCases(cases, "KB-০১৯")).toHaveLength(1);
    expect(filterRepairCases(cases, "PMI৬৩২")).toHaveLength(1);
    expect(filterRepairCases(cases, "Note ১০")).toHaveLength(1);
  });
});

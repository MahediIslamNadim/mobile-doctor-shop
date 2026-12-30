import { describe, expect, it } from "vitest";
import { runDataHealthAudit } from "@/lib/dataHealthAudit";
import type { CashTransaction, InventoryPart, RepairJob } from "@/lib/types";

function makeCleanJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: overrides.id ?? "MD-2001",
    created_at: "2026-12-20T05:00:00.000Z",
    delivered_at: "2026-12-20T09:00:00.000Z",
    customer_name: "জাহিদ",
    customer_phone: "01711223344",
    customer_type: "Retail",
    device_model: "Samsung A32",
    problem: "Display",
    imei: "",
    seal_code: "MD-2001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 3000,
    parts_cost: 1500,
    paid_amount: 3000,
    due_amount: 0,
    net_profit: 1500,
    warranty_days: 7,
    warranty_expires_at: "2026-12-27T09:00:00.000Z",
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

function makeCleanTx(overrides: Partial<CashTransaction> = {}): CashTransaction {
  return {
    id: overrides.id ?? "TX-1",
    date: "2026-12-20",
    type: "income",
    category: "repair",
    amount: 3000,
    description: "Repair payment",
    ...overrides,
  };
}

function makeCleanPart(overrides: Partial<InventoryPart> = {}): InventoryPart {
  return {
    id: overrides.id ?? "PART-1",
    part_name: "Samsung A32 OLED",
    category: "Display",
    model_compatibility: "A32",
    qty_in_stock: 4,
    unit_buy_price: 1500,
    low_stock_threshold: 2,
    updated_at: "2026-12-20T05:00:00.000Z",
    ...overrides,
  } as InventoryPart;
}

describe("dataHealthAudit", () => {
  it("returns 100 EXCELLENT score for clean records", () => {
    const report = runDataHealthAudit(
      [makeCleanJob()],
      [makeCleanTx()],
      [makeCleanPart()]
    );
    expect(report.score).toBe(100);
    expect(report.grade).toBe("EXCELLENT");
    expect(report.totalCheckedRecords).toBe(3);
    expect(report.issues).toHaveLength(0);
  });

  it("detects critical billing mismatches, duplicate IDs, negative stock, and warnings", () => {
    const jobs: RepairJob[] = [
      makeCleanJob({ id: "MD-1", service_charge: 1000, paid_amount: 1200, due_amount: 0 }), // critical overpaid
      makeCleanJob({ id: "MD-1", service_charge: 1000, parts_cost: 1500, delivered_at: null, seal_code: "", customer_phone: "0171" }), // dup + loss + missing date + missing seal + short phone
    ];
    const txs: CashTransaction[] = [
      makeCleanTx({ id: "TX-BAD", amount: 0, date: "" }), // 2 warnings
    ];
    const parts: InventoryPart[] = [
      makeCleanPart({ id: "P-BAD", qty_in_stock: -2, unit_buy_price: 0 }), // 1 critical + 1 warning
    ];

    const report = runDataHealthAudit(jobs, txs, parts);
    expect(report.criticalCount).toBe(3);
    expect(report.warningCount).toBe(6);
    expect(report.infoCount).toBe(1);
    expect(report.score).toBe(33);
    expect(report.grade).toBe("NEEDS_ATTENTION");
    // Issues must be sorted critical first
    expect(report.issues[0].severity).toBe("critical");
    expect(report.issues[report.issues.length - 1].severity).toBe("info");
  });
});

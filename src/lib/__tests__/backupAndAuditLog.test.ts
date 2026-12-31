import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appendAuditLog,
  getAuditLogPath,
  MAX_AUDIT_ENTRIES,
  readAuditLogs,
} from "../auditLog";
import {
  buildInventoryCsv,
  buildJobsCsv,
  buildJsonBackup,
  buildTransactionsCsv,
  escapeCsvCell,
  validateJsonBackup,
} from "../backup";
import { createDefaultSettings } from "../seed";
import { CashTransaction, InventoryPart, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-2001",
    created_at: "2026-12-30T08:00:00.000Z",
    delivered_at: null,
    customer_name: "Rahim Mia",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display broken",
    imei: "",
    seal_code: "MD-2001",
    device_color_mark: "Black",
    photo_url: "",
    status: "Pending",
    service_charge: 1800,
    parts_cost: 1100,
    paid_amount: 500,
    due_amount: 1300,
    net_profit: 700,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "No physical or water damage",
    notes: "",
    ...overrides,
  };
}

function makeTx(overrides: Partial<CashTransaction> = {}): CashTransaction {
  return {
    id: "TX-2001",
    date: "2026-12-30",
    type: "income",
    category: "repair",
    amount: 500,
    description: "Advance payment",
    ...overrides,
  };
}

function makePart(overrides: Partial<InventoryPart> = {}): InventoryPart {
  return {
    id: "PT-2001",
    part_name: "OLED Display",
    category: "display",
    model_compatibility: "Redmi Note 12",
    qty_in_stock: 5,
    unit_buy_price: 1100,
    low_stock_threshold: 2,
    updated_at: "2026-12-30T08:00:00.000Z",
    ...overrides,
  };
}

describe("CSV formula injection neutralization", () => {
  it("neutralizes leading formula triggers while preserving numeric values", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+SUM(A1:A5)")).toBe("'+SUM(A1:A5)");
    expect(escapeCsvCell("-10+20")).toBe("'-10+20");
    expect(escapeCsvCell('@HYPERLINK("http://evil")')).toBe(
      "\"'@HYPERLINK(\"\"http://evil\"\")\""
    );
    expect(escapeCsvCell("  =2+2")).toBe("'  =2+2");
    expect(escapeCsvCell(-250)).toBe("-250");
    expect(escapeCsvCell(NaN)).toBe("");
    expect(escapeCsvCell("'01711000000")).toBe("'01711000000");
  });

  it("escapes hostile payloads in jobs, transactions, and inventory CSV exports", () => {
    const jobsCsv = buildJobsCsv([
      makeJob({ customer_name: '=HYPERLINK("http://x")', notes: "+alert" }),
    ]);
    expect(jobsCsv).toContain("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(jobsCsv).toContain("'+alert");

    const txCsv = buildTransactionsCsv([
      makeTx({ description: "@SUM(1,2)" }),
    ]);
    expect(txCsv).toContain("'@SUM(1,2)");

    const invCsv = buildInventoryCsv([
      makePart({ part_name: "-2+3", notes: "=1+1" }),
    ]);
    expect(invCsv).toContain("'-2+3");
    expect(invCsv).toContain("'=1+1");
  });
});

describe("validateJsonBackup hardening", () => {
  it("accepts a valid backup and strips prototype-pollution keys from job_events", () => {
    const payload = buildJsonBackup(
      [makeJob()],
      { "MD-2001": [] },
      [makeTx()],
      createDefaultSettings(),
      [makePart()]
    );
    const raw = JSON.stringify({
      ...payload,
      job_events: JSON.parse(
        '{"MD-2001":[],"__proto__":[],"constructor":[],"prototype":[]}'
      ),
    });

    const result = validateJsonBackup(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Object.keys(result.data.job_events)).toEqual(["MD-2001"]);
    }
  });

  it("rejects negative amounts, invalid tx types, and bad inventory parts", () => {
    const base = buildJsonBackup(
      [makeJob()],
      {},
      [makeTx()],
      createDefaultSettings(),
      [makePart()]
    );

    const negJob = { ...base, jobs: [makeJob({ service_charge: -100 })] };
    expect(validateJsonBackup(JSON.stringify(negJob)).ok).toBe(false);

    const negTx = { ...base, transactions: [makeTx({ amount: -50 })] };
    expect(validateJsonBackup(JSON.stringify(negTx)).ok).toBe(false);

    const badTxType = {
      ...base,
      transactions: [{ ...makeTx(), type: "transfer" }],
    };
    expect(validateJsonBackup(JSON.stringify(badTxType)).ok).toBe(false);

    const badPart = {
      ...base,
      inventory_parts: [makePart({ qty_in_stock: -3 })],
    };
    expect(validateJsonBackup(JSON.stringify(badPart)).ok).toBe(false);

    expect(validateJsonBackup("[]").ok).toBe(false);
  });
});

describe("auditLog retention and limit safety", () => {
  let tmpDir = "";
  const prevDataDir = process.env.DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "md-audit-test-"));
    process.env.DATA_DIR = tmpDir;
  });

  afterEach(() => {
    if (prevDataDir === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = prevDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("preserves up to MAX_AUDIT_ENTRIES (500) on append instead of truncating at 200", () => {
    const seeded = Array.from({ length: 260 }, (_, idx) => ({
      id: `AUD-SEED-${idx}`,
      timestamp: "2026-12-30T00:00:00.000Z",
      action: "login_success",
      severity: "info",
      ip: "127.0.0.1",
      summary: `Seed ${idx}`,
    }));
    fs.writeFileSync(getAuditLogPath(), JSON.stringify(seeded), "utf8");

    appendAuditLog({
      action: "login_success",
      severity: "info",
      ip: "127.0.0.1",
      summary: "Latest entry",
    });

    const onDisk = JSON.parse(fs.readFileSync(getAuditLogPath(), "utf8"));
    expect(onDisk.length).toBe(261);
    expect(onDisk.length).toBeLessThanOrEqual(MAX_AUDIT_ENTRIES);
    expect(onDisk[0].summary).toBe("Latest entry");
  });

  it("handles NaN or invalid limits safely in readAuditLogs", () => {
    appendAuditLog({
      action: "login_success",
      severity: "info",
      ip: "127.0.0.1",
      summary: "Entry 1",
    });

    expect(readAuditLogs(Number.NaN).length).toBe(1);
    expect(readAuditLogs(-10).length).toBe(1);
    expect(readAuditLogs(999).length).toBe(1);
  });
});

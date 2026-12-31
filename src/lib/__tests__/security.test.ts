import { describe, expect, it } from "vitest";
import {
  detectSensitiveLedgerChanges,
  extractClientIp,
  hashPasswordScrypt,
  LoginRateLimiter,
  MAX_CLIENT_IP_LENGTH,
  validateLedgerPayload,
  validateNewPassword,
  verifyPasswordScrypt,
} from "../security";
import type { ServerLedgerState } from "../serverStore";
import { createDefaultSettings } from "../seed";
import { InventoryPart, RepairJob } from "../types";

function makeJob(id: string): RepairJob {
  return {
    id,
    created_at: "2026-12-28T06:00:00.000Z",
    delivered_at: null,
    customer_name: "Test",
    customer_phone: "01711000000",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: id,
    device_color_mark: "",
    photo_url: "",
    status: "Pending",
    service_charge: 1500,
    parts_cost: 900,
    paid_amount: 500,
    due_amount: 1000,
    net_profit: 600,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
  };
}

function makePart(id: string): InventoryPart {
  return {
    id,
    part_name: "Redmi Note 12 OLED",
    category: "display",
    model_compatibility: "Redmi Note 12",
    qty_in_stock: 4,
    unit_buy_price: 1200,
    low_stock_threshold: 2,
    updated_at: "2026-12-28T06:00:00.000Z",
  };
}

describe("LoginRateLimiter", () => {
  it("blocks after max failures and resets on success or window expiry", () => {
    const limiter = new LoginRateLimiter(3, 60_000);
    const t0 = 1_000_000;

    expect(limiter.check("1.2.3.4", t0).allowed).toBe(true);
    expect(limiter.recordFailure("1.2.3.4", t0 + 1000).remainingAttempts).toBe(2);
    expect(limiter.recordFailure("1.2.3.4", t0 + 2000).remainingAttempts).toBe(1);
    const blocked = limiter.recordFailure("1.2.3.4", t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Still blocked 10s later
    expect(limiter.check("1.2.3.4", t0 + 13_000).allowed).toBe(false);
    // Unblocked after window
    expect(limiter.check("1.2.3.4", t0 + 65_000).allowed).toBe(true);

    // Reset works immediately
    limiter.recordFailure("1.2.3.4", t0 + 66_000);
    limiter.reset("1.2.3.4");
    expect(limiter.check("1.2.3.4", t0 + 66_000).remainingAttempts).toBe(3);
  });

  it("caps bucket map size and prunes expired entries to prevent spoofed-IP OOM DoS", () => {
    const limiter = new LoginRateLimiter(5, 60_000, 3);
    const t0 = 2_000_000;

    limiter.recordFailure("10.0.0.1", t0);
    limiter.recordFailure("10.0.0.2", t0 + 100);
    limiter.recordFailure("10.0.0.3", t0 + 200);
    expect(limiter.size).toBe(3);

    // Adding a 4th active IP evicts the oldest entry (10.0.0.1)
    limiter.recordFailure("10.0.0.4", t0 + 300);
    expect(limiter.size).toBe(3);
    expect(limiter.check("10.0.0.1", t0 + 400).remainingAttempts).toBe(5);
    expect(limiter.check("10.0.0.4", t0 + 400).remainingAttempts).toBe(4);

    // After window expires, stale buckets are pruned before inserting new ones
    limiter.recordFailure("10.0.0.5", t0 + 120_000);
    expect(limiter.size).toBe(1);
  });
});

describe("extractClientIp", () => {
  it("sanitizes whitespace/control characters and caps oversized header values", () => {
    const h1 = new Headers({ "x-forwarded-for": " \t203.0.113.5\t , 10.0.0.1 " });
    expect(extractClientIp(h1)).toBe("203.0.113.5");

    const huge = "a".repeat(200);
    const h2 = new Headers({ "x-real-ip": huge });
    expect(extractClientIp(h2).length).toBe(MAX_CLIENT_IP_LENGTH);

    expect(extractClientIp(new Headers())).toBe("local");
  });
});

describe("scrypt password hashing & policy", () => {
  it("hashes and verifies passwords with unique random salts", () => {
    const h1 = hashPasswordScrypt("MyShop@2026");
    const h2 = hashPasswordScrypt("MyShop@2026");
    expect(h1).not.toBe(h2);
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(verifyPasswordScrypt("MyShop@2026", h1)).toBe(true);
    expect(verifyPasswordScrypt("WrongPass", h1)).toBe(false);
  });

  it("enforces minimum 8-character password policy", () => {
    expect(validateNewPassword("1234567").ok).toBe(false);
    expect(validateNewPassword("   ").ok).toBe(false);
    expect(validateNewPassword("ShopPass99").ok).toBe(true);
  });
});

describe("validateLedgerPayload", () => {
  it("accepts valid ledger payload and rejects malformed entries", () => {
    const valid: ServerLedgerState = {
      jobs: [makeJob("MD-1001")],
      job_events: {},
      transactions: [
        {
          id: "TX-1",
          date: "2026-12-28",
          type: "income",
          category: "repair",
          amount: 500,
          description: "Advance",
        },
      ],
      inventory_parts: [makePart("PT-101")],
      settings: createDefaultSettings(),
    };

    expect(validateLedgerPayload(valid).ok).toBe(true);
    expect(validateLedgerPayload(null).ok).toBe(false);
    expect(validateLedgerPayload({ jobs: "bad", transactions: [] }).ok).toBe(
      false
    );

    const badJob = {
      ...valid,
      jobs: [{ ...makeJob("MD-1002"), service_charge: -100 }],
    };
    expect(validateLedgerPayload(badJob).ok).toBe(false);

    const badPartQty = {
      ...valid,
      inventory_parts: [{ ...makePart("PT-102"), qty_in_stock: -5 }],
    };
    expect(validateLedgerPayload(badPartQty).ok).toBe(false);

    const badPartCategory = {
      ...valid,
      inventory_parts: [
        { ...makePart("PT-103"), category: "invalid_cat" as InventoryPart["category"] },
      ],
    };
    expect(validateLedgerPayload(badPartCategory).ok).toBe(false);
  });
});

describe("detectSensitiveLedgerChanges", () => {
  it("detects job deletion and bulk restore events", () => {
    const base: ServerLedgerState = {
      jobs: [makeJob("MD-1"), makeJob("MD-2"), makeJob("MD-3")],
      job_events: {},
      transactions: [],
      inventory_parts: [],
      settings: createDefaultSettings(),
    };

    const afterSingleDelete: ServerLedgerState = {
      ...base,
      jobs: [makeJob("MD-1"), makeJob("MD-3")],
    };
    const delEvents = detectSensitiveLedgerChanges(base, afterSingleDelete);
    expect(delEvents).toHaveLength(1);
    expect(delEvents[0].action).toBe("job_deleted");

    const afterBulkRestore: ServerLedgerState = {
      ...base,
      jobs: [makeJob("MD-901"), makeJob("MD-902")],
    };
    const restoreEvents = detectSensitiveLedgerChanges(base, afterBulkRestore);
    expect(restoreEvents).toHaveLength(1);
    expect(restoreEvents[0].action).toBe("ledger_restore");
    expect(restoreEvents[0].severity).toBe("critical");
  });
});

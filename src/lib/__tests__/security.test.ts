import { describe, expect, it } from "vitest";
import {
  detectSensitiveLedgerChanges,
  hashPasswordScrypt,
  LoginRateLimiter,
  validateLedgerPayload,
  validateNewPassword,
  verifyPasswordScrypt,
} from "../security";
import type { ServerLedgerState } from "../serverStore";
import { createDefaultSettings } from "../seed";
import { RepairJob } from "../types";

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
      inventory_parts: [],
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

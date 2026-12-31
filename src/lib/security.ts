import crypto from "crypto";
import {
  InventoryPart,
  JOB_STATUSES,
  PART_CATEGORIES,
  RepairJob,
} from "./types";
import type { ServerLedgerState } from "./serverStore";

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_RATE_LIMIT_BUCKETS = 10_000;
export const MAX_CLIENT_IP_LENGTH = 64;
export const MAX_JOBS_PAYLOAD = 50_000;
export const MAX_TRANSACTIONS_PAYLOAD = 100_000;
export const MAX_PARTS_PAYLOAD = 20_000;

export interface RateLimitCheckResult {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

interface RateLimitBucket {
  failures: number;
  firstFailureAt: number;
  blockedUntil: number;
}

/**
 * In-memory IP-based login rate limiter (5 failed attempts per 15-minute window).
 * Bounded by `maxEntries` with automatic expiry pruning to prevent memory-exhaustion DoS
 * from spoofed X-Forwarded-For headers.
 */
export class LoginRateLimiter {
  private buckets = new Map<string, RateLimitBucket>();

  constructor(
    private readonly maxAttempts: number = MAX_LOGIN_ATTEMPTS,
    private readonly windowMs: number = LOGIN_WINDOW_MS,
    private readonly maxEntries: number = MAX_RATE_LIMIT_BUCKETS
  ) {}

  get size(): number {
    return this.buckets.size;
  }

  private pruneExpired(now: number): void {
    for (const [k, b] of this.buckets.entries()) {
      if (b.blockedUntil <= now && now - b.firstFailureAt > this.windowMs) {
        this.buckets.delete(k);
      }
    }
  }

  check(key: string, now: number = Date.now()): RateLimitCheckResult {
    const bucket = this.buckets.get(key);
    if (!bucket) {
      return {
        allowed: true,
        remainingAttempts: this.maxAttempts,
        retryAfterSeconds: 0,
      };
    }

    if (bucket.blockedUntil > now) {
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((bucket.blockedUntil - now) / 1000)
        ),
      };
    }

    if (now - bucket.firstFailureAt > this.windowMs) {
      this.buckets.delete(key);
      return {
        allowed: true,
        remainingAttempts: this.maxAttempts,
        retryAfterSeconds: 0,
      };
    }

    return {
      allowed: true,
      remainingAttempts: Math.max(0, this.maxAttempts - bucket.failures),
      retryAfterSeconds: 0,
    };
  }

  recordFailure(key: string, now: number = Date.now()): RateLimitCheckResult {
    let bucket = this.buckets.get(key);
    if (!bucket || now - bucket.firstFailureAt > this.windowMs) {
      if (!bucket && this.buckets.size >= this.maxEntries) {
        this.pruneExpired(now);
        while (this.buckets.size >= this.maxEntries) {
          const oldestKey = this.buckets.keys().next().value;
          if (oldestKey === undefined) break;
          this.buckets.delete(oldestKey);
        }
      }
      bucket = { failures: 0, firstFailureAt: now, blockedUntil: 0 };
    }
    bucket.failures += 1;
    if (bucket.failures >= this.maxAttempts) {
      bucket.blockedUntil = now + this.windowMs;
    }
    this.buckets.set(key, bucket);
    return this.check(key, now);
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

export const globalLoginRateLimiter = new LoginRateLimiter();

function sanitizeIpToken(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t\0]/g, "").trim();
  if (!cleaned) return "";
  return cleaned.slice(0, MAX_CLIENT_IP_LENGTH);
}

export function extractClientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = sanitizeIpToken(xff.split(",")[0] || "");
    if (first) return first;
  }
  const realIp = sanitizeIpToken(headers.get("x-real-ip") || "");
  if (realIp) return realIp;
  return "local";
}

export function validateNewPassword(
  password: string
): { ok: true } | { ok: false; error: string } {
  if (typeof password !== "string" || password.trim().length < 8) {
    return {
      ok: false,
      error: "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।",
    };
  }
  if (password.length > 128) {
    return {
      ok: false,
      error: "পাসওয়ার্ড ১২৮ অক্ষরের বেশি হতে পারবে না।",
    };
  }
  return { ok: true };
}

/**
 * Hashes a password with Node's built-in scrypt and a random 16-byte salt.
 * Stored format: scrypt$<saltHex>$<derivedKeyHex>
 */
export function hashPasswordScrypt(
  password: string,
  saltHex?: string
): string {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordScrypt(
  candidate: string,
  storedHash: string
): boolean {
  if (!candidate || !storedHash || !storedHash.startsWith("scrypt$")) {
    return false;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(candidate, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Validates PUT /api/ledger and backup restore payloads to prevent malformed writes
 * or oversized payloads.
 */
export function validateLedgerPayload(
  body: unknown
): { ok: true } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid JSON object payload" };
  }
  const payload = body as Partial<ServerLedgerState>;

  if (!Array.isArray(payload.jobs) || !Array.isArray(payload.transactions)) {
    return {
      ok: false,
      error: "Invalid ledger payload: jobs and transactions must be arrays",
    };
  }
  if (payload.jobs.length > MAX_JOBS_PAYLOAD) {
    return { ok: false, error: "Jobs payload exceeds safety limit" };
  }
  if (payload.transactions.length > MAX_TRANSACTIONS_PAYLOAD) {
    return { ok: false, error: "Transactions payload exceeds safety limit" };
  }
  if (
    payload.inventory_parts !== undefined &&
    !Array.isArray(payload.inventory_parts)
  ) {
    return { ok: false, error: "inventory_parts must be an array" };
  }
  if (
    Array.isArray(payload.inventory_parts) &&
    payload.inventory_parts.length > MAX_PARTS_PAYLOAD
  ) {
    return { ok: false, error: "Inventory payload exceeds safety limit" };
  }
  if (
    payload.job_events !== undefined &&
    (typeof payload.job_events !== "object" ||
      payload.job_events === null ||
      Array.isArray(payload.job_events))
  ) {
    return { ok: false, error: "job_events must be an object map" };
  }

  for (let i = 0; i < payload.jobs.length; i++) {
    const j = payload.jobs[i] as Partial<RepairJob> | null;
    if (!j || typeof j !== "object" || typeof j.id !== "string" || !j.id.trim()) {
      return { ok: false, error: `Invalid job entry at index ${i}: missing id` };
    }
    if (!j.status || !JOB_STATUSES.includes(j.status)) {
      return {
        ok: false,
        error: `Invalid job status at ${j.id}`,
      };
    }
    if (
      typeof j.service_charge !== "number" ||
      !Number.isFinite(j.service_charge) ||
      j.service_charge < 0
    ) {
      return {
        ok: false,
        error: `Invalid service_charge at ${j.id}`,
      };
    }
    if (
      typeof j.parts_cost !== "number" ||
      !Number.isFinite(j.parts_cost) ||
      j.parts_cost < 0
    ) {
      return {
        ok: false,
        error: `Invalid parts_cost at ${j.id}`,
      };
    }
    if (
      typeof j.paid_amount !== "number" ||
      !Number.isFinite(j.paid_amount) ||
      j.paid_amount < 0
    ) {
      return {
        ok: false,
        error: `Invalid paid_amount at ${j.id}`,
      };
    }
  }

  for (let i = 0; i < payload.transactions.length; i++) {
    const t = payload.transactions[i];
    if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id.trim()) {
      return {
        ok: false,
        error: `Invalid transaction at index ${i}: missing id`,
      };
    }
    if (t.type !== "income" && t.type !== "expense") {
      return { ok: false, error: `Invalid transaction type at ${t.id}` };
    }
    if (
      typeof t.amount !== "number" ||
      !Number.isFinite(t.amount) ||
      t.amount < 0
    ) {
      return { ok: false, error: `Invalid transaction amount at ${t.id}` };
    }
  }

  if (Array.isArray(payload.inventory_parts)) {
    for (let i = 0; i < payload.inventory_parts.length; i++) {
      const p = payload.inventory_parts[i] as Partial<InventoryPart> | null;
      if (
        !p ||
        typeof p !== "object" ||
        typeof p.id !== "string" ||
        !p.id.trim()
      ) {
        return {
          ok: false,
          error: `Invalid inventory part at index ${i}: missing id`,
        };
      }
      if (!p.category || !PART_CATEGORIES.includes(p.category)) {
        return {
          ok: false,
          error: `Invalid inventory part category at ${p.id}`,
        };
      }
      if (
        typeof p.qty_in_stock !== "number" ||
        !Number.isFinite(p.qty_in_stock) ||
        p.qty_in_stock < 0
      ) {
        return {
          ok: false,
          error: `Invalid qty_in_stock at ${p.id}`,
        };
      }
      if (
        typeof p.unit_buy_price !== "number" ||
        !Number.isFinite(p.unit_buy_price) ||
        p.unit_buy_price < 0
      ) {
        return {
          ok: false,
          error: `Invalid unit_buy_price at ${p.id}`,
        };
      }
      if (
        typeof p.low_stock_threshold !== "number" ||
        !Number.isFinite(p.low_stock_threshold) ||
        p.low_stock_threshold < 0
      ) {
        return {
          ok: false,
          error: `Invalid low_stock_threshold at ${p.id}`,
        };
      }
    }
  }

  return { ok: true };
}

export type AuditActionType =
  | "login_success"
  | "login_failed"
  | "login_rate_limited"
  | "password_changed"
  | "job_deleted"
  | "transaction_deleted"
  | "part_deleted"
  | "ledger_restore";

export type AuditSeverity = "info" | "warning" | "critical";

export interface DetectedAuditEvent {
  action: AuditActionType;
  severity: AuditSeverity;
  summary: string;
  details?: Record<string, unknown>;
}

/**
 * Compares previous vs next ledger states to automatically audit deletions and bulk restores.
 */
export function detectSensitiveLedgerChanges(
  prev: ServerLedgerState,
  next: ServerLedgerState
): DetectedAuditEvent[] {
  const events: DetectedAuditEvent[] = [];

  const prevJobIds = new Set(prev.jobs.map((j) => j.id));
  const nextJobIds = new Set(next.jobs.map((j) => j.id));
  const deletedJobIds = prev.jobs
    .filter((j) => !nextJobIds.has(j.id))
    .map((j) => j.id);
  const addedJobIds = next.jobs
    .filter((j) => !prevJobIds.has(j.id))
    .map((j) => j.id);

  const prevTxIds = new Set(prev.transactions.map((t) => t.id));
  const nextTxIds = new Set(next.transactions.map((t) => t.id));
  const deletedTxIds = prev.transactions
    .filter((t) => !nextTxIds.has(t.id))
    .map((t) => t.id);
  const addedTxIds = next.transactions
    .filter((t) => !prevTxIds.has(t.id))
    .map((t) => t.id);

  const prevParts = prev.inventory_parts || [];
  const nextParts = next.inventory_parts || [];
  const nextPartIds = new Set(nextParts.map((p) => p.id));
  const deletedPartIds = prevParts
    .filter((p) => !nextPartIds.has(p.id))
    .map((p) => p.id);

  // Detect bulk restore / dataset replacement
  const isBulkRestore =
    (deletedJobIds.length >= 2 && addedJobIds.length >= 2) ||
    (deletedTxIds.length >= 3 && addedTxIds.length >= 3) ||
    deletedJobIds.length >= 5;

  if (isBulkRestore) {
    events.push({
      action: "ledger_restore",
      severity: "critical",
      summary: `ব্যাকআপ রিস্টোর/বাল্ক পরিবর্তন: জব ${prev.jobs.length}→${next.jobs.length}, লেনদেন ${prev.transactions.length}→${next.transactions.length}`,
      details: {
        prevJobs: prev.jobs.length,
        nextJobs: next.jobs.length,
        deletedJobsCount: deletedJobIds.length,
        addedJobsCount: addedJobIds.length,
      },
    });
    return events;
  }

  if (deletedJobIds.length > 0) {
    events.push({
      action: "job_deleted",
      severity: "warning",
      summary: `রিপেয়ার জব ডিলিট হয়েছে (${deletedJobIds.length}টি): ${deletedJobIds
        .slice(0, 6)
        .join(", ")}`,
      details: { deletedJobIds: deletedJobIds.slice(0, 20) },
    });
  }

  if (deletedTxIds.length > 0) {
    events.push({
      action: "transaction_deleted",
      severity: "warning",
      summary: `ক্যাশবুক লেনদেন ডিলিট হয়েছে (${deletedTxIds.length}টি): ${deletedTxIds
        .slice(0, 6)
        .join(", ")}`,
      details: { deletedTxIds: deletedTxIds.slice(0, 20) },
    });
  }

  if (deletedPartIds.length > 0) {
    events.push({
      action: "part_deleted",
      severity: "warning",
      summary: `পার্টস ইনভেন্টরি ডিলিট হয়েছে (${deletedPartIds.length}টি): ${deletedPartIds
        .slice(0, 6)
        .join(", ")}`,
      details: { deletedPartIds: deletedPartIds.slice(0, 20) },
    });
  }

  return events;
}

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { todayDateKey } from "@/lib/format";
import { createDefaultSettings, createSeedDataset } from "@/lib/seed";
import { CashTransaction, InventoryPart, JobEvent, RepairJob, ShopSettings } from "@/lib/types";

export const MAX_DAILY_SNAPSHOTS = 30;
const DAILY_SNAPSHOT_RE = /^\d{4}-\d{2}-\d{2}\.json$/;

export interface ServerLedgerState {
  jobs: RepairJob[];
  job_events: Record<string, JobEvent[]>;
  transactions: CashTransaction[];
  inventory_parts?: InventoryPart[];
  settings: ShopSettings;
  updated_at?: string;
}

export function getDataDir(): string {
  const configured = (process.env.DATA_DIR || "").trim();
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured);
  }
  return path.join(process.cwd(), "data");
}

export function getDbPath(): string {
  return path.join(getDataDir(), "mobile-doctor-db.json");
}

export function getBackupsDir(): string {
  return path.join(getDataDir(), "backups");
}

export function getUploadsDir(): string {
  return path.join(getDataDir(), "uploads");
}

function ensureDirs(): void {
  fs.mkdirSync(getDataDir(), { recursive: true, mode: 0o700 });
  fs.mkdirSync(getBackupsDir(), { recursive: true, mode: 0o700 });
  fs.mkdirSync(getUploadsDir(), { recursive: true, mode: 0o700 });
}

/**
 * Writes binary Buffer content atomically using a unique temp file + fsync + rename.
 */
export function writeBufferAtomically(targetPath: string, data: Buffer): void {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const uniqueSuffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}`;
  const tmpPath = path.join(dir, `.${base}.${uniqueSuffix}.tmp`);

  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, "w", 0o600);
    fs.writeFileSync(fd, data);
    try {
      fs.fsyncSync(fd);
    } catch {
      // Some virtual filesystems do not support fsync; continue safely.
    }
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * Writes UTF-8 content atomically using a unique temp file + fsync + rename.
 * Prevents concurrent writes from clobbering a shared `.tmp` file or leaving
 * half-written JSON on power loss.
 */
export function writeFileAtomically(targetPath: string, content: string): void {
  writeBufferAtomically(targetPath, Buffer.from(content, "utf8"));
}

function normalizeParsedState(parsed: Partial<ServerLedgerState>): ServerLedgerState {
  const defaults = createDefaultSettings();
  return {
    jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
    job_events:
      parsed.job_events && typeof parsed.job_events === "object"
        ? parsed.job_events
        : {},
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    inventory_parts: Array.isArray(parsed.inventory_parts)
      ? parsed.inventory_parts
      : [],
    settings: {
      ...defaults,
      ...(parsed.settings || {}),
      rules: {
        ...defaults.rules,
        ...(parsed.settings?.rules || {}),
      },
    },
    updated_at: parsed.updated_at || new Date().toISOString(),
  };
}

function isValidParsedLedgerObject(value: unknown): value is Partial<ServerLedgerState> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return Array.isArray(obj.jobs) && Array.isArray(obj.transactions);
}

/**
 * Quarantines a corrupted DB file so shop records are never silently discarded.
 */
function quarantineCorruptDb(dbPath: string): void {
  try {
    if (!fs.existsSync(dbPath)) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const corruptPath = path.join(
      path.dirname(dbPath),
      `mobile-doctor-db.corrupt-${stamp}.json`
    );
    fs.renameSync(dbPath, corruptPath);
  } catch {
    // non-fatal
  }
}

/**
 * Attempts to recover the newest valid JSON snapshot from `./data/backups/`
 * ordered by file modification time descending (with filename descending tie-breaker),
 * so daily `YYYY-MM-DD.json` snapshots are never shadowed by older `pre-update-*` files.
 */
export function recoverFromLatestBackup(): ServerLedgerState | null {
  try {
    const backupsDir = getBackupsDir();
    if (!fs.existsSync(backupsDir)) return null;

    const candidates = fs
      .readdirSync(backupsDir)
      .filter((f) => f.endsWith(".json") && !f.startsWith("."))
      .map((name) => {
        const fullPath = path.join(backupsDir, name);
        try {
          const stat = fs.statSync(fullPath);
          return stat.isFile() ? { name, fullPath, mtimeMs: stat.mtimeMs } : null;
        } catch {
          return null;
        }
      })
      .filter(
        (item): item is { name: string; fullPath: string; mtimeMs: number } =>
          item !== null
      )
      .sort((a, b) =>
        b.mtimeMs !== a.mtimeMs
          ? b.mtimeMs - a.mtimeMs
          : b.name.localeCompare(a.name)
      );

    for (const candidate of candidates) {
      try {
        const raw = fs.readFileSync(candidate.fullPath, "utf8");
        const parsed: unknown = JSON.parse(raw);
        if (isValidParsedLedgerObject(parsed)) {
          return normalizeParsedState(parsed);
        }
      } catch {
        // Skip corrupt backup and try the next older snapshot
      }
    }
  } catch {
    // non-fatal
  }
  return null;
}

/**
 * Writes today's daily snapshot (`YYYY-MM-DD.json`) and prunes only daily
 * snapshots beyond `MAX_DAILY_SNAPSHOTS` (30), leaving `manual-*`,
 * `pre-restore-*`, and `pre-update-*` snapshots untouched.
 */
function writeDailySnapshot(jsonPayload: string): void {
  try {
    const backupsDir = getBackupsDir();
    const today = todayDateKey();
    const snapPath = path.join(backupsDir, `${today}.json`);
    writeFileAtomically(snapPath, jsonPayload);

    const dailyFiles = fs
      .readdirSync(backupsDir)
      .filter((f) => DAILY_SNAPSHOT_RE.test(f))
      .sort();
    if (dailyFiles.length > MAX_DAILY_SNAPSHOTS) {
      for (const old of dailyFiles.slice(0, dailyFiles.length - MAX_DAILY_SNAPSHOTS)) {
        try {
          fs.unlinkSync(path.join(backupsDir, old));
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // non-fatal
  }
}

export function readServerStore(): ServerLedgerState {
  ensureDirs();
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    const recovered = recoverFromLatestBackup();
    if (recovered) {
      writeServerStore(recovered);
      return recovered;
    }
    const seed = createSeedDataset();
    const initial: ServerLedgerState = {
      jobs: seed.jobs,
      job_events: seed.job_events,
      transactions: seed.transactions,
      inventory_parts: seed.inventory_parts,
      settings: seed.settings,
      updated_at: new Date().toISOString(),
    };
    writeServerStore(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(dbPath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!isValidParsedLedgerObject(parsed)) {
      throw new Error("Invalid ledger JSON structure");
    }
    return normalizeParsedState(parsed);
  } catch {
    quarantineCorruptDb(dbPath);
    const recovered = recoverFromLatestBackup();
    if (recovered) {
      writeServerStore(recovered);
      return recovered;
    }
    const seed = createSeedDataset();
    const fallback: ServerLedgerState = {
      jobs: seed.jobs,
      job_events: seed.job_events,
      transactions: seed.transactions,
      inventory_parts: seed.inventory_parts,
      settings: seed.settings,
      updated_at: new Date().toISOString(),
    };
    writeServerStore(fallback);
    return fallback;
  }
}

export function writeServerStore(next: ServerLedgerState): ServerLedgerState {
  ensureDirs();
  const payload: ServerLedgerState = {
    jobs: Array.isArray(next.jobs) ? next.jobs : [],
    job_events:
      next.job_events && typeof next.job_events === "object"
        ? next.job_events
        : {},
    transactions: Array.isArray(next.transactions) ? next.transactions : [],
    inventory_parts: Array.isArray(next.inventory_parts) ? next.inventory_parts : [],
    settings: next.settings || createDefaultSettings(),
    updated_at: new Date().toISOString(),
  };

  const json = JSON.stringify(payload, null, 2);
  const dbPath = getDbPath();
  writeFileAtomically(dbPath, json);
  writeDailySnapshot(json);
  return payload;
}

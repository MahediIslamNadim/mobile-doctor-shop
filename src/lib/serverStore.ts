import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createDefaultSettings, createSeedDataset } from "@/lib/seed";
import { CashTransaction, InventoryPart, JobEvent, RepairJob, ShopSettings } from "@/lib/types";

export interface ServerLedgerState {
  jobs: RepairJob[];
  job_events: Record<string, JobEvent[]>;
  transactions: CashTransaction[];
  inventory_parts?: InventoryPart[];
  settings: ShopSettings;
  updated_at?: string;
}

const DAILY_SNAPSHOT_RE = /^\d{4}-\d{2}-\d{2}\.json$/;
const MAX_DAILY_SNAPSHOTS = 30;

/**
 * Race-safe atomic file writer using a unique per-write temp file and rename.
 */
export function writeFileAtomic(
  filePath: string,
  content: string,
  options?: { mode?: number }
): void {
  const uniqueSuffix = `${process.pid}.${crypto.randomBytes(6).toString("hex")}`;
  const tmpPath = `${filePath}.${uniqueSuffix}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, {
      encoding: "utf8",
      ...(options?.mode !== undefined ? { mode: options.mode } : {}),
    });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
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
  fs.mkdirSync(getDataDir(), { recursive: true });
  fs.mkdirSync(getBackupsDir(), { recursive: true });
  fs.mkdirSync(getUploadsDir(), { recursive: true });
}

function writeDailySnapshot(jsonPayload: string): void {
  try {
    const backupsDir = getBackupsDir();
    const today = new Date().toISOString().slice(0, 10);
    const snapPath = path.join(backupsDir, `${today}.json`);
    writeFileAtomic(snapPath, jsonPayload);

    // Only prune automatic daily YYYY-MM-DD.json snapshots so manual-* and pre-restore-*
    // snapshots are never deleted or sorted ahead of recent daily backups.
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
    const parsed = JSON.parse(raw) as Partial<ServerLedgerState>;
    const defaults = createDefaultSettings();
    return {
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      job_events:
        parsed.job_events && typeof parsed.job_events === "object"
          ? parsed.job_events
          : {},
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : [],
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
  } catch {
    const seed = createSeedDataset();
    return {
      jobs: seed.jobs,
      job_events: seed.job_events,
      transactions: seed.transactions,
      inventory_parts: seed.inventory_parts,
      settings: seed.settings,
      updated_at: new Date().toISOString(),
    };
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
  writeFileAtomic(dbPath, json);
  writeDailySnapshot(json);
  return payload;
}

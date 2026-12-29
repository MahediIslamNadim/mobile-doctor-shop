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
    fs.writeFileSync(snapPath, jsonPayload, "utf8");

    const files = fs
      .readdirSync(backupsDir)
      .filter((f) => f.endsWith(".json"))
      .sort();
    if (files.length > 30) {
      for (const old of files.slice(0, files.length - 30)) {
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
  const tmpPath = `${dbPath}.tmp`;
  fs.writeFileSync(tmpPath, json, "utf8");
  fs.renameSync(tmpPath, dbPath);
  writeDailySnapshot(json);
  return payload;
}

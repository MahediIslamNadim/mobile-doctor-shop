import crypto from "crypto";
import fs from "fs";
import path from "path";
import { validateLedgerPayload } from "./security";
import {
  getBackupsDir,
  getDbPath,
  readServerStore,
  ServerLedgerState,
  writeFileAtomic,
  writeServerStore,
} from "./serverStore";

export interface ServerBackupInfo {
  filename: string;
  sizeBytes: number;
  updatedAt: string;
  jobCount: number;
  transactionCount: number;
  partCount: number;
}

export interface ServerStorageHealth {
  dbSizeBytes: number;
  dbUpdatedAt: string | null;
  backupCount: number;
  totalBackupBytes: number;
  backups: ServerBackupInfo[];
}

const SAFE_BACKUP_FILENAME_RE = /^[a-zA-Z0-9._-]+\.json$/;

/**
 * Strictly validates a backup filename to block path traversal or non-JSON access.
 */
export function isSafeBackupFilename(filename: string): boolean {
  if (!filename || typeof filename !== "string") return false;
  if (
    filename.includes("..") ||
    filename.includes("/") ||
    filename.includes("\\") ||
    filename.includes("\0")
  ) {
    return false;
  }
  return SAFE_BACKUP_FILENAME_RE.test(filename);
}

/**
 * Resolves a validated backup filename strictly inside the backups directory
 * and rejects symlinks or non-regular files.
 */
function resolveConfinedBackupFile(filename: string): string | null {
  if (!isSafeBackupFilename(filename)) return null;
  const backupsDir = path.resolve(getBackupsDir());
  const resolved = path.resolve(backupsDir, filename);
  if (!resolved.startsWith(backupsDir + path.sep)) return null;
  try {
    const lstat = fs.lstatSync(resolved);
    if (lstat.isSymbolicLink() || !lstat.isFile()) return null;
    return resolved;
  } catch {
    return null;
  }
}

export function formatByteSize(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

function inspectBackupFile(filePath: string, filename: string): ServerBackupInfo {
  const stat = fs.statSync(filePath);
  let jobCount = 0;
  let transactionCount = 0;
  let partCount = 0;

  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<ServerLedgerState>;
    jobCount = Array.isArray(parsed.jobs) ? parsed.jobs.length : 0;
    transactionCount = Array.isArray(parsed.transactions)
      ? parsed.transactions.length
      : 0;
    partCount = Array.isArray(parsed.inventory_parts)
      ? parsed.inventory_parts.length
      : 0;
  } catch {
    // Keep zero counts for unreadable or partial files
  }

  return {
    filename,
    sizeBytes: stat.size,
    updatedAt: stat.mtime.toISOString(),
    jobCount,
    transactionCount,
    partCount,
  };
}

export function listServerBackupsAndHealth(): ServerStorageHealth {
  const dbPath = getDbPath();
  const backupsDir = getBackupsDir();

  let dbSizeBytes = 0;
  let dbUpdatedAt: string | null = null;
  if (fs.existsSync(dbPath)) {
    const dbStat = fs.statSync(dbPath);
    dbSizeBytes = dbStat.size;
    dbUpdatedAt = dbStat.mtime.toISOString();
  }

  const backups: ServerBackupInfo[] = [];
  if (fs.existsSync(backupsDir)) {
    const entries = fs.readdirSync(backupsDir);
    for (const filename of entries) {
      const fullPath = resolveConfinedBackupFile(filename);
      if (!fullPath) continue;
      try {
        backups.push(inspectBackupFile(fullPath, filename));
      } catch {
        // skip unreadable entries
      }
    }
  }

  backups.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const totalBackupBytes = backups.reduce((sum, b) => sum + b.sizeBytes, 0);

  return {
    dbSizeBytes,
    dbUpdatedAt,
    backupCount: backups.length,
    totalBackupBytes,
    backups,
  };
}

export function createManualServerSnapshot(prefix = "manual"): ServerBackupInfo {
  const current = readServerStore();
  const backupsDir = getBackupsDir();
  fs.mkdirSync(backupsDir, { recursive: true });

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .slice(0, 19);
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "") || "manual";
  let filename = `${safePrefix}-${stamp}.json`;
  let fullPath = path.join(backupsDir, filename);

  // Avoid silent overwrites when multiple snapshots are created within the same second
  if (fs.existsSync(fullPath)) {
    const suffix = crypto.randomBytes(3).toString("hex");
    filename = `${safePrefix}-${stamp}-${suffix}.json`;
    fullPath = path.join(backupsDir, filename);
  }

  writeFileAtomic(fullPath, JSON.stringify(current, null, 2));

  return inspectBackupFile(fullPath, filename);
}

export function readServerBackupRaw(filename: string): string | null {
  const fullPath = resolveConfinedBackupFile(filename);
  if (!fullPath) return null;
  return fs.readFileSync(fullPath, "utf8");
}

export function restoreFromServerBackup(filename: string): {
  restored: ServerLedgerState;
  safetySnapshot: string;
} {
  if (!isSafeBackupFilename(filename)) {
    throw new Error("অবৈধ ব্যাকআপ ফাইলের নাম।");
  }

  const raw = readServerBackupRaw(filename);
  if (!raw) {
    throw new Error("ব্যাকআপ ফাইলটি সার্ভারে পাওয়া যায়নি।");
  }

  let parsed: Partial<ServerLedgerState>;
  try {
    parsed = JSON.parse(raw) as Partial<ServerLedgerState>;
  } catch {
    throw new Error("ব্যাকআপ ফাইলটি সঠিক JSON ফরম্যাটে নেই।");
  }

  if (
    !Array.isArray(parsed.jobs) ||
    !Array.isArray(parsed.transactions) ||
    !parsed.settings ||
    typeof parsed.settings !== "object"
  ) {
    throw new Error("ব্যাকআপ ফাইলে প্রয়োজনীয় jobs, transactions বা settings নেই।");
  }

  const validation = validateLedgerPayload(parsed);
  if (!validation.ok) {
    throw new Error(`ব্যাকআপ ডেটা যাচাই ব্যর্থ হয়েছে: ${validation.error}`);
  }

  // Always capture a safety snapshot of current state before restoring
  const safety = createManualServerSnapshot("pre-restore");

  const restored = writeServerStore({
    jobs: parsed.jobs,
    job_events:
      parsed.job_events && typeof parsed.job_events === "object"
        ? parsed.job_events
        : {},
    transactions: parsed.transactions,
    inventory_parts: Array.isArray(parsed.inventory_parts)
      ? parsed.inventory_parts
      : [],
    settings: parsed.settings,
  });

  return {
    restored,
    safetySnapshot: safety.filename,
  };
}

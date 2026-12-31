import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  getBackupsDir,
  getDbPath,
  readServerStore,
  ServerLedgerState,
  writeFileAtomically,
  writeServerStore,
} from "./serverStore";

export interface ServerBackupInfo {
  filename: string;
  sizeBytes: number;
  updatedAt: string;
  jobCount: number;
  transactionCount: number;
  partCount: number;
  isValid: boolean;
  sha256Short: string;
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
  let isValid = false;
  let sha256Short = "";

  try {
    const raw = fs.readFileSync(filePath, "utf8");
    sha256Short = crypto
      .createHash("sha256")
      .update(raw, "utf8")
      .digest("hex")
      .slice(0, 8);
    const parsed = JSON.parse(raw) as Partial<ServerLedgerState>;
    const hasCoreArrays =
      Array.isArray(parsed.jobs) && Array.isArray(parsed.transactions);
    jobCount = Array.isArray(parsed.jobs) ? parsed.jobs.length : 0;
    transactionCount = Array.isArray(parsed.transactions)
      ? parsed.transactions.length
      : 0;
    partCount = Array.isArray(parsed.inventory_parts)
      ? parsed.inventory_parts.length
      : 0;
    isValid = hasCoreArrays && Boolean(parsed.settings && typeof parsed.settings === "object");
  } catch {
    isValid = false;
  }

  return {
    filename,
    sizeBytes: stat.size,
    updatedAt: stat.mtime.toISOString(),
    jobCount,
    transactionCount,
    partCount,
    isValid,
    sha256Short,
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
      if (!isSafeBackupFilename(filename)) continue;
      const fullPath = path.join(backupsDir, filename);
      try {
        if (!fs.statSync(fullPath).isFile()) continue;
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
  const rand = crypto.randomBytes(2).toString("hex");
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "") || "manual";
  const filename = `${safePrefix}-${stamp}-${rand}.json`;
  const fullPath = path.join(backupsDir, filename);
  writeFileAtomically(fullPath, JSON.stringify(current, null, 2));

  return inspectBackupFile(fullPath, filename);
}

export function readServerBackupRaw(filename: string): string | null {
  if (!isSafeBackupFilename(filename)) return null;
  const fullPath = path.join(getBackupsDir(), filename);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath, "utf8");
}

/**
 * Safely deletes a server backup snapshot while preventing deletion of the
 * last remaining valid backup file.
 */
export function deleteServerBackup(filename: string): { deleted: string } {
  if (!isSafeBackupFilename(filename)) {
    throw new Error("অবৈধ ব্যাকআপ ফাইলের নাম।");
  }
  const backupsDir = path.resolve(getBackupsDir());
  const fullPath = path.resolve(backupsDir, filename);
  if (!fullPath.startsWith(`${backupsDir}${path.sep}`) || !fs.existsSync(fullPath)) {
    throw new Error("ব্যাকআপ ফাইলটি সার্ভারে পাওয়া যায়নি।");
  }

  const health = listServerBackupsAndHealth();
  const target = health.backups.find((b) => b.filename === filename);
  const validBackups = health.backups.filter((b) => b.isValid);
  if (target?.isValid && validBackups.length <= 1) {
    throw new Error("সর্বশেষ বৈধ ব্যাকআপ ফাইলটি মুছে ফেলা যাবে না।");
  }

  fs.unlinkSync(fullPath);
  return { deleted: filename };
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

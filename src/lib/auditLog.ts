import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getDataDir } from "./serverStore";
import { AuditActionType, AuditSeverity } from "./security";

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: AuditActionType;
  severity: AuditSeverity;
  ip: string;
  summary: string;
  details?: Record<string, unknown>;
}

export const MAX_AUDIT_ENTRIES = 500;
const MAX_READ_LIMIT = 200;

export function getAuditLogPath(): string {
  return path.join(getDataDir(), "audit-log.json");
}

function readAllAuditLogs(): AuditLogEntry[] {
  try {
    const filePath = getAuditLogPath();
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as AuditLogEntry[];
  } catch {
    return [];
  }
}

export function readAuditLogs(limit = 50): AuditLogEntry[] {
  const safeLimit = Number.isFinite(limit)
    ? Math.max(1, Math.min(MAX_READ_LIMIT, Math.floor(limit)))
    : 50;
  return readAllAuditLogs().slice(0, safeLimit);
}

export function appendAuditLog(input: {
  action: AuditActionType;
  severity: AuditSeverity;
  ip: string;
  summary: string;
  details?: Record<string, unknown>;
}): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: `AUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    timestamp: new Date().toISOString(),
    action: input.action,
    severity: input.severity,
    ip: input.ip || "local",
    summary: input.summary,
    details: input.details,
  };

  let tmpPath = "";
  try {
    const dir = getDataDir();
    fs.mkdirSync(dir, { recursive: true });
    const existing = readAllAuditLogs();
    const next = [entry, ...existing].slice(0, MAX_AUDIT_ENTRIES);
    const filePath = getAuditLogPath();
    const suffix = `${process.pid}.${crypto.randomBytes(6).toString("hex")}`;
    tmpPath = `${filePath}.${suffix}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch {
    if (tmpPath) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
    }
    // Non-fatal: audit log write error should not crash ledger operations
  }

  return entry;
}

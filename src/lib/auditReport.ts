import type { AuditLogEntry } from "./auditLog";
import type { ServerBackupInfo } from "./serverBackups";

export type AuditSeverityFilter = "all" | "critical" | "warning" | "info";

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  login_success: "সফল লগইন",
  login_failed: "ভুল লগইন",
  login_rate_limited: "লগইন ব্লক (Rate Limit)",
  password_changed: "পাসওয়ার্ড পরিবর্তন",
  job_deleted: "জব ডিলিট",
  transaction_deleted: "লেনদেন ডিলিট",
  part_deleted: "পার্টস ডিলিট",
  ledger_restore: "ব্যাকআপ রিস্টোর",
  backup_created: "স্ন্যাপশট তৈরি",
  backup_restored: "স্ন্যাপশট রিস্টোর",
  backup_deleted: "স্ন্যাপশট ডিলিট",
  sessions_revoked: "সব ডিভাইস লগআউট",
  uploads_pruned: "অরফান ছবি ক্লিনআপ",
};

const SEVERITY_LABELS: Record<string, string> = {
  critical: "জরুরি",
  warning: "সতর্কতা",
  info: "তথ্য",
};

export function getAuditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] || action;
}

export function getAuditSeverityLabel(severity: string): string {
  return SEVERITY_LABELS[severity] || severity;
}

export interface AuditLogSummary {
  total: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
}

export function summarizeAuditLogs(logs: AuditLogEntry[]): AuditLogSummary {
  let criticalCount = 0;
  let warningCount = 0;
  let infoCount = 0;

  for (const entry of logs) {
    if (entry.severity === "critical") criticalCount += 1;
    else if (entry.severity === "warning") warningCount += 1;
    else infoCount += 1;
  }

  return {
    total: logs.length,
    criticalCount,
    warningCount,
    infoCount,
  };
}

export interface AuditFilterOptions {
  severity?: AuditSeverityFilter;
  query?: string;
}

export function filterAuditLogs(
  logs: AuditLogEntry[],
  options: AuditFilterOptions = {}
): AuditLogEntry[] {
  const severity = options.severity ?? "all";
  const q = (options.query ?? "").trim().toLowerCase();

  return logs.filter((entry) => {
    if (severity !== "all" && entry.severity !== severity) {
      return false;
    }
    if (!q) return true;

    const actionLabel = getAuditActionLabel(entry.action).toLowerCase();
    return (
      entry.action.toLowerCase().includes(q) ||
      actionLabel.includes(q) ||
      entry.summary.toLowerCase().includes(q) ||
      entry.ip.toLowerCase().includes(q) ||
      entry.timestamp.toLowerCase().includes(q)
    );
  });
}

function csvSafeCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

/**
 * Builds a UTF-8 BOM Excel/Google Sheets ready CSV for server security audit logs,
 * with formula-injection neutralization on every cell.
 */
export function buildAuditLogCsv(logs: AuditLogEntry[]): string {
  const headers = [
    "সময় (UTC)",
    "গুরুত্ব",
    "অ্যাকশন",
    "অ্যাকশন কোড",
    "বিবরণ",
    "IP",
  ];

  const rows = logs.map((entry) => [
    entry.timestamp.replace("T", " ").slice(0, 19),
    getAuditSeverityLabel(entry.severity),
    getAuditActionLabel(entry.action),
    entry.action,
    entry.summary,
    entry.ip,
  ]);

  const lines = [
    headers.map(csvSafeCell).join(","),
    ...rows.map((row) => row.map(csvSafeCell).join(",")),
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}

export interface ServerSnapshotSummary {
  totalCount: number;
  validCount: number;
  corruptCount: number;
}

export function summarizeServerSnapshots(
  backups: ServerBackupInfo[]
): ServerSnapshotSummary {
  let validCount = 0;
  let corruptCount = 0;

  for (const snap of backups) {
    if (snap.isValid === false) {
      corruptCount += 1;
    } else {
      validCount += 1;
    }
  }

  return {
    totalCount: backups.length,
    validCount,
    corruptCount,
  };
}

/**
 * Mirrors the server-side safeguard: corrupt snapshots can always be removed,
 * while a valid snapshot can only be deleted when at least one other valid backup exists.
 */
export function canDeleteServerSnapshot(
  snap: Pick<ServerBackupInfo, "isValid">,
  validCount: number
): boolean {
  if (snap.isValid === false) return true;
  return validCount > 1;
}

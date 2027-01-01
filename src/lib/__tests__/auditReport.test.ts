import { describe, expect, it } from "vitest";
import type { AuditLogEntry } from "../auditLog";
import type { ServerBackupInfo } from "../serverBackups";
import {
  buildAuditLogCsv,
  canDeleteServerSnapshot,
  filterAuditLogs,
  getAuditActionLabel,
  summarizeAuditLogs,
  summarizeServerSnapshots,
} from "../auditReport";

const SAMPLE_LOGS: AuditLogEntry[] = [
  {
    id: "aud-1",
    timestamp: "2026-12-31T22:10:00.000Z",
    action: "login_success",
    severity: "info",
    ip: "127.0.0.1",
    summary: "Owner login succeeded",
  },
  {
    id: "aud-2",
    timestamp: "2026-12-31T22:15:00.000Z",
    action: "backup_deleted",
    severity: "warning",
    ip: "103.10.20.30",
    summary: "সার্ভার ব্যাকআপ ডিলিট: manual-old.json",
  },
  {
    id: "aud-3",
    timestamp: "2026-12-31T22:20:00.000Z",
    action: "login_rate_limited",
    severity: "critical",
    ip: "198.51.100.7",
    summary: "=HYPERLINK(\"http://evil.example\",\"Click\")",
  },
];

describe("auditReport", () => {
  it("maps backup and security audit actions to Bengali labels", () => {
    expect(getAuditActionLabel("backup_deleted")).toBe("স্ন্যাপশট ডিলিট");
    expect(getAuditActionLabel("backup_created")).toBe("স্ন্যাপশট তৈরি");
    expect(getAuditActionLabel("backup_restored")).toBe("স্ন্যাপশট রিস্টোর");
    expect(getAuditActionLabel("unknown_action")).toBe("unknown_action");
  });

  it("summarizes audit logs by severity", () => {
    const summary = summarizeAuditLogs(SAMPLE_LOGS);
    expect(summary).toEqual({
      total: 3,
      criticalCount: 1,
      warningCount: 1,
      infoCount: 1,
    });
  });

  it("filters audit logs by severity and search query across action, label, summary, and IP", () => {
    expect(filterAuditLogs(SAMPLE_LOGS, { severity: "warning" })).toHaveLength(1);
    expect(filterAuditLogs(SAMPLE_LOGS, { severity: "critical" })[0].id).toBe("aud-3");
    expect(filterAuditLogs(SAMPLE_LOGS, { query: "103.10.20.30" })[0].id).toBe("aud-2");
    expect(filterAuditLogs(SAMPLE_LOGS, { query: "স্ন্যাপশট ডিলিট" })[0].id).toBe("aud-2");
    expect(
      filterAuditLogs(SAMPLE_LOGS, { severity: "info", query: "owner" })
    ).toHaveLength(1);
    expect(
      filterAuditLogs(SAMPLE_LOGS, { severity: "warning", query: "owner" })
    ).toHaveLength(0);
  });

  it("exports UTF-8 BOM CSV and neutralizes formula injection payloads", () => {
    const csv = buildAuditLogCsv(SAMPLE_LOGS);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("সময় (UTC),গুরুত্ব,অ্যাকশন,অ্যাকশন কোড,বিবরণ,IP");
    expect(csv).toContain("স্ন্যাপশট ডিলিট");
    // Formula payload starting with '=' must be prefixed with a single quote
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://evil.example\"\",\"\"Click\"\")\"");
  });

  it("summarizes server snapshots and enforces last-valid-backup deletion guard", () => {
    const singleValidAndOneCorrupt: ServerBackupInfo[] = [
      {
        filename: "manual-1.json",
        sizeBytes: 1024,
        updatedAt: "2026-12-31T22:00:00.000Z",
        jobCount: 10,
        transactionCount: 20,
        partCount: 5,
        isValid: true,
        sha256Short: "a1b2c3d4",
      },
      {
        filename: "corrupt-1.json",
        sizeBytes: 12,
        updatedAt: "2026-12-31T21:00:00.000Z",
        jobCount: 0,
        transactionCount: 0,
        partCount: 0,
        isValid: false,
        sha256Short: "deadbeef",
      },
    ];

    const summary = summarizeServerSnapshots(singleValidAndOneCorrupt);
    expect(summary).toEqual({
      totalCount: 2,
      validCount: 1,
      corruptCount: 1,
    });

    // Cannot delete the last valid backup, but can delete the corrupt backup
    expect(canDeleteServerSnapshot(singleValidAndOneCorrupt[0], summary.validCount)).toBe(false);
    expect(canDeleteServerSnapshot(singleValidAndOneCorrupt[1], summary.validCount)).toBe(true);

    // Once 2 valid backups exist, deleting a valid backup is allowed
    expect(canDeleteServerSnapshot(singleValidAndOneCorrupt[0], 2)).toBe(true);
  });
});

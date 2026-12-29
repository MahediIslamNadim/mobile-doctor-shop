import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createManualServerSnapshot,
  formatByteSize,
  isSafeBackupFilename,
  listServerBackupsAndHealth,
  readServerBackupRaw,
  restoreFromServerBackup,
} from "../serverBackups";
import { readServerStore, writeServerStore } from "../serverStore";

describe("serverBackups engine", () => {
  let tmpDir = "";
  const prevDataDir = process.env.DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "md-backups-test-"));
    process.env.DATA_DIR = tmpDir;
  });

  afterEach(() => {
    if (prevDataDir === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = prevDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("validates safe backup filenames and blocks path traversal", () => {
    expect(isSafeBackupFilename("2026-12-29.json")).toBe(true);
    expect(isSafeBackupFilename("manual-2026-12-29-18-00-00.json")).toBe(true);
    expect(isSafeBackupFilename("../owner-auth.json")).toBe(false);
    expect(isSafeBackupFilename("/etc/passwd.json")).toBe(false);
    expect(isSafeBackupFilename("subdir/backup.json")).toBe(false);
    expect(isSafeBackupFilename("backup.txt")).toBe(false);
    expect(isSafeBackupFilename("")).toBe(false);
  });

  it("formats byte sizes cleanly", () => {
    expect(formatByteSize(0)).toBe("0 B");
    expect(formatByteSize(512)).toBe("512 B");
    expect(formatByteSize(2560)).toBe("2.5 KB");
    expect(formatByteSize(2 * 1024 * 1024)).toBe("2.00 MB");
  });

  it("creates, lists, reads, and restores server snapshots with pre-restore safety backup", () => {
    const initial = readServerStore();
    const initialJobCount = initial.jobs.length;
    expect(initialJobCount).toBeGreaterThan(0);

    const snap = createManualServerSnapshot("test");
    expect(snap.filename.startsWith("test-")).toBe(true);
    expect(snap.jobCount).toBe(initialJobCount);

    const raw = readServerBackupRaw(snap.filename);
    expect(raw).not.toBeNull();

    // Mutate DB to empty jobs
    writeServerStore({
      ...initial,
      jobs: [],
    });
    expect(readServerStore().jobs).toHaveLength(0);

    // Restore from manual snapshot
    const result = restoreFromServerBackup(snap.filename);
    expect(result.restored.jobs).toHaveLength(initialJobCount);
    expect(result.safetySnapshot.startsWith("pre-restore-")).toBe(true);

    const health = listServerBackupsAndHealth();
    expect(health.dbSizeBytes).toBeGreaterThan(0);
    expect(health.backupCount).toBeGreaterThanOrEqual(2);
  });
});

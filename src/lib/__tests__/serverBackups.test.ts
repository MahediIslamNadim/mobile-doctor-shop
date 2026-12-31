import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createManualServerSnapshot,
  deleteServerBackup,
  formatByteSize,
  isSafeBackupFilename,
  listServerBackupsAndHealth,
  readServerBackupRaw,
  restoreFromServerBackup,
} from "../serverBackups";
import { getBackupsDir, readServerStore, writeServerStore } from "../serverStore";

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

  it("creates, lists, reads, and restores server snapshots with checksums and pre-restore safety backup", () => {
    const initial = readServerStore();
    const initialJobCount = initial.jobs.length;
    expect(initialJobCount).toBeGreaterThan(0);

    const snap = createManualServerSnapshot("test");
    expect(snap.filename.startsWith("test-")).toBe(true);
    expect(snap.jobCount).toBe(initialJobCount);
    expect(snap.isValid).toBe(true);
    expect(snap.sha256Short).toHaveLength(8);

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

  it("flags corrupt backups as invalid and refuses to delete the last remaining valid backup", () => {
    readServerStore();
    const snap = createManualServerSnapshot("extra");
    const backupsDir = getBackupsDir();

    // Plant a corrupted JSON snapshot
    fs.writeFileSync(path.join(backupsDir, "corrupt-snap.json"), "{not json", "utf8");
    const health = listServerBackupsAndHealth();
    const corrupt = health.backups.find((b) => b.filename === "corrupt-snap.json");
    expect(corrupt?.isValid).toBe(false);

    // Deleting corrupt snapshot succeeds
    expect(deleteServerBackup("corrupt-snap.json")).toEqual({
      deleted: "corrupt-snap.json",
    });

    // Deleting extra valid snapshot succeeds while daily snapshot remains
    expect(deleteServerBackup(snap.filename)).toEqual({ deleted: snap.filename });

    // Refuses to delete the final remaining valid backup
    const remainingValid = listServerBackupsAndHealth().backups.filter((b) => b.isValid);
    expect(remainingValid).toHaveLength(1);
    expect(() => deleteServerBackup(remainingValid[0].filename)).toThrow();
  });
});

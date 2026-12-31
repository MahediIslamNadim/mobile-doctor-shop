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

  it("blocks symlink escapes inside backups directory", () => {
    readServerStore();
    const secretPath = path.join(tmpDir, "owner-auth.json");
    fs.writeFileSync(secretPath, JSON.stringify({ password_hash: "scrypt$x$y" }), "utf8");

    const symlinkPath = path.join(getBackupsDir(), "leak.json");
    fs.symlinkSync(secretPath, symlinkPath);

    expect(readServerBackupRaw("leak.json")).toBeNull();
    const health = listServerBackupsAndHealth();
    expect(health.backups.some((b) => b.filename === "leak.json")).toBe(false);
    expect(() => restoreFromServerBackup("leak.json")).toThrow();
  });

  it("rejects restoring tampered backup payloads with invalid job fields", () => {
    const initial = readServerStore();
    const tampered = {
      ...initial,
      jobs: [{ ...initial.jobs[0], service_charge: -999 }],
    };
    const badFile = path.join(getBackupsDir(), "tampered.json");
    fs.writeFileSync(badFile, JSON.stringify(tampered), "utf8");

    expect(() => restoreFromServerBackup("tampered.json")).toThrow(
      /ব্যাকআপ ডেটা যাচাই ব্যর্থ হয়েছে/
    );
    // Live DB remains untouched
    expect(readServerStore().jobs[0].service_charge).toBe(
      initial.jobs[0].service_charge
    );
  });

  it("generates unique filenames when multiple snapshots are created within the same second", () => {
    readServerStore();
    const snap1 = createManualServerSnapshot("manual");
    const snap2 = createManualServerSnapshot("manual");
    expect(snap1.filename).not.toBe(snap2.filename);
    expect(readServerBackupRaw(snap1.filename)).not.toBeNull();
    expect(readServerBackupRaw(snap2.filename)).not.toBeNull();
  });

  it("preserves manual/pre-restore snapshots and today's daily snapshot during daily pruning", () => {
    const initial = readServerStore();
    const backupsDir = getBackupsDir();

    // Seed 35 manual snapshots (lexicographically after YYYY-MM-DD.json)
    for (let i = 0; i < 35; i++) {
      const name = `manual-2026-01-${String(i + 1).padStart(2, "0")}.json`;
      fs.writeFileSync(path.join(backupsDir, name), JSON.stringify(initial), "utf8");
    }
    // Seed 32 old daily snapshots
    for (let i = 1; i <= 32; i++) {
      const name = `2025-01-${String(i).padStart(2, "0")}.json`;
      fs.writeFileSync(path.join(backupsDir, name), JSON.stringify(initial), "utf8");
    }

    writeServerStore(initial);

    const files = fs.readdirSync(backupsDir);
    const todayName = `${new Date().toISOString().slice(0, 10)}.json`;
    const dailyFiles = files.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
    const manualFiles = files.filter((f) => f.startsWith("manual-"));

    expect(files.includes(todayName)).toBe(true);
    expect(dailyFiles.length).toBe(30);
    expect(manualFiles.length).toBe(35);
  });
});

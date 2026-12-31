import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDefaultSettings } from "../seed";
import {
  getBackupsDir,
  getDbPath,
  readServerStore,
  recoverFromLatestBackup,
  ServerLedgerState,
  writeFileAtomically,
  writeServerStore,
} from "../serverStore";

describe("serverStore durability and automatic backup recovery", () => {
  let tmpDir: string;
  const originalDataDir = process.env.DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "md-store-test-"));
    process.env.DATA_DIR = tmpDir;
  });

  afterEach(() => {
    if (originalDataDir === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = originalDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("writes and reads ledger atomically without leaving stray .tmp files", () => {
    const state: ServerLedgerState = {
      jobs: [],
      job_events: {},
      transactions: [
        {
          id: "TX-5001",
          date: "2026-12-31",
          type: "income",
          category: "repair",
          amount: 1500,
          description: "Display repair",
        },
      ],
      inventory_parts: [],
      settings: createDefaultSettings(),
    };

    const saved = writeServerStore(state);
    expect(saved.updated_at).toBeTruthy();

    const loaded = readServerStore();
    expect(loaded.transactions).toHaveLength(1);
    expect(loaded.transactions[0].id).toBe("TX-5001");

    const dataFiles = fs.readdirSync(tmpDir);
    expect(dataFiles.some((f) => f.endsWith(".tmp"))).toBe(false);

    const backupFiles = fs.readdirSync(getBackupsDir());
    expect(backupFiles.some((f) => f.endsWith(".json"))).toBe(true);
    expect(backupFiles.some((f) => f.endsWith(".tmp"))).toBe(false);
  });

  it("quarantines corrupted DB and auto-recovers from the newest valid backup snapshot", () => {
    const backupsDir = getBackupsDir();
    fs.mkdirSync(backupsDir, { recursive: true });

    const goodBackup: ServerLedgerState = {
      jobs: [],
      job_events: {},
      transactions: [
        {
          id: "TX-RECOVERED",
          date: "2026-12-30",
          type: "income",
          category: "repair",
          amount: 3200,
          description: "Recovered transaction",
        },
      ],
      inventory_parts: [],
      settings: createDefaultSettings(),
    };

    // Place a valid older backup and a corrupt newer backup
    writeFileAtomically(
      path.join(backupsDir, "2026-12-29.json"),
      JSON.stringify(goodBackup, null, 2)
    );
    writeFileAtomically(
      path.join(backupsDir, "2026-12-30.json"),
      "{broken-json"
    );

    // Corrupt the main DB file
    fs.writeFileSync(getDbPath(), "{corrupted main db", "utf8");

    const recovered = readServerStore();
    expect(recovered.transactions).toHaveLength(1);
    expect(recovered.transactions[0].id).toBe("TX-RECOVERED");

    // Verify the corrupt DB was quarantined instead of silently deleted
    const quarantined = fs
      .readdirSync(tmpDir)
      .filter((f) => f.startsWith("mobile-doctor-db.corrupt-"));
    expect(quarantined).toHaveLength(1);
  });

  it("returns null from recoverFromLatestBackup when no valid backup exists", () => {
    expect(recoverFromLatestBackup()).toBeNull();
  });
});

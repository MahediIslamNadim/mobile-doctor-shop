import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDefaultSettings } from "../seed";
import {
  getBackupsDir,
  getDbPath,
  MAX_DAILY_SNAPSHOTS,
  readServerStore,
  recoverFromLatestBackup,
  ServerLedgerState,
  writeBufferAtomically,
  writeFileAtomically,
  writeServerStore,
} from "../serverStore";

function makeState(txId: string): ServerLedgerState {
  return {
    jobs: [],
    job_events: {},
    transactions: [
      {
        id: txId,
        date: "2026-12-31",
        type: "income",
        category: "repair",
        amount: 1500,
        description: `Tx ${txId}`,
      },
    ],
    inventory_parts: [],
    settings: createDefaultSettings(),
  };
}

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
    const state = makeState("TX-5001");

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

    const goodBackup = makeState("TX-RECOVERED");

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

  it("recovers the most recently modified snapshot even if pre-update-* sorts after YYYY-MM-DD.json", () => {
    const backupsDir = getBackupsDir();
    fs.mkdirSync(backupsDir, { recursive: true });

    const oldPreUpdatePath = path.join(backupsDir, "pre-update-20261201-100000.json");
    const newerDailyPath = path.join(backupsDir, "2027-01-01.json");

    writeFileAtomically(oldPreUpdatePath, JSON.stringify(makeState("TX-OLD-PREUPDATE")));
    writeFileAtomically(newerDailyPath, JSON.stringify(makeState("TX-NEW-DAILY")));

    // Explicitly set older mtime on pre-update-* and newer mtime on daily snapshot
    const oldTime = new Date("2026-12-01T10:00:00.000Z");
    const newTime = new Date("2027-01-01T08:00:00.000Z");
    fs.utimesSync(oldPreUpdatePath, oldTime, oldTime);
    fs.utimesSync(newerDailyPath, newTime, newTime);

    const recovered = recoverFromLatestBackup();
    expect(recovered).not.toBeNull();
    expect(recovered?.transactions[0]?.id).toBe("TX-NEW-DAILY");
  });

  it("prunes only daily YYYY-MM-DD.json snapshots beyond 30 while preserving manual/pre-update backups", () => {
    const backupsDir = getBackupsDir();
    fs.mkdirSync(backupsDir, { recursive: true });

    // Create 32 historical daily snapshots + 2 manual/pre-update snapshots
    for (let i = 1; i <= 32; i++) {
      const day = String(i).padStart(2, "0");
      const month = i <= 28 ? "11" : "12";
      const d = i <= 28 ? day : String(i - 28).padStart(2, "0");
      writeFileAtomically(
        path.join(backupsDir, `2026-${month}-${d}.json`),
        JSON.stringify(makeState(`TX-D-${i}`))
      );
    }
    writeFileAtomically(
      path.join(backupsDir, "manual-2026-11-01T10-00-00-abcd.json"),
      JSON.stringify(makeState("TX-MANUAL"))
    );
    writeFileAtomically(
      path.join(backupsDir, "pre-update-20261101-100000.json"),
      JSON.stringify(makeState("TX-PREUPDATE"))
    );

    // Trigger writeDailySnapshot via writeServerStore
    writeServerStore(makeState("TX-TODAY"));

    const files = fs.readdirSync(backupsDir);
    const dailyFiles = files.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
    expect(dailyFiles.length).toBeLessThanOrEqual(MAX_DAILY_SNAPSHOTS);
    expect(files).toContain("manual-2026-11-01T10-00-00-abcd.json");
    expect(files).toContain("pre-update-20261101-100000.json");
  });

  it("writes binary buffers atomically without leaving stray .tmp files", () => {
    const binPath = path.join(tmpDir, "photo.png");
    const payload = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    writeBufferAtomically(binPath, payload);

    expect(fs.readFileSync(binPath).equals(payload)).toBe(true);
    expect(fs.readdirSync(tmpDir).some((f) => f.endsWith(".tmp"))).toBe(false);
  });

  it("returns null from recoverFromLatestBackup when no valid backup exists", () => {
    expect(recoverFromLatestBackup()).toBeNull();
  });
});

import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  collectReferencedUploads,
  extractLocalUploadFilename,
  inspectUploadsStorage,
  pruneOrphanUploads,
} from "../serverUploads";

const tempDirs: string[] = [];

function createTempUploadsDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "md-uploads-test-"));
  tempDirs.push(dir);
  return dir;
}

function writeTestFile(
  dir: string,
  name: string,
  byteLength: number,
  mtimeMs: number
): string {
  const fullPath = path.join(dir, name);
  fs.writeFileSync(fullPath, Buffer.alloc(byteLength, 0x41));
  const atime = new Date(mtimeMs);
  fs.utimesSync(fullPath, atime, atime);
  return fullPath;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("serverUploads", () => {
  it("extracts only strictly safe local /api/uploads/ filenames", () => {
    expect(
      extractLocalUploadFilename("/api/uploads/phone-1700000000-ab12cd34.jpg")
    ).toBe("phone-1700000000-ab12cd34.jpg");
    expect(extractLocalUploadFilename("  /api/uploads/sample.webp  ")).toBe(
      "sample.webp"
    );
    expect(
      extractLocalUploadFilename("https://example.com/photo.jpg")
    ).toBeNull();
    expect(
      extractLocalUploadFilename("/api/uploads/../../etc/passwd")
    ).toBeNull();
    expect(extractLocalUploadFilename("/api/uploads/evil.svg")).toBeNull();
    expect(extractLocalUploadFilename("")).toBeNull();
    expect(extractLocalUploadFilename(undefined)).toBeNull();
  });

  it("collects referenced upload filenames mapped to job IDs", () => {
    const map = collectReferencedUploads([
      { id: "MD-101", photo_url: "/api/uploads/phone-1.jpg" },
      { id: "MD-102", photo_url: "/api/uploads/phone-1.jpg" },
      { id: "MD-103", photo_url: "https://cdn.example.com/ext.jpg" },
      { id: "MD-104", photo_url: "" },
    ]);

    expect(map.size).toBe(1);
    expect(map.get("phone-1.jpg")).toEqual(["MD-101", "MD-102"]);
  });

  it("inspects referenced, orphan, recent-protected, and missing uploads", () => {
    const dir = createTempUploadsDir();
    const now = Date.UTC(2027, 0, 1, 12, 0, 0);
    const twoHoursAgo = now - 120 * 60_000;
    const tenMinsAgo = now - 10 * 60_000;

    writeTestFile(dir, "phone-active.jpg", 2048, twoHoursAgo);
    writeTestFile(dir, "phone-old-orphan.jpg", 4096, twoHoursAgo);
    writeTestFile(dir, "phone-recent-orphan.png", 1024, tenMinsAgo);
    // Non-image file should be ignored completely
    writeTestFile(dir, "notes.txt", 512, twoHoursAgo);

    const report = inspectUploadsStorage(
      [
        { id: "MD-201", photo_url: "/api/uploads/phone-active.jpg" },
        { id: "MD-202", photo_url: "/api/uploads/phone-missing.webp" },
      ],
      { uploadsDir: dir, nowMs: now, minAgeMinutes: 60 }
    );

    expect(report.uploadsDirExists).toBe(true);
    expect(report.totalFiles).toBe(3);
    expect(report.totalBytes).toBe(2048 + 4096 + 1024);
    expect(report.referencedFiles).toBe(1);
    expect(report.referencedBytes).toBe(2048);
    expect(report.orphanFiles).toBe(2);
    expect(report.orphanBytes).toBe(4096 + 1024);
    expect(report.eligibleOrphanCount).toBe(1);
    expect(report.eligibleOrphanBytes).toBe(4096);
    expect(report.missingReferenced).toEqual([
      { filename: "phone-missing.webp", jobIds: ["MD-202"] },
    ]);
  });

  it("prunes only eligible orphan uploads while preserving active and recent files", () => {
    const dir = createTempUploadsDir();
    const now = Date.UTC(2027, 0, 1, 12, 0, 0);
    const threeHoursAgo = now - 180 * 60_000;
    const fifteenMinsAgo = now - 15 * 60_000;

    const activePath = writeTestFile(dir, "phone-active.jpg", 3000, threeHoursAgo);
    const oldOrphanPath = writeTestFile(
      dir,
      "phone-old-orphan.jpg",
      5000,
      threeHoursAgo
    );
    const recentOrphanPath = writeTestFile(
      dir,
      "phone-recent-orphan.webp",
      1500,
      fifteenMinsAgo
    );
    const ignoredPath = writeTestFile(dir, "README.tmp", 200, threeHoursAgo);

    const result = pruneOrphanUploads(
      [{ id: "MD-301", photo_url: "/api/uploads/phone-active.jpg" }],
      { uploadsDir: dir, nowMs: now, minAgeMinutes: 60 }
    );

    expect(result.deletedFiles).toEqual(["phone-old-orphan.jpg"]);
    expect(result.freedBytes).toBe(5000);
    expect(result.skippedRecentCount).toBe(1);
    expect(result.remainingOrphanCount).toBe(1);

    expect(fs.existsSync(activePath)).toBe(true);
    expect(fs.existsSync(oldOrphanPath)).toBe(false);
    expect(fs.existsSync(recentOrphanPath)).toBe(true);
    expect(fs.existsSync(ignoredPath)).toBe(true);
  });
});

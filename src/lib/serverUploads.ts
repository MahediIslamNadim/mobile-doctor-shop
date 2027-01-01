import fs from "fs";
import path from "path";
import { getUploadsDir } from "./serverStore";
import { RepairJob } from "./types";
import { isSafeUploadFilename, resolveSafeUploadPath } from "./uploadSecurity";

export const DEFAULT_ORPHAN_MIN_AGE_MINUTES = 60;

export interface OrphanUploadInfo {
  filename: string;
  sizeBytes: number;
  updatedAt: string;
  ageMinutes: number;
  eligibleForCleanup: boolean;
}

export interface MissingUploadReference {
  filename: string;
  jobIds: string[];
}

export interface UploadsStorageReport {
  uploadsDirExists: boolean;
  totalFiles: number;
  totalBytes: number;
  referencedFiles: number;
  referencedBytes: number;
  orphanFiles: number;
  orphanBytes: number;
  eligibleOrphanCount: number;
  eligibleOrphanBytes: number;
  minAgeMinutes: number;
  orphans: OrphanUploadInfo[];
  missingReferenced: MissingUploadReference[];
}

export interface PruneOrphansResult {
  deletedFiles: string[];
  freedBytes: number;
  skippedRecentCount: number;
  remainingOrphanCount: number;
}

const LOCAL_UPLOAD_PREFIX = "/api/uploads/";

/**
 * Extracts a strictly validated local upload filename from a job's photo_url.
 * Returns null for empty values, external http(s) URLs, or unsafe paths.
 */
export function extractLocalUploadFilename(
  photoUrl: string | null | undefined
): string | null {
  if (!photoUrl) return null;
  const trimmed = photoUrl.trim();
  if (!trimmed.startsWith(LOCAL_UPLOAD_PREFIX)) {
    return null;
  }
  const filename = trimmed.slice(LOCAL_UPLOAD_PREFIX.length);
  if (!isSafeUploadFilename(filename)) {
    return null;
  }
  return filename;
}

/**
 * Maps every local upload filename currently referenced by repair jobs to its job IDs.
 */
export function collectReferencedUploads(
  jobs: ReadonlyArray<Pick<RepairJob, "id" | "photo_url">>
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const job of jobs) {
    const filename = extractLocalUploadFilename(job.photo_url);
    if (!filename) continue;
    const existing = map.get(filename);
    if (existing) {
      existing.push(job.id);
    } else {
      map.set(filename, [job.id]);
    }
  }
  return map;
}

export interface InspectUploadsOptions {
  uploadsDir?: string;
  nowMs?: number;
  minAgeMinutes?: number;
}

/**
 * Scans `./data/uploads/` and compares disk files against active repair_jobs photo references.
 * Identifies orphan uploads (with a safety grace window for in-progress forms) and missing files.
 */
export function inspectUploadsStorage(
  jobs: ReadonlyArray<Pick<RepairJob, "id" | "photo_url">>,
  options: InspectUploadsOptions = {}
): UploadsStorageReport {
  const uploadsDir = options.uploadsDir ?? getUploadsDir();
  const nowMs = options.nowMs ?? Date.now();
  const minAgeMinutes = Math.max(
    0,
    options.minAgeMinutes ?? DEFAULT_ORPHAN_MIN_AGE_MINUTES
  );

  const referencedMap = collectReferencedUploads(jobs);
  const presentFilenames = new Set<string>();

  let uploadsDirExists = false;
  let totalFiles = 0;
  let totalBytes = 0;
  let referencedFiles = 0;
  let referencedBytes = 0;
  let orphanFiles = 0;
  let orphanBytes = 0;
  let eligibleOrphanCount = 0;
  let eligibleOrphanBytes = 0;
  const orphans: OrphanUploadInfo[] = [];

  if (fs.existsSync(uploadsDir)) {
    uploadsDirExists = true;
    const entries = fs.readdirSync(uploadsDir);
    for (const entry of entries) {
      if (!isSafeUploadFilename(entry)) {
        continue;
      }
      const fullPath = resolveSafeUploadPath(uploadsDir, entry);
      if (!fullPath) continue;

      let stat: fs.Stats;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;

      presentFilenames.add(entry);
      const sizeBytes = stat.size;
      totalFiles += 1;
      totalBytes += sizeBytes;

      if (referencedMap.has(entry)) {
        referencedFiles += 1;
        referencedBytes += sizeBytes;
      } else {
        const ageMs = Math.max(0, nowMs - stat.mtimeMs);
        const ageMinutes = Math.floor(ageMs / 60_000);
        const eligibleForCleanup = ageMinutes >= minAgeMinutes;

        orphanFiles += 1;
        orphanBytes += sizeBytes;
        if (eligibleForCleanup) {
          eligibleOrphanCount += 1;
          eligibleOrphanBytes += sizeBytes;
        }
        orphans.push({
          filename: entry,
          sizeBytes,
          updatedAt: new Date(stat.mtimeMs).toISOString(),
          ageMinutes,
          eligibleForCleanup,
        });
      }
    }
  }

  // Sort orphans newest first for easy inspection in Settings UI
  orphans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const missingReferenced: MissingUploadReference[] = [];
  for (const [filename, jobIds] of referencedMap.entries()) {
    if (!presentFilenames.has(filename)) {
      missingReferenced.push({ filename, jobIds });
    }
  }
  missingReferenced.sort((a, b) => a.filename.localeCompare(b.filename));

  return {
    uploadsDirExists,
    totalFiles,
    totalBytes,
    referencedFiles,
    referencedBytes,
    orphanFiles,
    orphanBytes,
    eligibleOrphanCount,
    eligibleOrphanBytes,
    minAgeMinutes,
    orphans,
    missingReferenced,
  };
}

/**
 * Safely deletes ONLY unreferenced (orphan) image files inside uploadsDir
 * that are older than minAgeMinutes (default 60 minutes) so active JobFormModal uploads are never removed.
 */
export function pruneOrphanUploads(
  jobs: ReadonlyArray<Pick<RepairJob, "id" | "photo_url">>,
  options: InspectUploadsOptions = {}
): PruneOrphansResult {
  const uploadsDir = options.uploadsDir ?? getUploadsDir();
  const report = inspectUploadsStorage(jobs, { ...options, uploadsDir });

  const deletedFiles: string[] = [];
  let freedBytes = 0;
  let skippedRecentCount = 0;

  for (const orphan of report.orphans) {
    if (!orphan.eligibleForCleanup) {
      skippedRecentCount += 1;
      continue;
    }

    const fullPath = resolveSafeUploadPath(uploadsDir, orphan.filename);
    if (!fullPath) continue;

    // Double-check containment with path.basename before unlinking
    if (path.basename(fullPath) !== orphan.filename) continue;

    try {
      fs.unlinkSync(fullPath);
      deletedFiles.push(orphan.filename);
      freedBytes += orphan.sizeBytes;
    } catch {
      // Ignore ENOENT if already removed concurrently
    }
  }

  return {
    deletedFiles,
    freedBytes,
    skippedRecentCount,
    remainingOrphanCount: Math.max(0, report.orphanFiles - deletedFiles.length),
  };
}

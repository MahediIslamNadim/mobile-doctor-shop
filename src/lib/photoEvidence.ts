import { RepairJob } from "./types";

/**
 * Validates and normalizes a job's damage-proof photo URL.
 * Allows only local VPS uploads (`/api/uploads/...`) or explicit `http(s)://` URLs.
 * Blocks `javascript:`, `data:`, protocol-relative `//`, and malformed URLs.
 */
export function sanitizePhotoUrl(raw?: string | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/api/uploads/")) {
    const filename = trimmed.slice("/api/uploads/".length);
    if (
      !filename ||
      filename.includes("..") ||
      filename.includes("/") ||
      filename.includes("\\")
    ) {
      return null;
    }
    return trimmed;
  }

  if (trimmed.startsWith("//")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isLocalUploadUrl(url: string): boolean {
  return url.startsWith("/api/uploads/");
}

export function countJobsWithPhotoEvidence(jobs: RepairJob[]): number {
  let count = 0;
  for (const job of jobs) {
    if (sanitizePhotoUrl(job.photo_url)) {
      count += 1;
    }
  }
  return count;
}

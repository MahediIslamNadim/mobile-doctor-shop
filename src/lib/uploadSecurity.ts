import path from "path";

export interface DetectedImageFormat {
  ext: ".jpg" | ".png" | ".webp";
  mime: "image/jpeg" | "image/png" | "image/webp";
}

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

/**
 * Inspects actual binary magic bytes to verify JPEG, PNG, or WebP images.
 * Prevents spoofed Content-Type headers from uploading HTML/SVG/script payloads.
 */
export function detectImageFormatFromBytes(
  bytes: Uint8Array
): DetectedImageFormat | null {
  if (!bytes || bytes.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: ".jpg", mime: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: ".png", mime: "image/png" };
  }

  // WebP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: ".webp", mime: "image/webp" };
  }

  return null;
}

/**
 * Strictly validates an upload filename against path traversal and non-image extensions.
 */
export function isSafeUploadFilename(filename: string): boolean {
  if (!filename || filename.length > 180) {
    return false;
  }
  if (
    filename.includes("..") ||
    filename.includes("/") ||
    filename.includes("\\") ||
    filename.includes("\0")
  ) {
    return false;
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(filename)) {
    return false;
  }
  const ext = path.extname(filename).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

/**
 * Resolves a filename inside uploadsDir and guarantees canonical path containment.
 */
export function resolveSafeUploadPath(
  uploadsDir: string,
  filename: string
): string | null {
  if (!isSafeUploadFilename(filename)) {
    return null;
  }
  const root = path.resolve(uploadsDir);
  const candidate = path.resolve(root, filename);
  if (candidate === root || !candidate.startsWith(`${root}${path.sep}`)) {
    return null;
  }
  return candidate;
}

/**
 * Builds a deterministic weak HTTP ETag from file size and modification time
 * so browsers can revalidate cached damage-proof photos with 304 Not Modified.
 */
export function buildUploadEtag(sizeBytes: number, mtimeMs: number): string {
  const safeSize = Math.max(0, Math.floor(sizeBytes));
  const safeMtime = Math.max(0, Math.floor(mtimeMs));
  return `W/"${safeSize.toString(16)}-${safeMtime.toString(16)}"`;
}

/**
 * Evaluates an HTTP If-None-Match header against the current ETag using RFC 9110 weak comparison.
 */
export function isEtagMatch(
  ifNoneMatchHeader: string | null | undefined,
  currentEtag: string
): boolean {
  if (!ifNoneMatchHeader || !currentEtag) {
    return false;
  }
  const normalize = (tag: string) => tag.trim().replace(/^W\//, "");
  const expected = normalize(currentEtag);
  if (!expected) return false;

  for (const part of ifNoneMatchHeader.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed === "*" || normalize(trimmed) === expected) {
      return true;
    }
  }
  return false;
}

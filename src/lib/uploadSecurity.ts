import path from "path";

export interface DetectedImageFormat {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: ".jpg" | ".png" | ".webp";
}

export const UPLOAD_EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

/**
 * Inspect actual binary magic bytes to verify an uploaded file is a genuine
 * JPEG, PNG, or WEBP image (rather than trusting client-supplied Content-Type).
 */
export function detectImageFormat(
  bytes: Uint8Array
): DetectedImageFormat | null {
  if (!bytes || bytes.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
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
    return { mime: "image/png", ext: ".png" };
  }

  // WEBP: "RIFF" (0..3) + 4-byte size + "WEBP" (8..11)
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
    return { mime: "image/webp", ext: ".webp" };
  }

  return null;
}

/**
 * Validate an upload filename and resolve it strictly inside *uploadsDir*.
 * Rejects path traversal (".."), dotfiles, path separators, and non-image extensions.
 */
export function resolveSafeUploadPath(
  uploadsDir: string,
  filename: string
): { fullPath: string; contentType: string } | null {
  if (
    !filename ||
    filename.includes("..") ||
    filename.includes("/") ||
    filename.includes("\\") ||
    !SAFE_FILENAME_RE.test(filename)
  ) {
    return null;
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = UPLOAD_EXT_TO_MIME[ext];
  if (!contentType) {
    return null;
  }

  const root = path.resolve(uploadsDir);
  const fullPath = path.resolve(root, filename);
  if (!fullPath.startsWith(root + path.sep)) {
    return null;
  }

  return { fullPath, contentType };
}

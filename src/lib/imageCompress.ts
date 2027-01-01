/**
 * Client-side image resize & JPEG compression helper.
 * Shrinks large phone camera photos (e.g. 4–12 MB) to ~150–350 KB JPEG
 * before uploading to /api/uploads so uploads stay fast and never hit
 * Nginx/server body-size limits.
 */

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;
const DIRECT_PASSTHROUGH_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export async function compressImageForUpload(file: File): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  // Small already-supported images (< 600 KB) can upload directly without re-encoding
  const lowerType = (file.type || "").toLowerCase();
  if (DIRECT_PASSTHROUGH_TYPES.has(lowerType) && file.size > 0 && file.size <= 600 * 1024) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return file;

    const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    // White background so transparent PNGs convert cleanly to JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY)
    );
    if (!blob || blob.size <= 0) return file;

    // Keep original if it was already supported and smaller than the re-encoded JPEG
    if (DIRECT_PASSTHROUGH_TYPES.has(lowerType) && blob.size >= file.size) {
      return file;
    }

    const baseName = (file.name || "photo").replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

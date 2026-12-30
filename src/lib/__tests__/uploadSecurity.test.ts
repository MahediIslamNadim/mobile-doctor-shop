import path from "path";
import { describe, expect, it } from "vitest";
import { detectImageFormat, resolveSafeUploadPath } from "../uploadSecurity";

describe("detectImageFormat", () => {
  it("recognizes valid JPEG, PNG, and WEBP magic bytes", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);

    expect(detectImageFormat(jpeg)).toEqual({ mime: "image/jpeg", ext: ".jpg" });
    expect(detectImageFormat(png)).toEqual({ mime: "image/png", ext: ".png" });
    expect(detectImageFormat(webp)).toEqual({ mime: "image/webp", ext: ".webp" });
  });

  it("rejects spoofed HTML/SVG, empty, and truncated payloads", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    expect(detectImageFormat(html)).toBeNull();
    expect(detectImageFormat(svg)).toBeNull();
    expect(detectImageFormat(new Uint8Array())).toBeNull();
    expect(detectImageFormat(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });
});

describe("resolveSafeUploadPath", () => {
  const uploadsDir = "/var/app/data/uploads";

  it("resolves valid image filenames strictly inside uploadsDir", () => {
    const res = resolveSafeUploadPath(uploadsDir, "phone-1700000-ab12cd34.jpg");
    expect(res).toEqual({
      fullPath: path.resolve(uploadsDir, "phone-1700000-ab12cd34.jpg"),
      contentType: "image/jpeg",
    });
  });

  it("rejects path traversal, dotfiles, and non-image extensions", () => {
    expect(resolveSafeUploadPath(uploadsDir, "..")).toBeNull();
    expect(resolveSafeUploadPath(uploadsDir, "../owner-auth.json")).toBeNull();
    expect(resolveSafeUploadPath(uploadsDir, "foo..bar.jpg")).toBeNull();
    expect(resolveSafeUploadPath(uploadsDir, ".env")).toBeNull();
    expect(resolveSafeUploadPath(uploadsDir, "script.html")).toBeNull();
    expect(resolveSafeUploadPath(uploadsDir, "nested/photo.png")).toBeNull();
  });
});

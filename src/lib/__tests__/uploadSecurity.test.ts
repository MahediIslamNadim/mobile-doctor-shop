import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildInventoryCsv,
  buildJobsCsv,
  buildTransactionsCsv,
  escapeCsvCell,
} from "../backup";
import {
  buildUploadEtag,
  detectImageFormatFromBytes,
  isEtagMatch,
  isSafeUploadFilename,
  resolveSafeUploadPath,
} from "../uploadSecurity";
import { CashTransaction, InventoryPart, RepairJob } from "../types";

describe("uploadSecurity", () => {
  it("detects valid JPEG, PNG, and WebP magic bytes", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);

    expect(detectImageFormatFromBytes(jpeg)).toEqual({
      ext: ".jpg",
      mime: "image/jpeg",
    });
    expect(detectImageFormatFromBytes(png)).toEqual({
      ext: ".png",
      mime: "image/png",
    });
    expect(detectImageFormatFromBytes(webp)).toEqual({
      ext: ".webp",
      mime: "image/webp",
    });
  });

  it("rejects spoofed HTML, SVG, text, or truncated payloads", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    const shortBuf = new Uint8Array([0xff, 0xd8, 0xff]);

    expect(detectImageFormatFromBytes(html)).toBeNull();
    expect(detectImageFormatFromBytes(svg)).toBeNull();
    expect(detectImageFormatFromBytes(shortBuf)).toBeNull();
  });

  it("validates upload filenames and blocks path traversal or disallowed extensions", () => {
    expect(isSafeUploadFilename("phone-1700000-ab12cd34.jpg")).toBe(true);
    expect(isSafeUploadFilename("receipt_01.webp")).toBe(true);

    expect(isSafeUploadFilename("..")).toBe(false);
    expect(isSafeUploadFilename("../secret.jpg")).toBe(false);
    expect(isSafeUploadFilename("sub/phone.png")).toBe(false);
    expect(isSafeUploadFilename("phone..jpg")).toBe(false);
    expect(isSafeUploadFilename("payload.svg")).toBe(false);
    expect(isSafeUploadFilename("payload.html")).toBe(false);
    expect(isSafeUploadFilename("bad\0.png")).toBe(false);
  });

  it("resolves safe upload paths strictly inside uploadsDir", () => {
    const root = "/opt/mobile-doctor-shop/data/uploads";
    const resolved = resolveSafeUploadPath(root, "phone-1234-abcd.png");
    expect(resolved).toBe(path.resolve(root, "phone-1234-abcd.png"));
    expect(resolveSafeUploadPath(root, "../mobile-doctor-db.json")).toBeNull();
    expect(resolveSafeUploadPath(root, "..")).toBeNull();
  });

  it("builds deterministic weak ETags and evaluates If-None-Match headers", () => {
    const etag = buildUploadEtag(4096, 1735689600000);
    expect(etag).toBe(`W/"${(4096).toString(16)}-${(1735689600000).toString(16)}"`);

    expect(isEtagMatch(etag, etag)).toBe(true);
    expect(isEtagMatch(etag.replace(/^W\//, ""), etag)).toBe(true);
    expect(isEtagMatch(`"other", ${etag}`, etag)).toBe(true);
    expect(isEtagMatch("*", etag)).toBe(true);
    expect(isEtagMatch(`W/"1-2"`, etag)).toBe(false);
    expect(isEtagMatch(null, etag)).toBe(false);
    expect(isEtagMatch("", etag)).toBe(false);
  });
});

describe("backup CSV formula-injection hardening", () => {
  it("neutralizes formula prefixes on string cells while preserving numeric values", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-10+20")).toBe("'-10+20");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell(-250)).toBe("-250");
    expect(escapeCsvCell(1200)).toBe("1200");
  });

  it("sanitizes malicious text fields in Jobs, Transactions, and Inventory CSV exports", () => {
    const job: RepairJob = {
      id: "MD-9999",
      created_at: "2026-12-31T10:00:00.000Z",
      delivered_at: null,
      customer_name: "=HYPERLINK(\"http://evil.test\",\"Click\")",
      customer_phone: "01711000000",
      customer_type: "Retail",
      device_model: "Redmi Note 12",
      problem: "+Display broken",
      imei: "",
      seal_code: "MD-9999",
      device_color_mark: "",
      photo_url: "",
      status: "Pending",
      service_charge: 2000,
      parts_cost: 1200,
      paid_amount: 1000,
      due_amount: 1000,
      net_profit: 800,
      warranty_days: 7,
      warranty_expires_at: null,
      warranty_condition: "Standard",
      notes: "@check",
    };

    const tx: CashTransaction = {
      id: "TX-9999",
      date: "2026-12-31",
      type: "expense",
      category: "parts",
      amount: 1200,
      description: "=SUM(A1:A9)",
    };

    const part: InventoryPart = {
      id: "PT-9999",
      part_name: "+OLED Display",
      category: "display",
      model_compatibility: "Redmi Note 12",
      qty_in_stock: 3,
      unit_buy_price: 1200,
      low_stock_threshold: 2,
      notes: "@supplier",
      updated_at: "2026-12-31T10:00:00.000Z",
    };

    expect(buildJobsCsv([job])).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);
    expect(buildJobsCsv([job])).toContain("'+Display broken");
    expect(buildTransactionsCsv([tx])).toContain("'=SUM(A1:A9)");
    expect(buildInventoryCsv([part])).toContain("'+OLED Display");
  });
});

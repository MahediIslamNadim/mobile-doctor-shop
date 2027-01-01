import { describe, expect, it } from "vitest";
import { buildHealthPayload, shouldCachePath } from "../pwaHealth";

describe("pwaHealth helpers", () => {
  it("never caches /api/* paths and allows static shell assets", () => {
    expect(shouldCachePath("/api/ledger")).toBe(false);
    expect(shouldCachePath("/api/auth/login")).toBe(false);
    expect(shouldCachePath("/api/backups")).toBe(false);
    expect(shouldCachePath("/api/health")).toBe(false);

    expect(shouldCachePath("/")).toBe(true);
    expect(shouldCachePath("/manifest.json")).toBe(true);
    expect(shouldCachePath("/favicon.svg")).toBe(true);
    expect(shouldCachePath("/_next/static/chunks/main.js")).toBe(true);
    expect(shouldCachePath("/unknown-route")).toBe(false);
  });

  it("builds accurate health check payloads for ok and degraded states", () => {
    const ok = buildHealthPayload(true, 123.9, "2026-12-29T13:00:00.000Z");
    expect(ok).toEqual({
      status: "ok",
      app: "mobile-doctor-shop",
      dbReadable: true,
      dbWritable: true,
      uptimeSeconds: 123,
      timestamp: "2026-12-29T13:00:00.000Z",
    });

    const degraded = buildHealthPayload(false, -5, "2026-12-29T13:00:00.000Z");
    expect(degraded.status).toBe("degraded");
    expect(degraded.dbReadable).toBe(false);
    expect(degraded.dbWritable).toBe(false);
    expect(degraded.uptimeSeconds).toBe(0);
  });

  it("marks health as degraded when database is readable but not writable (EACCES guard)", () => {
    const readOnly = buildHealthPayload(
      true,
      45,
      "2027-01-02T02:00:00.000Z",
      false
    );
    expect(readOnly.status).toBe("degraded");
    expect(readOnly.dbReadable).toBe(true);
    expect(readOnly.dbWritable).toBe(false);
  });
});

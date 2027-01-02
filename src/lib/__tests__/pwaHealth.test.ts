import { describe, expect, it } from "vitest";
import {
  VPS_DIAGNOSTICS_CMD,
  VPS_PERMISSION_FIX_CMD,
  buildHealthPayload,
  formatUptimeBn,
  shouldCachePath,
  summarizeHealthDiagnostics,
} from "../pwaHealth";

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

  it("formats uptime seconds into compact Bengali durations", () => {
    expect(formatUptimeBn(-10)).toBe("0 সে.");
    expect(formatUptimeBn(42)).toBe("42 সে.");
    expect(formatUptimeBn(125)).toBe("2 মি. 5 সে.");
    expect(formatUptimeBn(3665)).toBe("1 ঘণ্টা 1 মি.");
    expect(formatUptimeBn(90061)).toBe("1 দিন 1 ঘণ্টা 1 মি.");
  });

  it("summarizes /api/health diagnostics across healthy, EACCES, degraded, and unreachable states", () => {
    const healthy = summarizeHealthDiagnostics(
      buildHealthPayload(true, 7260, "2027-01-02T02:00:00.000Z", true),
      200,
      null
    );
    expect(healthy.severity).toBe("healthy");
    expect(healthy.fixCommand).toBeNull();
    expect(healthy.uptimeLabelBn).toBe("2 ঘণ্টা 1 মি.");

    const permErr = summarizeHealthDiagnostics(
      buildHealthPayload(true, 180, "2027-01-02T02:00:00.000Z", false),
      503,
      null
    );
    expect(permErr.severity).toBe("permission_error");
    expect(permErr.fixCommand).toBe(VPS_PERMISSION_FIX_CMD);

    const degraded = summarizeHealthDiagnostics(
      buildHealthPayload(false, 60, "2027-01-02T02:00:00.000Z", false),
      503,
      null
    );
    expect(degraded.severity).toBe("degraded");
    expect(degraded.fixCommand).toBe(VPS_DIAGNOSTICS_CMD);

    const offline = summarizeHealthDiagnostics(null, null, "Network offline");
    expect(offline.severity).toBe("unreachable");
    expect(offline.fixCommand).toBe(VPS_DIAGNOSTICS_CMD);
    expect(offline.uptimeLabelBn).toBe("—");
  });
});

export interface HealthCheckPayload {
  status: "ok" | "degraded";
  app: "mobile-doctor-shop";
  dbReadable: boolean;
  uptimeSeconds: number;
  timestamp: string;
}

/**
 * Pure policy check mirrored by public/sw.js:
 * Never cache /api/* routes (to avoid leaking authenticated or stale ledger data).
 */
export function shouldCachePath(pathname: string): boolean {
  if (!pathname || typeof pathname !== "string") return false;
  if (pathname.startsWith("/api/")) return false;
  if (pathname === "/" || pathname === "/manifest.json" || pathname === "/favicon.svg") {
    return true;
  }
  return pathname.startsWith("/_next/static/");
}

export function buildHealthPayload(
  dbReadable: boolean,
  uptimeSeconds: number,
  nowIso: string = new Date().toISOString()
): HealthCheckPayload {
  return {
    status: dbReadable ? "ok" : "degraded",
    app: "mobile-doctor-shop",
    dbReadable,
    uptimeSeconds: Math.max(0, Math.floor(uptimeSeconds)),
    timestamp: nowIso,
  };
}

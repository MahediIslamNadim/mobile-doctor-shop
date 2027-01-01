/**
 * Same-Origin (CSRF) and request payload-size guards for cookie-authenticated
 * mutating API endpoints behind direct Node or Nginx/Caddy reverse proxies.
 */

export const MAX_LEDGER_BODY_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_UPLOAD_BODY_BYTES = 11 * 1024 * 1024; // 11 MB (10 MB image + multipart overhead)
export const MAX_AUTH_BODY_BYTES = 8 * 1024; // 8 KB (auth JSON payloads)

export type OriginCheckResult =
  | { ok: true }
  | { ok: false; reason: string };

function normalizeHost(rawHost: string): string {
  const trimmed = rawHost.trim().toLowerCase();
  if (!trimmed) return "";
  // Strip default HTTP/HTTPS ports for consistent comparison
  if (trimmed.endsWith(":80")) return trimmed.slice(0, -3);
  if (trimmed.endsWith(":443")) return trimmed.slice(0, -4);
  return trimmed;
}

function extractUrlHost(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return normalizeHost(parsed.host);
  } catch {
    return null;
  }
}

/**
 * Verifies that browser-originated mutating requests (POST/PUT/DELETE) come
 * from the same host as the app. Supports Nginx/Caddy `X-Forwarded-Host`.
 * Non-browser callers that omit Origin/Referer/Sec-Fetch-Site are allowed.
 */
export function verifySameOrigin(headers: Headers): OriginCheckResult {
  const secFetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return { ok: false, reason: "Cross-site request blocked" };
  }

  const origin = headers.get("origin")?.trim();
  const referer = headers.get("referer")?.trim();

  // If neither Origin nor Referer is present (e.g. local CLI/curl), allow
  if (!origin && !referer) {
    return { ok: true };
  }

  const forwardedHost = headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const hostHeader = headers.get("host")?.trim();
  const expectedHost = normalizeHost(forwardedHost || hostHeader || "");

  if (!expectedHost) {
    return { ok: true };
  }

  const sourceHeader = origin || referer || "";
  const sourceHost = extractUrlHost(sourceHeader);
  if (!sourceHost) {
    return { ok: false, reason: "Invalid request origin" };
  }

  if (sourceHost !== expectedHost) {
    return { ok: false, reason: "Origin host mismatch" };
  }

  return { ok: true };
}

function formatByteLimit(maxBytes: number): string {
  if (maxBytes >= 1024 * 1024) {
    return `${Math.round(maxBytes / (1024 * 1024))} MB`;
  }
  if (maxBytes >= 1024) {
    return `${Math.round(maxBytes / 1024)} KB`;
  }
  return `${Math.max(0, Math.round(maxBytes))} B`;
}

/**
 * Rejects requests whose Content-Length header exceeds `maxBytes` before
 * buffering the body into memory.
 */
export function checkContentLengthLimit(
  headers: Headers,
  maxBytes: number
): OriginCheckResult {
  const raw = headers.get("content-length")?.trim();
  if (!raw) return { ok: true };
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { ok: false, reason: "Invalid Content-Length header" };
  }
  if (parsed > maxBytes) {
    return {
      ok: false,
      reason: `Payload exceeds maximum allowed size (${formatByteLimit(
        maxBytes
      )})`,
    };
  }
  return { ok: true };
}

export const LEDGER_EXPECTED_UPDATED_AT_HEADER = "X-Ledger-Expected-Updated-At";

export interface LedgerSaveResponseBody {
  ok?: boolean;
  updated_at?: string;
  server_updated_at?: string;
  error?: string;
}

export type LedgerSaveOutcome =
  | { kind: "synced"; updatedAt: string | null }
  | { kind: "unauthorized" }
  | { kind: "conflict"; serverUpdatedAt: string | null; message: string }
  | { kind: "error"; message: string };

/**
 * Builds request headers for `PUT /api/ledger`, attaching the optimistic
 * concurrency version header unless a forced overwrite is explicitly requested.
 */
export function buildLedgerSaveHeaders(
  expectedUpdatedAt: string | null | undefined,
  force = false
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const trimmed = (expectedUpdatedAt || "").trim();
  if (!force && trimmed) {
    headers[LEDGER_EXPECTED_UPDATED_AT_HEADER] = trimmed;
  }
  return headers;
}

/**
 * Classifies `PUT /api/ledger` HTTP status + parsed JSON body into a deterministic
 * client sync outcome.
 */
export function classifyLedgerSaveResponse(
  status: number,
  body: LedgerSaveResponseBody | null | undefined
): LedgerSaveOutcome {
  if (status === 401) {
    return { kind: "unauthorized" };
  }
  if (status === 409) {
    return {
      kind: "conflict",
      serverUpdatedAt:
        typeof body?.server_updated_at === "string"
          ? body.server_updated_at
          : null,
      message:
        body?.error ||
        "অন্য একটি ট্যাব বা ডিভাইস থেকে ইতিমধ্যে নতুন ডাটা সেভ হয়েছে।",
    };
  }
  if (status >= 200 && status < 300) {
    return {
      kind: "synced",
      updatedAt:
        typeof body?.updated_at === "string" ? body.updated_at : null,
    };
  }
  return {
    kind: "error",
    message: body?.error || "সার্ভারে ডাটা সেভ করা যায়নি।",
  };
}

import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import {
  checkContentLengthLimit,
  MAX_LEDGER_BODY_BYTES,
  verifySameOrigin,
} from "@/lib/requestOrigin";
import {
  detectSensitiveLedgerChanges,
  extractClientIp,
  validateLedgerPayload,
} from "@/lib/security";
import { isRequestAuthenticated } from "@/lib/serverAuth";
import {
  readServerStore,
  ServerLedgerState,
  writeServerStore,
} from "@/lib/serverStore";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(readServerStore(), {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function PUT(req: NextRequest) {
  const originCheck = verifySameOrigin(req.headers);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: "অননুমোদিত উৎস থেকে রিকোয়েস্ট ব্লক করা হয়েছে।" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sizeCheck = checkContentLengthLimit(req.headers, MAX_LEDGER_BODY_BYTES);
  if (!sizeCheck.ok) {
    return NextResponse.json(
      { error: sizeCheck.reason },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await req.json()) as unknown;
    const validation = validateLedgerPayload(body);
    if (!validation.ok) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const prev = readServerStore();

    // Optional optimistic concurrency guard for multi-tab safety (fully backward-compatible)
    const expectedUpdatedAt = req.headers.get("x-ledger-expected-updated-at")?.trim();
    if (
      expectedUpdatedAt &&
      prev.updated_at &&
      expectedUpdatedAt !== prev.updated_at
    ) {
      return NextResponse.json(
        {
          error:
            "অন্য একটি ট্যাব বা ডিভাইস থেকে ইতিমধ্যে নতুন ডাটা সেভ হয়েছে। পেজ রিলোড করে আবার চেষ্টা করুন।",
          server_updated_at: prev.updated_at,
        },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }

    const nextState = body as ServerLedgerState;
    const auditEvents = detectSensitiveLedgerChanges(prev, nextState);

    const saved = writeServerStore(nextState);

    if (auditEvents.length > 0) {
      const ip = extractClientIp(req.headers);
      for (const ev of auditEvents) {
        appendAuditLog({
          action: ev.action,
          severity: ev.severity,
          ip,
          summary: ev.summary,
          details: ev.details,
        });
      }
    }

    return NextResponse.json(
      { ok: true, updated_at: saved.updated_at },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to save ledger" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

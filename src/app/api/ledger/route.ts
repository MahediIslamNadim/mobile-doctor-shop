import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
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
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(readServerStore());
}

export async function PUT(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as unknown;
    const validation = validateLedgerPayload(body);
    if (!validation.ok) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400 }
      );
    }

    const prev = readServerStore();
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

    return NextResponse.json({ ok: true, updated_at: saved.updated_at });
  } catch {
    return NextResponse.json(
      { error: "Failed to save ledger" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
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
    const body = (await req.json()) as Partial<ServerLedgerState>;
    if (!Array.isArray(body.jobs) || !Array.isArray(body.transactions)) {
      return NextResponse.json(
        { error: "Invalid ledger payload" },
        { status: 400 }
      );
    }
    const saved = writeServerStore(body as ServerLedgerState);
    return NextResponse.json({ ok: true, updated_at: saved.updated_at });
  } catch {
    return NextResponse.json(
      { error: "Failed to save ledger" },
      { status: 500 }
    );
  }
}

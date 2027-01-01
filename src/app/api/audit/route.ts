import { NextRequest, NextResponse } from "next/server";
import { readAuditLogs } from "@/lib/auditLog";
import { isRequestAuthenticated } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const limitParam = req.nextUrl.searchParams.get("limit");
  const parsedLimit = limitParam ? Number(limitParam) : 50;
  const safeLimit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(500, Math.floor(parsedLimit))
      : 50;
  const logs = readAuditLogs(safeLimit);

  return NextResponse.json(
    { ok: true, logs },
    { headers: { "Cache-Control": "no-store" } }
  );
}

import { NextRequest, NextResponse } from "next/server";
import { readAuditLogs } from "@/lib/auditLog";
import { isRequestAuthenticated } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limitParam = req.nextUrl.searchParams.get("limit");
  const limit = limitParam ? Number(limitParam) || 50 : 50;
  const logs = readAuditLogs(limit);

  return NextResponse.json({ ok: true, logs });
}

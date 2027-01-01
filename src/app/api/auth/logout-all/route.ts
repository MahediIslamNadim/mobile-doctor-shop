import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import { verifySameOrigin } from "@/lib/requestOrigin";
import { extractClientIp } from "@/lib/security";
import {
  getSessionCookieOptions,
  isRequestAuthenticated,
  revokeAllOwnerSessions,
  SESSION_COOKIE_NAME,
} from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const originCheck = verifySameOrigin(req.headers);
  if (!originCheck.ok) {
    return NextResponse.json(
      { ok: false, error: "অননুমোদিত উৎস থেকে রিকোয়েস্ট ব্লক করা হয়েছে।" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = extractClientIp(req.headers);

  try {
    const nextVersion = revokeAllOwnerSessions();
    appendAuditLog({
      action: "sessions_revoked",
      severity: "critical",
      ip,
      summary: `সব ডিভাইস ও ব্রাউজারের সেশন বাতিল করা হয়েছে (session v${nextVersion})`,
      details: { sessionVersion: nextVersion },
    });

    const res = NextResponse.json(
      {
        ok: true,
        sessionVersion: nextVersion,
        message: "সব ডিভাইস থেকে সাইন-আউট সম্পন্ন হয়েছে।",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(0));
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "সব ডিভাইস থেকে সাইন-আউট করা যায়নি।" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

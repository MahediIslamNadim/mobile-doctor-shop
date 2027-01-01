import { NextRequest, NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/requestOrigin";
import {
  getSessionCookieOptions,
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

  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(0));
  return res;
}

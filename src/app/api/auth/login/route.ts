import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import {
  checkContentLengthLimit,
  MAX_AUTH_BODY_BYTES,
  verifySameOrigin,
} from "@/lib/requestOrigin";
import { extractClientIp, globalLoginRateLimiter } from "@/lib/security";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  verifyOwnerPassword,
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

  const sizeCheck = checkContentLengthLimit(req.headers, MAX_AUTH_BODY_BYTES);
  if (!sizeCheck.ok) {
    return NextResponse.json(
      { ok: false, error: "লগইন রিকোয়েস্টের সাইজ সীমার বাইরে।" },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = extractClientIp(req.headers);

  const preCheck = globalLoginRateLimiter.check(ip);
  if (!preCheck.allowed) {
    appendAuditLog({
      action: "login_rate_limited",
      severity: "critical",
      ip,
      summary: `অতিরিক্ত ভুল লগইন চেষ্টার কারণে সাময়িকভাবে ব্লক (${preCheck.retryAfterSeconds} সেকেন্ড)`,
    });
    return NextResponse.json(
      {
        ok: false,
        error: `অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। অনুগ্রহ করে ${Math.ceil(
          preCheck.retryAfterSeconds / 60
        )} মিনিট পর আবার চেষ্টা করুন।`,
        retryAfterSeconds: preCheck.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(preCheck.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  try {
    const body = (await req.json()) as { password?: unknown };
    const password = typeof body.password === "string" ? body.password : "";

    if (!verifyOwnerPassword(password)) {
      const afterFail = globalLoginRateLimiter.recordFailure(ip);
      appendAuditLog({
        action: "login_failed",
        severity: afterFail.allowed ? "warning" : "critical",
        ip,
        summary: afterFail.allowed
          ? `ভুল পাসওয়ার্ডে লগইন চেষ্টা (বাকি চেষ্টা: ${afterFail.remainingAttempts})`
          : `ভুল পাসওয়ার্ড সীমা অতিক্রম — আইপি ১৫ মিনিটের জন্য ব্লক`,
      });
      const headers: Record<string, string> = {
        "Cache-Control": "no-store",
      };
      if (!afterFail.allowed && afterFail.retryAfterSeconds > 0) {
        headers["Retry-After"] = String(afterFail.retryAfterSeconds);
      }
      return NextResponse.json(
        {
          ok: false,
          error: afterFail.allowed
            ? `ভুল পাসওয়ার্ড। বাকি চেষ্টা: ${afterFail.remainingAttempts} বার।`
            : "অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।",
        },
        { status: afterFail.allowed ? 401 : 429, headers }
      );
    }

    globalLoginRateLimiter.reset(ip);
    appendAuditLog({
      action: "login_success",
      severity: "info",
      ip,
      summary: "মালিক অ্যাকাউন্টে সফল লগইন",
    });

    const token = createSessionToken();
    const res = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "লগইন রিকোয়েস্ট পড়া যায়নি।" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

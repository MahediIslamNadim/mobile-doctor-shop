import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import {
  checkContentLengthLimit,
  MAX_AUTH_BODY_BYTES,
  verifySameOrigin,
} from "@/lib/requestOrigin";
import {
  extractClientIp,
  globalPasswordChangeRateLimiter,
  validateNewPassword,
} from "@/lib/security";
import {
  createSessionToken,
  getSessionCookieOptions,
  isPasswordConfigured,
  isRequestAuthenticated,
  saveNewOwnerPassword,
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

  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sizeCheck = checkContentLengthLimit(req.headers, MAX_AUTH_BODY_BYTES);
  if (!sizeCheck.ok) {
    return NextResponse.json(
      { ok: false, error: "পাসওয়ার্ড পরিবর্তন রিকোয়েস্টের সাইজ সীমার বাইরে।" },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = extractClientIp(req.headers);

  const preCheck = globalPasswordChangeRateLimiter.check(ip);
  if (!preCheck.allowed) {
    appendAuditLog({
      action: "login_rate_limited",
      severity: "critical",
      ip,
      summary: `পাসওয়ার্ড পরিবর্তনে অতিরিক্ত ভুল চেষ্টার কারণে সাময়িকভাবে ব্লক (${preCheck.retryAfterSeconds} সেকেন্ড)`,
    });
    return NextResponse.json(
      {
        ok: false,
        error: `অনেকবার ভুল বর্তমান পাসওয়ার্ড দেওয়া হয়েছে। অনুগ্রহ করে ${Math.ceil(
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
    const body = (await req.json()) as {
      currentPassword?: unknown;
      newPassword?: unknown;
    };

    const currentPassword =
      typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";

    if (isPasswordConfigured() && !verifyOwnerPassword(currentPassword)) {
      const afterFail = globalPasswordChangeRateLimiter.recordFailure(ip);
      appendAuditLog({
        action: "login_failed",
        severity: afterFail.allowed ? "warning" : "critical",
        ip,
        summary: afterFail.allowed
          ? `পাসওয়ার্ড পরিবর্তনের সময় বর্তমান পাসওয়ার্ড ভুল দেওয়া হয়েছে (বাকি চেষ্টা: ${afterFail.remainingAttempts})`
          : "পাসওয়ার্ড পরিবর্তনে ভুল চেষ্টার সীমা অতিক্রম — আইপি ১৫ মিনিটের জন্য ব্লক",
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
            ? `বর্তমান পাসওয়ার্ড সঠিক নয়। বাকি চেষ্টা: ${afterFail.remainingAttempts} বার।`
            : "অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।",
        },
        { status: afterFail.allowed ? 400 : 429, headers }
      );
    }

    const policy = validateNewPassword(newPassword);
    if (!policy.ok) {
      return NextResponse.json(
        { ok: false, error: policy.error },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (currentPassword && newPassword === currentPassword) {
      return NextResponse.json(
        {
          ok: false,
          error: "নতুন পাসওয়ার্ড বর্তমান পাসওয়ার্ডের চেয়ে আলাদা হতে হবে।",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    globalPasswordChangeRateLimiter.reset(ip);
    saveNewOwnerPassword(newPassword);
    appendAuditLog({
      action: "password_changed",
      severity: "critical",
      ip,
      summary:
        "সেটিংস থেকে মালিকের পাসওয়ার্ড নিরাপদে পরিবর্তন করা হয়েছে (অন্যান্য সেশন বাতিল)",
    });

    // Issue a fresh session cookie for this browser under the new session version
    const nextToken = createSessionToken();
    const res = NextResponse.json(
      {
        ok: true,
        message: "পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, nextToken, getSessionCookieOptions());
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "পাসওয়ার্ড পরিবর্তন করা যায়নি।" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

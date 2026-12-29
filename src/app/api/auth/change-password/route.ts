import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import { extractClientIp, validateNewPassword } from "@/lib/security";
import {
  createSessionToken,
  isPasswordConfigured,
  isRequestAuthenticated,
  saveNewOwnerPassword,
  SESSION_COOKIE_NAME,
  verifyOwnerPassword,
} from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const ip = extractClientIp(req.headers);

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
      appendAuditLog({
        action: "login_failed",
        severity: "warning",
        ip,
        summary: "পাসওয়ার্ড পরিবর্তনের সময় বর্তমান পাসওয়ার্ড ভুল দেওয়া হয়েছে",
      });
      return NextResponse.json(
        { ok: false, error: "বর্তমান পাসওয়ার্ড সঠিক নয়।" },
        { status: 400 }
      );
    }

    const policy = validateNewPassword(newPassword);
    if (!policy.ok) {
      return NextResponse.json(
        { ok: false, error: policy.error },
        { status: 400 }
      );
    }

    saveNewOwnerPassword(newPassword);
    appendAuditLog({
      action: "password_changed",
      severity: "critical",
      ip,
      summary: "সেটিংস থেকে মালিকের পাসওয়ার্ড নিরাপদে পরিবর্তন করা হয়েছে (অন্যান্য সেশন বাতিল)",
    });

    // Issue a fresh session cookie for this browser under the new session version
    const nextToken = createSessionToken();
    const res = NextResponse.json({
      ok: true,
      message: "পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।",
    });
    res.cookies.set(SESSION_COOKIE_NAME, nextToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "পাসওয়ার্ড পরিবর্তন করা যায়নি।" },
      { status: 500 }
    );
  }
}

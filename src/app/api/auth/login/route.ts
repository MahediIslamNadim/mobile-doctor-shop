import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyOwnerPassword,
} from "@/lib/serverAuth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { password?: string };
    const password = typeof body.password === "string" ? body.password : "";

    if (!verifyOwnerPassword(password)) {
      return NextResponse.json(
        { ok: false, error: "ভুল পাসওয়ার্ড। আবার চেষ্টা করুন।" },
        { status: 401 }
      );
    }

    const token = createSessionToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "লগইন রিকোয়েস্ট পড়া যায়নি।" },
      { status: 400 }
    );
  }
}

import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Legacy Firebase ID-token verification endpoint (decommissioned).
 * Mobile Doctor runs strictly self-hosted on Ubuntu VPS using OWNER_PASSWORD cookie auth.
 */
export async function POST() {
  return NextResponse.json(
    {
      authorized: false,
      mode: "vps-server",
      error:
        "Firebase অথেন্টিকেশন বাতিল করা হয়েছে। Ubuntu VPS সেশন লগইনের জন্য /api/auth/login ব্যবহার করুন।",
    },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}

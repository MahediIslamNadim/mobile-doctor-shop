import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const firebaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  );
  const ownerEmail = (
    process.env.OWNER_EMAIL ||
    process.env.NEXT_PUBLIC_OWNER_EMAIL ||
    ""
  ).trim();

  // Only show a masked email hint if configured (do not expose private data)
  const ownerEmailHint = ownerEmail
    ? (() => {
        const [local, domain] = ownerEmail.split("@");
        if (!domain) return "";
        const prefix = local.slice(0, 2);
        return `${prefix}***@${domain}`;
      })()
    : "";

  return NextResponse.json({
    mode: firebaseConfigured ? "firebase" : "local-preview",
    firebaseConfigured,
    ownerEmailConfigured: Boolean(ownerEmail),
    ownerEmailHint,
  });
}

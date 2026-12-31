import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX_ID_TOKEN_LENGTH = 8192;
const VERIFY_TIMEOUT_MS = 8000;

interface LookupUser {
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const ownerEmail = (process.env.OWNER_EMAIL || "").trim().toLowerCase();

  if (!apiKey || !ownerEmail) {
    return NextResponse.json(
      {
        authorized: false,
        mode: "local-preview",
        error: "OWNER_EMAIL বা Firebase API key এখনো কনফিগার করা হয়নি।",
      },
      { status: 503 }
    );
  }

  let idToken = "";
  try {
    const body = (await req.json()) as { idToken?: unknown };
    idToken = typeof body.idToken === "string" ? body.idToken.trim() : "";
  } catch {
    return NextResponse.json(
      { authorized: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }

  if (!idToken || idToken.length > MAX_ID_TOKEN_LENGTH) {
    return NextResponse.json(
      { authorized: false, error: "বৈধ ID token প্রয়োজন।" },
      { status: 400 }
    );
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      }
    );

    if (!verifyRes.ok) {
      return NextResponse.json(
        { authorized: false, error: "Google টোকেন যাচাই করা যায়নি।" },
        { status: 401 }
      );
    }

    const data = (await verifyRes.json()) as { users?: LookupUser[] };
    const user = data.users?.[0];
    const userEmail = (user?.email || "").trim().toLowerCase();

    if (!user || !user.emailVerified || !userEmail) {
      return NextResponse.json(
        { authorized: false, error: "যাচাইকৃত Google ইমেইল পাওয়া যায়নি।" },
        { status: 403 }
      );
    }

    if (userEmail !== ownerEmail) {
      return NextResponse.json(
        {
          authorized: false,
          error: "অননুমোদিত অ্যাকাউন্ট — শুধুমাত্র দোকানের মালিক (OWNER_EMAIL) প্রবেশ করতে পারবেন।",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      authorized: true,
      email: user.email,
      displayName: user.displayName || "Owner",
    });
  } catch {
    return NextResponse.json(
      { authorized: false, error: "অথেন্টিকেশন সার্ভারে যোগাযোগ করা যায়নি।" },
      { status: 502 }
    );
  }
}

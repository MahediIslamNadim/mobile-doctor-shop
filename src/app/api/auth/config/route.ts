import { NextResponse } from "next/server";
import { isPasswordConfigured } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

/**
 * Returns self-hosted Ubuntu VPS auth configuration without any Firebase dependencies.
 */
export async function GET() {
  const passwordConfigured = isPasswordConfigured();
  return NextResponse.json(
    {
      mode: "vps-server",
      firebaseConfigured: false,
      passwordConfigured,
      ownerEmailConfigured: false,
      ownerEmailHint: "",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

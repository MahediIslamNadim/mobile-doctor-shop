import { NextRequest, NextResponse } from "next/server";
import { isPasswordConfigured, isRequestAuthenticated } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const passwordConfigured = isPasswordConfigured();
  const authenticated = isRequestAuthenticated(req);
  return NextResponse.json(
    {
      mode: "vps-server",
      passwordConfigured,
      authenticated,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

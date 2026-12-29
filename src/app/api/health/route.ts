import fs from "fs";
import { NextResponse } from "next/server";
import { buildHealthPayload } from "@/lib/pwaHealth";
import { getDataDir, getDbPath } from "@/lib/serverStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let dbReadable = false;
  try {
    const dataDir = getDataDir();
    const dbPath = getDbPath();
    if (fs.existsSync(dbPath)) {
      fs.accessSync(dbPath, fs.constants.R_OK);
      dbReadable = true;
    } else if (fs.existsSync(dataDir)) {
      fs.accessSync(dataDir, fs.constants.R_OK | fs.constants.W_OK);
      dbReadable = true;
    }
  } catch {
    dbReadable = false;
  }

  const payload = buildHealthPayload(dbReadable, process.uptime());
  return NextResponse.json(payload, {
    status: payload.status === "ok" ? 200 : 503,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

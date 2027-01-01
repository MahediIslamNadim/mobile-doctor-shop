import fs from "fs";
import { NextResponse } from "next/server";
import { buildHealthPayload } from "@/lib/pwaHealth";
import { getDataDir, getDbPath } from "@/lib/serverStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let dbReadable = false;
  let dbWritable = false;

  try {
    const dataDir = getDataDir();
    const dbPath = getDbPath();

    let dataDirWritable = false;
    if (fs.existsSync(dataDir)) {
      try {
        fs.accessSync(dataDir, fs.constants.R_OK | fs.constants.W_OK);
        dataDirWritable = true;
      } catch {
        dataDirWritable = false;
      }
    }

    if (fs.existsSync(dbPath)) {
      try {
        fs.accessSync(dbPath, fs.constants.R_OK);
        dbReadable = true;
      } catch {
        dbReadable = false;
      }

      try {
        fs.accessSync(dbPath, fs.constants.W_OK);
        dbWritable = dataDirWritable;
      } catch {
        dbWritable = false;
      }
    } else if (fs.existsSync(dataDir)) {
      dbReadable = dataDirWritable;
      dbWritable = dataDirWritable;
    }
  } catch {
    dbReadable = false;
    dbWritable = false;
  }

  const payload = buildHealthPayload(
    dbReadable,
    process.uptime(),
    new Date().toISOString(),
    dbWritable
  );
  return NextResponse.json(payload, {
    status: payload.status === "ok" ? 200 : 503,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

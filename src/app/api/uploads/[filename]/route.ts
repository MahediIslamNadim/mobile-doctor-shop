import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { isRequestAuthenticated } from "@/lib/serverAuth";
import { getUploadsDir } from "@/lib/serverStore";
import { resolveSafeUploadPath } from "@/lib/uploadSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { filename } = await context.params;
  const fullPath = resolveSafeUploadPath(getUploadsDir(), filename);
  if (!fullPath) {
    return NextResponse.json(
      { error: "Invalid filename" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!fs.existsSync(fullPath)) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = EXT_TO_MIME[ext] || "application/octet-stream";
  const bytes = fs.readFileSync(fullPath);

  return new NextResponse(bytes, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${path.basename(fullPath)}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, max-age=86400",
    },
  });
}

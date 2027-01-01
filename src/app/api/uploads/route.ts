import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import {
  checkContentLengthLimit,
  MAX_UPLOAD_BODY_BYTES,
  verifySameOrigin,
} from "@/lib/requestOrigin";
import { isRequestAuthenticated } from "@/lib/serverAuth";
import { getUploadsDir, writeBufferAtomically } from "@/lib/serverStore";
import { detectImageFormatFromBytes } from "@/lib/uploadSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/webp",
  "application/octet-stream",
]);
const MAX_BYTES = 10 * 1024 * 1024;

interface UploadedBlobLike {
  size: number;
  type: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

function isUploadedBlob(value: unknown): value is UploadedBlobLike {
  return (
    typeof value === "object" &&
    value !== null &&
    "arrayBuffer" in value &&
    typeof (value as UploadedBlobLike).arrayBuffer === "function" &&
    "size" in value &&
    typeof (value as UploadedBlobLike).size === "number"
  );
}

export async function POST(req: NextRequest) {
  const originCheck = verifySameOrigin(req.headers);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: "অননুমোদিত উৎস থেকে রিকোয়েস্ট ব্লক করা হয়েছে।" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "লগইন সেশন পাওয়া যায়নি। পেজ রিলোড করে আবার লগইন করুন।" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sizeCheck = checkContentLengthLimit(req.headers, MAX_UPLOAD_BODY_BYTES);
  if (!sizeCheck.ok) {
    return NextResponse.json(
      { error: "ছবির সাইজ ১০ MB-এর কম হতে হবে।" },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!isUploadedBlob(file)) {
      return NextResponse.json(
        { error: "কোনো ফাইল পাওয়া যায়নি।" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const mime = (file.type || "").trim().toLowerCase();
    if (mime && !ALLOWED_MIME.has(mime)) {
      return NextResponse.json(
        { error: "শুধু JPG, PNG বা WEBP ছবি আপলোড করা যাবে।" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "ছবির সাইজ ১০ MB-এর কম হতে হবে।" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageFormatFromBytes(buffer);
    if (!detected) {
      return NextResponse.json(
        { error: "ফাইলটি বৈধ JPG, PNG বা WEBP ছবি নয় (invalid image signature)।" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const uploadsDir = getUploadsDir();
    fs.mkdirSync(uploadsDir, { recursive: true, mode: 0o700 });
    const filename = `phone-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${detected.ext}`;
    writeBufferAtomically(path.join(uploadsDir, filename), buffer);

    return NextResponse.json(
      { ok: true, url: `/api/uploads/${filename}` },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[POST /api/uploads] Upload failed:", err);
    return NextResponse.json(
      { error: "সার্ভারে ছবি সংরক্ষণ করতে সমস্যা হয়েছে।" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import {
  checkContentLengthLimit,
  MAX_UPLOAD_BODY_BYTES,
  verifySameOrigin,
} from "@/lib/requestOrigin";
import { extractClientIp } from "@/lib/security";
import { isRequestAuthenticated } from "@/lib/serverAuth";
import {
  getUploadsDir,
  readServerStore,
  writeBufferAtomically,
} from "@/lib/serverStore";
import {
  inspectUploadsStorage,
  pruneOrphanUploads,
} from "@/lib/serverUploads";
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

export async function GET(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "লগইন সেশন পাওয়া যায়নি। পেজ রিলোড করে আবার লগইন করুন।" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const state = readServerStore();
    const report = inspectUploadsStorage(state.jobs);
    return NextResponse.json(
      { ok: true, report },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/uploads] Inspection failed:", err);
    return NextResponse.json(
      { error: "আপলোড স্টোরেজ রিপোর্ট পড়া যায়নি।" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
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

export async function DELETE(req: NextRequest) {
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

  try {
    const state = readServerStore();
    const result = pruneOrphanUploads(state.jobs);
    const report = inspectUploadsStorage(state.jobs);

    if (result.deletedFiles.length > 0) {
      const ip = extractClientIp(req.headers);
      appendAuditLog({
        action: "uploads_pruned",
        severity: "warning",
        ip,
        summary: `অব্যবহৃত ${result.deletedFiles.length}টি অরফান ছবি মুছে ${(result.freedBytes / 1024).toFixed(1)} KB স্টোরেজ খালি করা হয়েছে`,
        details: {
          deletedCount: result.deletedFiles.length,
          freedBytes: result.freedBytes,
          skippedRecentCount: result.skippedRecentCount,
        },
      });
    }

    const message =
      result.deletedFiles.length > 0
        ? `${result.deletedFiles.length}টি অরফান ছবি মুছে ফেলা হয়েছে (${(result.freedBytes / 1024).toFixed(1)} KB খালি)।`
        : result.skippedRecentCount > 0
        ? `মুছে ফেলার মতো ১ ঘণ্টার পুরনো অরফান ছবি নেই (${result.skippedRecentCount}টি সাম্প্রতিক ছবি সুরক্ষিত আছে)।`
        : "কোনো অরফান ছবি পাওয়া যায়নি।";

    return NextResponse.json(
      { ok: true, result, report, message },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[DELETE /api/uploads] Prune failed:", err);
    return NextResponse.json(
      { error: "অরফান ছবি ক্লিনআপ করা যায়নি।" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

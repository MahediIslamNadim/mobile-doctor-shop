import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { isRequestAuthenticated } from "@/lib/serverAuth";
import { getUploadsDir } from "@/lib/serverStore";
import { detectImageFormat } from "@/lib/uploadSecurity";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "কোনো ফাইল পাওয়া যায়নি।" }, { status: 400 });
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: "শুধু JPG, PNG বা WEBP ছবি আপলোড করা যাবে।" },
        { status: 400 }
      );
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "ছবির সাইজ ৫ MB-এর কম হতে হবে।" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      return NextResponse.json(
        { error: "ছবির সাইজ ৫ MB-এর কম হতে হবে।" },
        { status: 400 }
      );
    }

    const detected = detectImageFormat(buffer);
    if (!detected) {
      return NextResponse.json(
        { error: "ফাইলটি বৈধ JPG, PNG বা WEBP ছবি নয়।" },
        { status: 400 }
      );
    }

    const uploadsDir = getUploadsDir();
    fs.mkdirSync(uploadsDir, { recursive: true });
    const filename = `phone-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${detected.ext}`;
    fs.writeFileSync(path.join(uploadsDir, filename), buffer);

    return NextResponse.json({ ok: true, url: `/api/uploads/${filename}` });
  } catch {
    return NextResponse.json(
      { error: "ছবি আপলোড করতে সমস্যা হয়েছে।" },
      { status: 500 }
    );
  }
}

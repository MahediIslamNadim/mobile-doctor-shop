import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import { isRequestAuthenticated } from "@/lib/serverAuth";
import {
  createManualServerSnapshot,
  deleteServerBackup,
  isSafeBackupFilename,
  listServerBackupsAndHealth,
  readServerBackupRaw,
  restoreFromServerBackup,
} from "@/lib/serverBackups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "local";
  return req.headers.get("x-real-ip") || "local";
}

export async function GET(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const downloadFile = req.nextUrl.searchParams.get("download");
  if (downloadFile) {
    if (!isSafeBackupFilename(downloadFile)) {
      return NextResponse.json(
        { error: "Invalid backup filename" },
        { status: 400 }
      );
    }
    const raw = readServerBackupRaw(downloadFile);
    if (!raw) {
      return NextResponse.json(
        { error: "Backup file not found" },
        { status: 404 }
      );
    }
    return new NextResponse(raw, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${downloadFile}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }

  const health = listServerBackupsAndHealth();
  return NextResponse.json(
    { ok: true, health },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = extractClientIp(req);

  try {
    const body = (await req.json()) as {
      action?: string;
      filename?: string;
    };

    if (body.action === "create") {
      const snapshot = createManualServerSnapshot("manual");
      return NextResponse.json({
        ok: true,
        snapshot,
        message: `সার্ভার স্ন্যাপশট তৈরি হয়েছে: ${snapshot.filename}`,
      });
    }

    if (body.action === "restore") {
      const filename = String(body.filename || "");
      const result = restoreFromServerBackup(filename);
      appendAuditLog({
        action: "ledger_restore",
        severity: "critical",
        ip,
        summary: `সার্ভার স্ন্যাপশট (${filename}) থেকে ডেটাবেজ রিস্টোর করা হয়েছে`,
        details: {
          restoredFrom: filename,
          safetySnapshot: result.safetySnapshot,
          jobsCount: result.restored.jobs.length,
          transactionsCount: result.restored.transactions.length,
        },
      });
      return NextResponse.json({
        ok: true,
        safetySnapshot: result.safetySnapshot,
        message: `স্ন্যাপশট (${filename}) রিস্টোর সম্পন্ন হয়েছে।`,
      });
    }

    if (body.action === "delete") {
      const filename = String(body.filename || "");
      const result = deleteServerBackup(filename);
      appendAuditLog({
        action: "ledger_restore",
        severity: "warning",
        ip,
        summary: `পুরনো সার্ভার স্ন্যাপশট (${filename}) মুছে ফেলা হয়েছে`,
        details: { deletedSnapshot: result.deleted },
      });
      return NextResponse.json({
        ok: true,
        deleted: result.deleted,
        message: `স্ন্যাপশট (${result.deleted}) মুছে ফেলা হয়েছে।`,
      });
    }

    return NextResponse.json(
      { error: "অজানা অ্যাকশন।" },
      { status: 400 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "সার্ভার ব্যাকআপ অ্যাকশন ব্যর্থ হয়েছে।";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = extractClientIp(req);
  const filename = req.nextUrl.searchParams.get("filename") || "";

  try {
    const result = deleteServerBackup(filename);
    appendAuditLog({
      action: "ledger_restore",
      severity: "warning",
      ip,
      summary: `পুরনো সার্ভার স্ন্যাপশট (${filename}) মুছে ফেলা হয়েছে`,
      details: { deletedSnapshot: result.deleted },
    });
    return NextResponse.json({
      ok: true,
      deleted: result.deleted,
      message: `স্ন্যাপশট (${result.deleted}) মুছে ফেলা হয়েছে।`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "স্ন্যাপশট মুছে ফেলা যায়নি।";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

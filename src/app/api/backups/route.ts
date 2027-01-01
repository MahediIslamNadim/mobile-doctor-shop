import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/auditLog";
import { verifySameOrigin } from "@/lib/requestOrigin";
import { extractClientIp } from "@/lib/security";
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

export async function GET(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const downloadFile = req.nextUrl.searchParams.get("download");
  if (downloadFile) {
    if (!isSafeBackupFilename(downloadFile)) {
      return NextResponse.json(
        { error: "Invalid backup filename" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const raw = readServerBackupRaw(downloadFile);
    if (!raw) {
      return NextResponse.json(
        { error: "Backup file not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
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
  const originCheck = verifySameOrigin(req.headers);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: "অননুমোদিত উৎস থেকে রিকোয়েস্ট ব্লক করা হয়েছে।" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = extractClientIp(req.headers);

  try {
    const body = (await req.json()) as {
      action?: string;
      filename?: string;
    };

    if (body.action === "create") {
      const snapshot = createManualServerSnapshot("manual");
      appendAuditLog({
        action: "backup_created",
        severity: "info",
        ip,
        summary: `ম্যানুয়াল সার্ভার স্ন্যাপশট তৈরি হয়েছে: ${snapshot.filename}`,
        details: {
          filename: snapshot.filename,
          sizeBytes: snapshot.sizeBytes,
          sha256Short: snapshot.sha256Short,
        },
      });
      return NextResponse.json(
        {
          ok: true,
          snapshot,
          message: `সার্ভার স্ন্যাপশট তৈরি হয়েছে: ${snapshot.filename}`,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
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
      return NextResponse.json(
        {
          ok: true,
          safetySnapshot: result.safetySnapshot,
          message: `স্ন্যাপশট (${filename}) রিস্টোর সম্পন্ন হয়েছে।`,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (body.action === "delete") {
      const filename = String(body.filename || "");
      const result = deleteServerBackup(filename);
      appendAuditLog({
        action: "backup_deleted",
        severity: "warning",
        ip,
        summary: `পুরনো সার্ভার স্ন্যাপশট (${filename}) মুছে ফেলা হয়েছে`,
        details: { deletedSnapshot: result.deleted },
      });
      return NextResponse.json(
        {
          ok: true,
          deleted: result.deleted,
          message: `স্ন্যাপশট (${result.deleted}) মুছে ফেলা হয়েছে।`,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { error: "অজানা অ্যাকশন।" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "সার্ভার ব্যাকআপ অ্যাকশন ব্যর্থ হয়েছে।";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: { "Cache-Control": "no-store" } }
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
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = extractClientIp(req.headers);
  const filename = req.nextUrl.searchParams.get("filename") || "";

  try {
    const result = deleteServerBackup(filename);
    appendAuditLog({
      action: "backup_deleted",
      severity: "warning",
      ip,
      summary: `পুরনো সার্ভার স্ন্যাপশট (${filename}) মুছে ফেলা হয়েছে`,
      details: { deletedSnapshot: result.deleted },
    });
    return NextResponse.json(
      {
        ok: true,
        deleted: result.deleted,
        message: `স্ন্যাপশট (${result.deleted}) মুছে ফেলা হয়েছে।`,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "স্ন্যাপশট মুছে ফেলা যায়নি।";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

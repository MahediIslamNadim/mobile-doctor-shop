"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  HardDrive,
  History,
  KeyRound,
  Lock,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { ThemeMode, useTheme } from "@/context/ThemeContext";
import type { AuditLogEntry } from "@/lib/auditLog";
import {
  AuditSeverityFilter,
  buildAuditLogCsv,
  canDeleteServerSnapshot,
  filterAuditLogs,
  getAuditActionLabel,
  summarizeAuditLogs,
  summarizeServerSnapshots,
} from "@/lib/auditReport";
import type { ServerStorageHealth } from "@/lib/serverBackups";
import {
  buildInventoryCsv,
  buildJobsCsv,
  buildJsonBackup,
  buildTransactionsCsv,
  triggerFileDownload,
  validateJsonBackup,
} from "@/lib/backup";
import { todayDateKey } from "@/lib/format";
import { WHATSAPP_TEMPLATE_PLACEHOLDERS } from "@/lib/receiptTemplates";
import { runDataHealthAudit } from "@/lib/dataHealthAudit";
import { WorkshopAssetsPanel } from "./WorkshopAssetsPanel";
import { VpsHealthPanel } from "./VpsHealthPanel";
import {
  DEFAULT_SHOP_MAP_URL,
  DEFAULT_WHATSAPP_RECEIPT_TEMPLATE,
  LedgerBackupPayload,
  ThermalPaperWidth,
} from "@/lib/types";

function formatBytesClient(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsBackupView() {
  const {
    authMode,
    ownerEmailConfigured,
    userEmail,
    syncStatus,
    jobs,
    jobEvents,
    transactions,
    inventoryParts,
    settings,
    updateSettings,
    restoreBackup,
    resetDemoData,
    setPreviewLocked,
    signOutOwner,
    showToast,
  } = useLedger();
  const { theme, resolvedTheme, setTheme } = useTheme();

  const [shopName, setShopName] = useState(settings.shop_name);
  const [shopLocation, setShopLocation] = useState(settings.shop_location);
  const [shopMapUrl, setShopMapUrl] = useState(
    settings.shop_map_url || DEFAULT_SHOP_MAP_URL
  );
  const [shopPhone, setShopPhone] = useState(settings.shop_phone);
  const [defaultCondition, setDefaultCondition] = useState(
    settings.default_warranty_condition
  );
  const [thermalPaperWidth, setThermalPaperWidth] = useState<ThermalPaperWidth>(
    settings.thermal_paper_width || "58mm"
  );
  const [whatsappTemplate, setWhatsappTemplate] = useState(
    settings.whatsapp_receipt_template || DEFAULT_WHATSAPP_RECEIPT_TEMPLATE
  );

  const [pendingRestore, setPendingRestore] =
    useState<LedgerBackupPayload | null>(null);
  const [auditSeverityFilter, setAuditSeverityFilter] = useState<
    "all" | "critical" | "warning" | "info"
  >("all");

  const dataHealthReport = useMemo(
    () => runDataHealthAudit(jobs, transactions, inventoryParts),
    [jobs, transactions, inventoryParts]
  );

  const filteredHealthIssues = useMemo(
    () =>
      auditSeverityFilter === "all"
        ? dataHealthReport.issues
        : dataHealthReport.issues.filter((i) => i.severity === auditSeverityFilter),
    [dataHealthReport.issues, auditSeverityFilter]
  );
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Change Password State (Ubuntu VPS mode)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [revokingSessions, setRevokingSessions] = useState(false);

  // Server Audit Log State
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [serverAuditSeverity, setServerAuditSeverity] =
    useState<AuditSeverityFilter>("all");
  const [serverAuditQuery, setServerAuditQuery] = useState("");

  const serverAuditSummary = useMemo(
    () => summarizeAuditLogs(auditLogs),
    [auditLogs]
  );

  const filteredServerAuditLogs = useMemo(
    () =>
      filterAuditLogs(auditLogs, {
        severity: serverAuditSeverity,
        query: serverAuditQuery,
      }),
    [auditLogs, serverAuditSeverity, serverAuditQuery]
  );

  // Ubuntu VPS Server Snapshots & Storage Health State
  const [serverHealth, setServerHealth] = useState<ServerStorageHealth | null>(
    null
  );
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupActionBusy, setBackupActionBusy] = useState<string | null>(null);

  const snapshotSummary = useMemo(
    () => summarizeServerSnapshots(serverHealth?.backups ?? []),
    [serverHealth]
  );

  const fetchServerBackups = useCallback(async () => {
    if (authMode !== "vps-server") return;
    setBackupsLoading(true);
    try {
      const res = await fetch("/api/backups", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { health?: ServerStorageHealth };
        if (data.health) {
          setServerHealth(data.health);
        }
      }
    } catch {
      // ignore network error in UI
    } finally {
      setBackupsLoading(false);
    }
  }, [authMode]);

  const handleCreateServerSnapshot = async () => {
    setBackupActionBusy("create");
    try {
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create" }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error || "স্ন্যাপশট তৈরি করা যায়নি।", "error");
      } else {
        showToast(data.message || "নতুন সার্ভার স্ন্যাপশট তৈরি হয়েছে।");
        await Promise.all([fetchServerBackups(), fetchAuditLogs()]);
      }
    } catch {
      showToast("সার্ভারের সাথে সংযোগ করা যায়নি।", "error");
    } finally {
      setBackupActionBusy(null);
    }
  };

  const handleRestoreServerSnapshot = async (filename: string) => {
    if (
      !window.confirm(
        `আপনি কি নিশ্চিতভাবে সার্ভার স্ন্যাপশট "${filename}" থেকে ডেটাবেজ রিস্টোর করতে চান? (বর্তমান ডেটার একটি সেফটি স্ন্যাপশট আগে অটো-সেভ হবে)`
      )
    ) {
      return;
    }
    setBackupActionBusy(filename);
    try {
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", filename }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error || "স্ন্যাপশট রিস্টোর করা যায়নি।", "error");
      } else {
        showToast(data.message || "স্ন্যাপশট রিস্টোর সম্পন্ন হয়েছে।");
        window.location.reload();
      }
    } catch {
      showToast("সার্ভারের সাথে সংযোগ করা যায়নি।", "error");
    } finally {
      setBackupActionBusy(null);
    }
  };

  const handleDeleteServerSnapshot = async (filename: string) => {
    if (
      !window.confirm(
        `আপনি কি নিশ্চিতভাবে সার্ভার স্ন্যাপশট "${filename}" স্থায়ীভাবে ডিলিট করতে চান?`
      )
    ) {
      return;
    }
    setBackupActionBusy(`delete:${filename}`);
    try {
      const res = await fetch(
        `/api/backups?filename=${encodeURIComponent(filename)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || "স্ন্যাপশট ডিলিট করা যায়নি।", "error");
      } else {
        showToast(data.message || `স্ন্যাপশট ডিলিট হয়েছে: ${filename}`);
        await Promise.all([fetchServerBackups(), fetchAuditLogs()]);
      }
    } catch {
      showToast("সার্ভারের সাথে সংযোগ করা যায়নি।", "error");
    } finally {
      setBackupActionBusy(null);
    }
  };

  const handleExportAuditCsv = () => {
    const csv = buildAuditLogCsv(filteredServerAuditLogs);
    const filename = `mobile-doctor-audit-log-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(
      `অডিট লগ CSV ডাউনলোড হয়েছে (${filteredServerAuditLogs.length}টি এন্ট্রি)`
    );
  };

  const fetchAuditLogs = useCallback(async () => {
    if (authMode !== "vps-server") return;
    setAuditLoading(true);
    try {
      const res = await fetch("/api/audit?limit=100", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { logs?: AuditLogEntry[] };
        if (Array.isArray(data.logs)) {
          setAuditLogs(data.logs);
        }
      }
    } catch {
      // ignore network error in UI
    } finally {
      setAuditLoading(false);
    }
  }, [authMode]);

  useEffect(() => {
    fetchAuditLogs();
    fetchServerBackups();
  }, [fetchAuditLogs, fetchServerBackups]);

  useEffect(() => {
    setShopName(settings.shop_name);
    setShopLocation(settings.shop_location);
    setShopMapUrl(settings.shop_map_url || DEFAULT_SHOP_MAP_URL);
    setShopPhone(settings.shop_phone);
    setDefaultCondition(settings.default_warranty_condition);
    setThermalPaperWidth(settings.thermal_paper_width || "58mm");
    setWhatsappTemplate(
      settings.whatsapp_receipt_template || DEFAULT_WHATSAPP_RECEIPT_TEMPLATE
    );
  }, [settings]);

  const handleSaveShopInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      shop_name: shopName.trim() || "Mobile Doctor",
      shop_location: shopLocation.trim(),
      shop_map_url: shopMapUrl.trim() || DEFAULT_SHOP_MAP_URL,
      shop_phone: shopPhone.trim(),
      default_warranty_condition: defaultCondition.trim(),
      thermal_paper_width: thermalPaperWidth,
      whatsapp_receipt_template:
        whatsappTemplate.trim() || DEFAULT_WHATSAPP_RECEIPT_TEMPLATE,
    });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.trim().length < 8) {
      setPasswordError("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মেলেনি।");
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setPasswordError(data.error || "পাসওয়ার্ড পরিবর্তন করা যায়নি।");
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        showToast(data.message || "পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।");
        fetchAuditLogs();
      }
    } catch {
      setPasswordError("সার্ভারের সাথে সংযোগ করা যায়নি।");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSignOutAllDevices = async () => {
    if (
      !window.confirm(
        "আপনি কি নিশ্চিতভাবে সব ডিভাইস ও ব্রাউজার থেকে সাইন-আউট করতে চান? অন্য সব ডিভাইসে আবার পাসওয়ার্ড দিয়ে লগইন করতে হবে।"
      )
    ) {
      return;
    }
    setRevokingSessions(true);
    try {
      const res = await fetch("/api/auth/logout-all", { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error || "সব ডিভাইস থেকে সাইন-আউট করা যায়নি।", "error");
      } else {
        showToast(data.message || "সব ডিভাইস থেকে সাইন-আউট সম্পন্ন হয়েছে।");
        window.location.reload();
      }
    } catch {
      showToast("সার্ভারের সাথে সংযোগ করা যায়নি।", "error");
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleExportJson = () => {
    const payload = buildJsonBackup(
      jobs,
      jobEvents,
      transactions,
      settings,
      inventoryParts
    );
    const filename = `mobile-doctor-backup-${todayDateKey()}.json`;
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      filename,
      "application/json;charset=utf-8"
    );
    showToast(`JSON ব্যাকআপ ডাউনলোড হয়েছে: ${filename}`);
  };

  const handleExportJobsCsv = () => {
    const csv = buildJobsCsv(jobs);
    const filename = `mobile-doctor-jobs-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`রিপেয়ার জব CSV ডাউনলোড হয়েছে (Excel/Sheets Ready)`);
  };

  const handleExportTxCsv = () => {
    const csv = buildTransactionsCsv(transactions);
    const filename = `mobile-doctor-cashbook-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`ক্যাশবুক CSV ডাউনলোড হয়েছে (Excel/Sheets Ready)`);
  };

  const handleExportInventoryCsv = () => {
    const csv = buildInventoryCsv(inventoryParts);
    const filename = `mobile-doctor-inventory-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`পার্টস স্টক CSV ডাউনলোড হয়েছে (Excel/Sheets Ready)`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    setPendingRestore(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateJsonBackup(text);
      if (!result.ok) {
        setRestoreError(result.error);
      } else {
        setPendingRestore(result.data);
      }
    } catch {
      setRestoreError("ফাইল পড়া যায়নি।");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    await restoreBackup(pendingRestore);
    setPendingRestore(null);
    fetchAuditLogs();
  };

  return (
    <div className="space-y-4">
      {/* Appearance / Dark Mode Selector */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#f9fafb] border-b border-[#d1d5db] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {resolvedTheme === "dark" ? (
              <Moon className="w-4 h-4 text-[#0f766e]" />
            ) : (
              <Sun className="w-4 h-4 text-[#0f766e]" />
            )}
            <div>
              <h2 className="text-xs font-bold text-[#111827]">
                ডিসপ্লে ও থিম (Appearance / Dark Mode)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                রাতের কাজের জন্য ডার্ক মোড চালু করুন — প্রিন্ট রশিদ ও A4 রিপোর্ট সবসময় সাদা কাগজে পরিষ্কার প্রিন্ট হবে
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-[#f3f4f6] p-0.5 text-xs">
            {(
              [
                { id: "light" as ThemeMode, label: "লাইট", Icon: Sun },
                { id: "dark" as ThemeMode, label: "ডার্ক", Icon: Moon },
                { id: "system" as ThemeMode, label: "সিস্টেম", Icon: Monitor },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  id={`settings-theme-${id}-btn`}
                  onClick={() => setTheme(id)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] font-semibold cursor-pointer ${
                    active
                      ? "bg-[#0f766e] text-white"
                      : "text-[#4b5563] hover:text-[#111827]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Backup & Export */}
        <section className="lg:col-span-7 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0f766e]" />
            <h2 className="text-xs font-bold text-[#111827]">
              ব্যাকআপ ও এক্সপোর্ট (JSON / Excel CSV)
            </h2>
          </div>

          <div className="p-4 space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2 border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] p-2.5 text-center num">
              <div>
                <div className="text-[10px] text-[#4b5563]">মোট জব</div>
                <div className="text-base font-bold text-[#111827]">
                  {jobs.length}
                </div>
              </div>
              <div className="border-x border-[#e5e7eb]">
                <div className="text-[10px] text-[#4b5563]">মোট লেনদেন</div>
                <div className="text-base font-bold text-[#111827]">
                  {transactions.length}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#4b5563]">পরবর্তী জব ID</div>
                <div className="text-base font-bold text-[#0f766e]">
                  MD-{settings.next_job_number}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#111827]">
                ১) ডাউনলোড / এক্সপোর্ট
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="ledger-btn-primary text-xs"
                  id="export-json-btn"
                >
                  <Download className="w-3.5 h-3.5" />
                  সম্পূর্ণ JSON ব্যাকআপ
                </button>
                <button
                  type="button"
                  onClick={handleExportJobsCsv}
                  className="ledger-btn-secondary text-xs"
                  id="export-jobs-csv-btn"
                >
                  <Download className="w-3.5 h-3.5" />
                  রিপেয়ার জব CSV (UTF-8)
                </button>
                <button
                  type="button"
                  onClick={handleExportTxCsv}
                  className="ledger-btn-secondary text-xs"
                  id="export-tx-csv-btn"
                >
                  <Download className="w-3.5 h-3.5" />
                  ক্যাশবুক CSV (UTF-8)
                </button>
                <button
                  type="button"
                  onClick={handleExportInventoryCsv}
                  className="ledger-btn-secondary text-xs"
                  id="export-inventory-csv-btn"
                >
                  <Download className="w-3.5 h-3.5" />
                  পার্টস স্টক CSV (UTF-8)
                </button>
              </div>
              <p className="text-[11px] text-[#4b5563]">
                CSV ফাইলে UTF-8 BOM যুক্ত আছে — Microsoft Excel ও Google
                Sheets-এ বাংলা ফন্ট সঠিকভাবে দেখাবে এবং ফোন নম্বরের শুরুর শূন্য
                অক্ষত থাকবে।
              </p>
            </div>

            <div className="border-t border-[#e5e7eb] pt-4 space-y-2">
              <div className="font-semibold text-[#111827]">
                ২) JSON ব্যাকআপ রিস্টোর (Import)
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                id="restore-json-input"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="ledger-btn-secondary text-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                JSON ব্যাকআপ ফাইল নির্বাচন করুন
              </button>

              {restoreError && (
                <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{restoreError}</span>
                </div>
              )}

              {pendingRestore && (
                <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] p-3 space-y-2">
                  <div className="font-semibold text-[#b45309]">
                    রিস্টোর নিশ্চিত করুন (বর্তমান ডাটা প্রতিস্থাপন হবে):
                  </div>
                  <div className="text-[#111827] num">
                    জব: <strong>{pendingRestore.jobs.length}টি</strong> · লেনদেন:{" "}
                    <strong>{pendingRestore.transactions.length}টি</strong> ·
                    এক্সপোর্ট তারিখ:{" "}
                    <strong>{pendingRestore.exported_at.slice(0, 10)}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmRestore}
                      className="ledger-btn-primary text-xs"
                    >
                      হ্যাঁ, রিস্টোর করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRestore(null)}
                      className="ledger-btn-secondary text-xs"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              )}
            </div>

            {authMode === "local-preview" && (
              <div className="border-t border-[#e5e7eb] pt-3 flex items-center justify-between flex-wrap gap-2">
                <span className="text-[11px] text-[#4b5563]">
                  লোকাল প্রিভিউর নমুনা ডাটা পুনরায় আনতে চাইলে:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        "বর্তমান লোকাল ডাটা মুছে নমুনা ডাটা রিসেট করতে চান?"
                      )
                    ) {
                      resetDemoData();
                    }
                  }}
                  className="ledger-btn-danger text-xs py-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  ডেমো ডাটা রিসেট
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Owner Security & Ubuntu VPS Status + Password Change */}
        <section className="lg:col-span-5 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0f766e]" />
            <h2 className="text-xs font-bold text-[#111827]">
              নিরাপত্তা, পাসওয়ার্ড ও Ubuntu VPS স্ট্যাটাস
            </h2>
          </div>

          <div className="p-4 space-y-3 text-xs">
            <div className="divide-y divide-[#e5e7eb] border border-[#e5e7eb] rounded-[4px]">
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[#4b5563]">স্টোরেজ মোড:</span>
                <span
                  className={`font-semibold rounded-[4px] border px-1.5 py-0.5 text-[10px] ${
                    authMode === "vps-server"
                      ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
                      : "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                  }`}
                >
                  {authMode === "vps-server"
                    ? "Ubuntu VPS (সেলফ-হোস্টেড)"
                    : "Local Storage (প্রিভিউ মোড)"}
                </span>
              </div>
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[#4b5563]">সিঙ্ক অবস্থা:</span>
                <span className="font-mono text-[#111827] font-medium">
                  {syncStatus}
                </span>
              </div>
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[#4b5563]">
                  পাসওয়ার্ড লক (Rate Limited):
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[#111827]">
                  {ownerEmailConfigured ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#15803d]" />
                      <span>চালু আছে (সুরক্ষিত)</span>
                    </>
                  ) : (
                    <span className="text-[#b45309]">সেট করা হয়নি</span>
                  )}
                </span>
              </div>
              {userEmail && (
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#4b5563]">বর্তমান অ্যাকাউন্ট:</span>
                  <span className="font-mono text-[#111827]">{userEmail}</span>
                </div>
              )}
            </div>

            {authMode === "vps-server" ? (
              <>
                {/* Safe Owner Password Change Form */}
                <form
                  onSubmit={handleChangePassword}
                  className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 space-y-2"
                >
                  <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#0f766e]" />
                    পাসওয়ার্ড পরিবর্তন করুন (নিরাপদ scrypt হ্যাশ)
                  </div>
                  <input
                    type="password"
                    className="ledger-input bg-white"
                    placeholder="বর্তমান পাসওয়ার্ড"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    required={ownerEmailConfigured}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      className="ledger-input bg-white"
                      placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <input
                      type="password"
                      className="ledger-input bg-white"
                      placeholder="নতুন পাসওয়ার্ড পুনরায়"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </div>
                  {passwordError && (
                    <div className="text-[11px] text-[#b91c1c] font-medium">
                      {passwordError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={passwordSaving}
                    className="ledger-btn-primary w-full text-xs py-1.5"
                    id="change-password-btn"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {passwordSaving
                      ? "সংরক্ষণ হচ্ছে..."
                      : "নতুন পাসওয়ার্ড সংরক্ষণ করুন"}
                  </button>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={signOutOwner}
                    className="ledger-btn-secondary w-full text-xs"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    সাইন-আউট করুন
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOutAllDevices}
                    disabled={revokingSessions}
                    className="ledger-btn-danger w-full text-xs disabled:opacity-50"
                    id="signout-all-devices-btn"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {revokingSessions ? "বাতিল হচ্ছে..." : "সব ডিভাইস থেকে লগআউট"}
                  </button>
                </div>
              </>
            ) : (
              <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 space-y-2 text-[11px] text-[#4b5563]">
                <p className="font-semibold text-[#111827]">
                  Ubuntu VPS-এ পাসওয়ার্ড লক চালু করতে:
                </p>
                <p>
                  আপনার VPS-এর প্রজেক্ট ফোল্ডারে{" "}
                  <code className="font-mono text-[#111827]">.env.local</code>{" "}
                  ফাইলে{" "}
                  <code className="font-mono text-[#111827]">
                    OWNER_PASSWORD
                  </code>{" "}
                  এবং{" "}
                  <code className="font-mono text-[#111827]">
                    SESSION_SECRET
                  </code>{" "}
                  সেট করে সার্ভিস রিস্টার্ট করুন।
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewLocked(true)}
                  className="ledger-btn-secondary w-full text-xs mt-1"
                >
                  <Lock className="w-3.5 h-3.5" />
                  মালিক লক স্ক্রিন প্রিভিউ করুন
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Shop Profile, Thermal Printer & WhatsApp Template Configuration */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5">
          <h2 className="text-xs font-bold text-[#111827]">
            দোকান, থার্মাল প্রিন্টার (58mm/80mm) ও WhatsApp রিসিপ্ট টেমপ্লেট
          </h2>
        </div>

        <form onSubmit={handleSaveShopInfo} className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-[#111827] mb-1">
                দোকানের নাম
              </label>
              <input
                type="text"
                className="ledger-input"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111827] mb-1">
                ঠিকানা
              </label>
              <input
                type="text"
                className="ledger-input"
                value={shopLocation}
                onChange={(e) => setShopLocation(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111827] mb-1">
                দোকানের ফোন নম্বর
              </label>
              <input
                type="text"
                className="ledger-input num"
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-[#111827] mb-1">
                ডিফল্ট থার্মাল পেপার
              </label>
              <select
                className="ledger-select w-full num"
                value={thermalPaperWidth}
                onChange={(e) =>
                  setThermalPaperWidth(e.target.value as ThermalPaperWidth)
                }
              >
                <option value="58mm">58mm (ছোট থার্মাল রোল)</option>
                <option value="80mm">80mm (বড় থার্মাল রোল)</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-semibold text-[#111827]">
                গুগল ম্যাপস লোকেশন লিংক (Google Maps URL)
              </label>
              {shopMapUrl.trim() && (
                <a
                  href={shopMapUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-[#0f766e] hover:underline"
                >
                  ম্যাপে দেখুন ↗
                </a>
              )}
            </div>
            <input
              type="url"
              className="ledger-input num"
              placeholder="https://maps.app.goo.gl/..."
              value={shopMapUrl}
              onChange={(e) => setShopMapUrl(e.target.value)}
            />
          </div>

          <div>
            <label className="block font-semibold text-[#111827] mb-1">
              ডিফল্ট ওয়ারেন্টি শর্তাবলি
            </label>
            <input
              type="text"
              className="ledger-input"
              value={defaultCondition}
              onChange={(e) => setDefaultCondition(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-[#111827]">
                WhatsApp রিসিপ্ট টেমপ্লেট (কাস্টমাইজযোগ্য)
              </label>
              <button
                type="button"
                onClick={() =>
                  setWhatsappTemplate(DEFAULT_WHATSAPP_RECEIPT_TEMPLATE)
                }
                className="text-[11px] font-semibold text-[#0f766e] hover:underline cursor-pointer"
              >
                ডিফল্ট টেমপ্লেট রিসেট
              </button>
            </div>
            <textarea
              rows={5}
              className="ledger-input font-mono text-[11px] leading-relaxed"
              value={whatsappTemplate}
              onChange={(e) => setWhatsappTemplate(e.target.value)}
              id="whatsapp-template-textarea"
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {WHATSAPP_TEMPLATE_PLACEHOLDERS.map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() =>
                    setWhatsappTemplate((prev) => `${prev} ${token}`)
                  }
                  className="font-mono text-[10px] px-1.5 py-0.5 border border-[#d1d5db] rounded-[3px] bg-[#f9fafb] text-[#4b5563] hover:bg-[#f3f4f6] cursor-pointer"
                  title="টেমপ্লেটে যোগ করুন"
                >
                  {token}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[#e5e7eb]">
            <button type="submit" className="ledger-btn-primary text-xs">
              <Save className="w-3.5 h-3.5" />
              দোকানের তথ্য সংরক্ষণ করুন
            </button>
          </div>
        </form>
      </section>

      {/* Live VPS Server & DB Write-Permission Monitor */}
      <VpsHealthPanel />

      {/* Ubuntu VPS Server Snapshots & Storage Health */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-[#0f766e]" />
            Ubuntu VPS সার্ভার স্ন্যাপশট ও স্টোরেজ হেলথ (./data/backups/)
          </h2>
          {authMode === "vps-server" && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCreateServerSnapshot}
                disabled={backupActionBusy !== null}
                className="ledger-btn-primary py-1 px-2.5 text-[11px] disabled:opacity-50"
                id="create-server-snapshot-btn"
              >
                <Database className="w-3 h-3" />
                {backupActionBusy === "create"
                  ? "তৈরি হচ্ছে..."
                  : "এখনই স্ন্যাপশট নিন"}
              </button>
              <button
                type="button"
                onClick={fetchServerBackups}
                disabled={backupsLoading}
                className="ledger-btn-secondary py-1 px-2 text-[11px]"
              >
                <RefreshCw
                  className={`w-3 h-3 ${backupsLoading ? "animate-spin" : ""}`}
                />
                রিফ্রেশ
              </button>
            </div>
          )}
        </div>

        {authMode !== "vps-server" ? (
          <div className="p-4 text-xs text-[#4b5563]">
            সার্ভার-সাইড অটো স্ন্যাপশট (<code className="font-mono">./data/backups/</code>) Ubuntu VPS মোডে স্বয়ংক্রিয়ভাবে চালু থাকে।
          </div>
        ) : (
          <div className="divide-y divide-[#e5e7eb]">
            {serverHealth && (
              <div className="grid grid-cols-3 border-b border-[#d1d5db] text-xs">
                <div className="p-3 border-r border-[#d1d5db]">
                  <div className="text-[11px] text-[#4b5563]">মূল ডেটাবেজ সাইজ</div>
                  <div className="num font-bold text-[#111827] mt-0.5">
                    {formatBytesClient(serverHealth.dbSizeBytes)}
                  </div>
                </div>
                <div className="p-3 border-r border-[#d1d5db]">
                  <div className="text-[11px] text-[#4b5563]">সার্ভার স্ন্যাপশট</div>
                  <div className="num font-bold text-[#0f766e] mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>
                      {serverHealth.backupCount}টি ({formatBytesClient(serverHealth.totalBackupBytes)})
                    </span>
                    {snapshotSummary.corruptCount > 0 && (
                      <span className="rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#b91c1c]">
                        {snapshotSummary.corruptCount}টি করাপ্ট
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-[#4b5563]">সর্বশেষ সেভ (UTC)</div>
                  <div className="num font-medium text-[#111827] mt-0.5 truncate">
                    {serverHealth.dbUpdatedAt
                      ? serverHealth.dbUpdatedAt.replace("T", " ").slice(0, 19)
                      : "—"}
                  </div>
                </div>
              </div>
            )}

            {!serverHealth || serverHealth.backups.length === 0 ? (
              <div className="p-4 text-xs text-[#4b5563]">
                এখনো কোনো সার্ভার স্ন্যাপশট পাওয়া যায়নি।
              </div>
            ) : (
              <div className="overflow-x-auto ledger-scroll">
                <table className="w-full text-xs text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                      <th className="px-3 py-2 font-semibold">স্ন্যাপশট ফাইল ও SHA-256</th>
                      <th className="px-3 py-2 font-semibold">অবস্থা</th>
                      <th className="px-3 py-2 font-semibold">তারিখ ও সময় (UTC)</th>
                      <th className="px-3 py-2 font-semibold">রেকর্ড (জব / লেনদেন / পার্টস)</th>
                      <th className="px-3 py-2 font-semibold text-right">সাইজ</th>
                      <th className="px-3 py-2 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {serverHealth.backups.slice(0, 15).map((snap) => {
                      const isValid = snap.isValid !== false;
                      const deletable = canDeleteServerSnapshot(
                        snap,
                        snapshotSummary.validCount
                      );
                      const isDeleting =
                        backupActionBusy === `delete:${snap.filename}`;
                      return (
                        <tr key={snap.filename} className="hover:bg-[#f9fafb]">
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="font-mono font-semibold text-[#0f766e]">
                              {snap.filename}
                            </div>
                            {snap.sha256Short && (
                              <div className="font-mono text-[10px] text-[#6b7280] mt-0.5">
                                SHA-256: #{snap.sha256Short}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                                isValid
                                  ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
                                  : "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                              }`}
                            >
                              {isValid ? "বৈধ" : "করাপ্ট"}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#4b5563] whitespace-nowrap">
                            {snap.updatedAt.replace("T", " ").slice(0, 19)}
                          </td>
                          <td className="px-3 py-2 num text-[#111827] whitespace-nowrap">
                            {isValid
                              ? `${snap.jobCount} জব · ${snap.transactionCount} লেনদেন · ${snap.partCount} পার্টস`
                              : "JSON ফরম্যাট ত্রুটিপূর্ণ"}
                          </td>
                          <td className="px-3 py-2 text-right num text-[#4b5563] whitespace-nowrap">
                            {formatBytesClient(snap.sizeBytes)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={`/api/backups?download=${encodeURIComponent(snap.filename)}`}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] text-[#111827] hover:bg-[#f3f4f6]"
                              >
                                <Download className="w-3 h-3" />
                                ডাউনলোড
                              </a>
                              <button
                                type="button"
                                disabled={backupActionBusy !== null || !isValid}
                                title={
                                  isValid
                                    ? "এই স্ন্যাপশট থেকে রিস্টোর করুন"
                                    : "করাপ্ট স্ন্যাপশট রিস্টোর করা যাবে না"
                                }
                                onClick={() =>
                                  handleRestoreServerSnapshot(snap.filename)
                                }
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-2 py-1 text-[11px] font-semibold text-[#b45309] hover:bg-[#fef3c7] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <RotateCcw className="w-3 h-3" />
                                {backupActionBusy === snap.filename
                                  ? "রিস্টোর হচ্ছে..."
                                  : "রিস্টোর"}
                              </button>
                              <button
                                type="button"
                                disabled={backupActionBusy !== null || !deletable}
                                title={
                                  deletable
                                    ? "স্ন্যাপশট ডিলিট করুন"
                                    : "শেষ বৈধ স্ন্যাপশট ডিলিট করা যাবে না"
                                }
                                onClick={() =>
                                  handleDeleteServerSnapshot(snap.filename)
                                }
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-2 py-1 text-[11px] font-semibold text-[#b91c1c] hover:bg-[#fee2e2] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3 h-3" />
                                {isDeleting ? "মুছছে..." : "ডিলিট"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Ledger Data Integrity & Bookkeeping Health Auditor */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              লেজার ডেটা ইন্টিগ্রিটি ও বুককিপিং হেলথ অডিট (Data Health Check)
            </h2>
            <p className="text-[11px] text-[#4b5563] mt-0.5 num">
              মোট {dataHealthReport.totalCheckedRecords}টি রেকর্ড স্ক্যান করা হয়েছে (জব, ক্যাশবুক ও ইনভেন্টরি)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`px-2 py-0.5 rounded-[4px] font-bold border num ${
                dataHealthReport.grade === "EXCELLENT"
                  ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                  : dataHealthReport.grade === "GOOD"
                  ? "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
                  : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
              }`}
            >
              হেলথ স্কোর: {dataHealthReport.score}/100
            </span>
          </div>
        </div>

        {/* Summary Filter Strip */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-white flex flex-wrap items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setAuditSeverityFilter("all")}
            className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
              auditSeverityFilter === "all"
                ? "bg-[#0f766e] text-white border-[#0f766e]"
                : "bg-[#f9fafb] text-[#374151] border-[#d1d5db] hover:bg-[#f3f4f6]"
            }`}
          >
            সব ({dataHealthReport.issues.length})
          </button>
          <button
            type="button"
            onClick={() => setAuditSeverityFilter("critical")}
            className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
              auditSeverityFilter === "critical"
                ? "bg-[#b91c1c] text-white border-[#b91c1c]"
                : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
            }`}
          >
            জরুরি ({dataHealthReport.criticalCount})
          </button>
          <button
            type="button"
            onClick={() => setAuditSeverityFilter("warning")}
            className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
              auditSeverityFilter === "warning"
                ? "bg-[#b45309] text-white border-[#b45309]"
                : "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
            }`}
          >
            সতর্কতা ({dataHealthReport.warningCount})
          </button>
          <button
            type="button"
            onClick={() => setAuditSeverityFilter("info")}
            className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
              auditSeverityFilter === "info"
                ? "bg-[#374151] text-white border-[#374151]"
                : "bg-[#f3f4f6] text-[#4b5563] border-[#d1d5db]"
            }`}
          >
            তথ্য ({dataHealthReport.infoCount})
          </button>
        </div>

        {filteredHealthIssues.length === 0 ? (
          <div className="px-4 py-5 text-xs text-[#15803d] flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {dataHealthReport.issues.length === 0
                ? "দারুণ! আপনার জব, ক্যাশবুক ও ইনভেন্টরি ডেটায় কোনো অসামঞ্জস্য পাওয়া যায়নি।"
                : "এই ফিল্টারে কোনো সমস্যা নেই।"}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto ledger-scroll">
            <table className="w-full text-xs text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                  <th className="px-3 py-2 font-semibold">গুরুত্ব</th>
                  <th className="px-3 py-2 font-semibold">রেকর্ড</th>
                  <th className="px-3 py-2 font-semibold">সমস্যা</th>
                  <th className="px-3 py-2 font-semibold">বিস্তারিত</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filteredHealthIssues.slice(0, 20).map((issue) => (
                  <tr key={issue.id} className="hover:bg-[#f9fafb]">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                          issue.severity === "critical"
                            ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                            : issue.severity === "warning"
                            ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                            : "border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]"
                        }`}
                      >
                        {issue.severity === "critical"
                          ? "জরুরি"
                          : issue.severity === "warning"
                          ? "সতর্কতা"
                          : "তথ্য"}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-[#0f766e] whitespace-nowrap">
                      {issue.recordId}
                    </td>
                    <td className="px-3 py-2 font-semibold text-[#111827] whitespace-nowrap">
                      {issue.titleBn}
                    </td>
                    <td className="px-3 py-2 text-[#4b5563]">
                      {issue.detailBn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Server-Side Security Audit Log */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#0f766e]" />
            সার্ভার সিকিউরিটি অডিট লগ (ডিলিট, রিস্টোর, পাসওয়ার্ড ও লগইন রেকর্ড)
          </h2>
          {authMode === "vps-server" && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportAuditCsv}
                disabled={filteredServerAuditLogs.length === 0}
                className="ledger-btn-secondary py-1 px-2 text-[11px] disabled:opacity-50"
                id="export-audit-csv-btn"
              >
                <Download className="w-3 h-3" />
                অডিট CSV
              </button>
              <button
                type="button"
                onClick={fetchAuditLogs}
                disabled={auditLoading}
                className="ledger-btn-secondary py-1 px-2 text-[11px]"
              >
                <RefreshCw
                  className={`w-3 h-3 ${auditLoading ? "animate-spin" : ""}`}
                />
                রিফ্রেশ
              </button>
            </div>
          )}
        </div>

        {authMode !== "vps-server" ? (
          <div className="p-4 text-xs text-[#4b5563]">
            সার্ভার-সাইড অডিট লগ (<code className="font-mono">./data/audit-log.json</code>) Ubuntu VPS মোডে স্বয়ংক্রিয়ভাবে চালু থাকে।
          </div>
        ) : auditLogs.length === 0 ? (
          <div className="p-4 text-xs text-[#4b5563]">
            এখনো কোনো অডিট লগ রেকর্ড হয়নি।
          </div>
        ) : (
          <div>
            {/* Audit Filter & Search Strip */}
            <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-white flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setServerAuditSeverity("all")}
                  className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
                    serverAuditSeverity === "all"
                      ? "bg-[#0f766e] text-white border-[#0f766e]"
                      : "bg-[#f9fafb] text-[#374151] border-[#d1d5db] hover:bg-[#f3f4f6]"
                  }`}
                >
                  সব ({serverAuditSummary.total})
                </button>
                <button
                  type="button"
                  onClick={() => setServerAuditSeverity("critical")}
                  className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
                    serverAuditSeverity === "critical"
                      ? "bg-[#b91c1c] text-white border-[#b91c1c]"
                      : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                  }`}
                >
                  জরুরি ({serverAuditSummary.criticalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setServerAuditSeverity("warning")}
                  className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
                    serverAuditSeverity === "warning"
                      ? "bg-[#b45309] text-white border-[#b45309]"
                      : "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
                  }`}
                >
                  সতর্কতা ({serverAuditSummary.warningCount})
                </button>
                <button
                  type="button"
                  onClick={() => setServerAuditSeverity("info")}
                  className={`px-2 py-0.5 rounded-[4px] border font-semibold cursor-pointer num ${
                    serverAuditSeverity === "info"
                      ? "bg-[#374151] text-white border-[#374151]"
                      : "bg-[#f3f4f6] text-[#4b5563] border-[#d1d5db]"
                  }`}
                >
                  তথ্য ({serverAuditSummary.infoCount})
                </button>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={serverAuditQuery}
                  onChange={(e) => setServerAuditQuery(e.target.value)}
                  placeholder="অ্যাকশন, বিবরণ বা IP খুঁজুন..."
                  className="ledger-input pl-8 py-1 text-[11px]"
                  id="server-audit-search-input"
                />
              </div>
            </div>

            {filteredServerAuditLogs.length === 0 ? (
              <div className="p-4 text-xs text-[#4b5563]">
                এই ফিল্টার বা সার্চে কোনো অডিট লগ পাওয়া যায়নি।
              </div>
            ) : (
              <div className="overflow-x-auto ledger-scroll">
                <table className="w-full text-xs text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                      <th className="px-3 py-2 font-semibold">সময় (UTC)</th>
                      <th className="px-3 py-2 font-semibold">অ্যাকশন</th>
                      <th className="px-3 py-2 font-semibold">বিবরণ</th>
                      <th className="px-3 py-2 font-semibold">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {filteredServerAuditLogs.map((entry) => {
                      const badgeStyle =
                        entry.severity === "critical"
                          ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                          : entry.severity === "warning"
                          ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                          : "border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]";
                      return (
                        <tr key={entry.id} className="hover:bg-[#f9fafb]">
                          <td className="px-3 py-2 font-mono text-[11px] text-[#4b5563] whitespace-nowrap">
                            {entry.timestamp.replace("T", " ").slice(0, 19)}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${badgeStyle}`}
                            >
                              {getAuditActionLabel(entry.action)}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-[#111827]">
                            {entry.summary}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#4b5563] whitespace-nowrap">
                            {entry.ip}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      <WorkshopAssetsPanel />
    </div>
  );
}

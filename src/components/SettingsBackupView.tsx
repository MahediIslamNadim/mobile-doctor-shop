"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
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
import {
  DEFAULT_WHATSAPP_RECEIPT_TEMPLATE,
  LedgerBackupPayload,
  ThermalPaperWidth,
} from "@/lib/types";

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

  const [shopName, setShopName] = useState(settings.shop_name);
  const [shopLocation, setShopLocation] = useState(settings.shop_location);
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
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShopName(settings.shop_name);
    setShopLocation(settings.shop_location);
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
      shop_phone: shopPhone.trim(),
      default_warranty_condition: defaultCondition.trim(),
      thermal_paper_width: thermalPaperWidth,
      whatsapp_receipt_template:
        whatsappTemplate.trim() || DEFAULT_WHATSAPP_RECEIPT_TEMPLATE,
    });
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
  };

  return (
    <div className="space-y-4">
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

        {/* Owner Security & Ubuntu VPS Status */}
        <section className="lg:col-span-5 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0f766e]" />
            <h2 className="text-xs font-bold text-[#111827]">
              নিরাপত্তা ও Ubuntu VPS স্ট্যাটাস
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
                  পাসওয়ার্ড লক (OWNER_PASSWORD):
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

            {authMode === "local-preview" ? (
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
                  সেট করে সার্ভিস রিস্টার্ট করুন। প্রতিদিন অটোমেটিক ব্যাকআপ{" "}
                  <code className="font-mono text-[#111827]">
                    ./data/backups/
                  </code>{" "}
                  ফোল্ডারে জমা হয়।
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
            ) : (
              <button
                type="button"
                onClick={signOutOwner}
                className="ledger-btn-danger w-full text-xs"
              >
                <Lock className="w-3.5 h-3.5" />
                সাইন-আউট করুন
              </button>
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
    </div>
  );
}

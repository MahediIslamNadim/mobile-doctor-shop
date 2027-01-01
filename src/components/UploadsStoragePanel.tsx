"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import type { UploadsStorageReport } from "@/lib/serverUploads";

function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadsStoragePanel() {
  const { authMode, showToast } = useLedger();
  const [report, setReport] = useState<UploadsStorageReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [pruning, setPruning] = useState(false);

  const fetchReport = useCallback(async () => {
    if (authMode !== "vps-server") return;
    setLoading(true);
    try {
      const res = await fetch("/api/uploads", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { report?: UploadsStorageReport };
        if (data.report) {
          setReport(data.report);
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [authMode]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handlePruneOrphans = async () => {
    if (!report || report.eligibleOrphanCount <= 0) return;
    if (
      !window.confirm(
        `আপনি কি নিশ্চিতভাবে ${report.eligibleOrphanCount}টি অব্যবহৃত (অরফান) ছবি (${formatBytes(report.eligibleOrphanBytes)}) VPS ডিস্ক থেকে মুছে ফেলতে চান? কোনো সক্রিয় জবের ছবি মুছবে না।`
      )
    ) {
      return;
    }

    setPruning(true);
    try {
      const res = await fetch("/api/uploads", { method: "DELETE" });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: UploadsStorageReport;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || "অরফান ছবি ক্লিনআপ করা যায়নি।", "error");
      } else {
        if (data.report) {
          setReport(data.report);
        }
        showToast(data.message || "অরফান ছবি ক্লিনআপ সম্পন্ন হয়েছে।");
      }
    } catch {
      showToast("সার্ভারের সাথে সংযোগ করা যায়নি।", "error");
    } finally {
      setPruning(false);
    }
  };

  return (
    <section
      id="uploads-storage-panel"
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
    >
      <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-[#0f766e]" />
            ড্যামেজ-প্রুফ ফটো স্টোরেজ ও অরফান ক্লিনআপ (./data/uploads/)
          </h2>
          <p className="text-[11px] text-[#4b5563] mt-0.5">
            কোনো জবে ব্যবহৃত নয় এমন ১ ঘণ্টার বেশি পুরনো অব্যবহৃত ছবি নিরাপদে মুছে VPS ডিস্ক খালি রাখুন।
          </p>
        </div>

        {authMode === "vps-server" && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading || pruning}
              onClick={() => void fetchReport()}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#374151] hover:bg-[#f3f4f6] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3 h-3 ${loading ? "animate-spin" : ""}`}
              />
              রিফ্রেশ
            </button>
            <button
              type="button"
              disabled={
                pruning || !report || report.eligibleOrphanCount <= 0
              }
              onClick={() => void handlePruneOrphans()}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-semibold text-[#b91c1c] hover:bg-[#fee2e2] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3 h-3" />
              {pruning
                ? "ক্লিনআপ হচ্ছে..."
                : `অরফান ছবি ক্লিনআপ (${report?.eligibleOrphanCount ?? 0})`}
            </button>
          </div>
        )}
      </div>

      {authMode !== "vps-server" ? (
        <div className="p-4 text-xs text-[#4b5563]">
          ড্যামেজ-প্রুফ ফটো স্টোরেজ মনিটর শুধুমাত্র Ubuntu VPS সার্ভার মোডে সক্রিয় থাকে।
        </div>
      ) : !report ? (
        <div className="p-4 text-xs text-[#4b5563]">
          {loading
            ? "ফটো স্টোরেজ স্ক্যান হচ্ছে..."
            : "ফটো স্টোরেজ তথ্য পাওয়া যায়নি।"}
        </div>
      ) : (
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-[4px] border border-[#e5e7eb] bg-[#f9fafb] p-2.5">
              <div className="text-[10px] font-semibold text-[#6b7280]">
                মোট আপলোড ছবি
              </div>
              <div className="mt-1 font-bold text-[#111827] num">
                {report.totalFiles}টি ({formatBytes(report.totalBytes)})
              </div>
            </div>
            <div className="rounded-[4px] border border-[#bbf7d0] bg-[#ecfdf5] p-2.5">
              <div className="text-[10px] font-semibold text-[#15803d]">
                সক্রিয় জবে ব্যবহৃত
              </div>
              <div className="mt-1 font-bold text-[#15803d] num">
                {report.referencedFiles}টি ({formatBytes(report.referencedBytes)})
              </div>
            </div>
            <div className="rounded-[4px] border border-[#fde68a] bg-[#fffbeb] p-2.5">
              <div className="text-[10px] font-semibold text-[#b45309]">
                অরফান (অব্যবহৃত) ছবি
              </div>
              <div className="mt-1 font-bold text-[#b45309] num">
                {report.orphanFiles}টি ({formatBytes(report.orphanBytes)})
              </div>
            </div>
            <div
              className={`rounded-[4px] border p-2.5 ${
                report.missingReferenced.length > 0
                  ? "border-[#fecaca] bg-[#fef2f2]"
                  : "border-[#e5e7eb] bg-[#f9fafb]"
              }`}
            >
              <div
                className={`text-[10px] font-semibold ${
                  report.missingReferenced.length > 0
                    ? "text-[#b91c1c]"
                    : "text-[#6b7280]"
                }`}
              >
                অনুপস্থিত (Missing) ছবি
              </div>
              <div
                className={`mt-1 font-bold num ${
                  report.missingReferenced.length > 0
                    ? "text-[#b91c1c]"
                    : "text-[#111827]"
                }`}
              >
                {report.missingReferenced.length}টি
              </div>
            </div>
          </div>

          {report.missingReferenced.length > 0 && (
            <div className="rounded-[4px] border border-[#fecaca] bg-[#fef2f2] p-2.5 text-[11px] text-[#991b1b] space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                সতর্কতা: নিচের জবগুলোর ছবির ফাইল ./data/uploads/ ফোল্ডারে পাওয়া যায়নি
              </div>
              <div className="flex flex-wrap gap-1.5">
                {report.missingReferenced.map((item) => (
                  <span
                    key={item.filename}
                    className="rounded-[4px] border border-[#fecaca] bg-white px-2 py-0.5 font-mono text-[10px] text-[#b91c1c]"
                  >
                    {item.jobIds.join(", ")} → {item.filename}
                  </span>
                ))}
              </div>
            </div>
          )}

          {report.orphans.length > 0 ? (
            <div className="overflow-x-auto border border-[#e5e7eb] rounded-[4px]">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead>
                  <tr className="bg-[#f9fafb] border-b border-[#e5e7eb] text-[#4b5563]">
                    <th className="py-1.5 px-2.5 font-semibold">অরফান ফাইল</th>
                    <th className="py-1.5 px-2.5 font-semibold text-right">
                      সাইজ
                    </th>
                    <th className="py-1.5 px-2.5 font-semibold text-right">
                      বয়স
                    </th>
                    <th className="py-1.5 px-2.5 font-semibold text-right">
                      অবস্থা
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {report.orphans.slice(0, 12).map((orphan) => (
                    <tr key={orphan.filename} className="hover:bg-[#f9fafb]">
                      <td className="py-1.5 px-2.5 font-mono text-[#111827]">
                        {orphan.filename}
                      </td>
                      <td className="py-1.5 px-2.5 text-right num text-[#374151]">
                        {formatBytes(orphan.sizeBytes)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right num text-[#4b5563]">
                        {orphan.ageMinutes >= 60
                          ? `${Math.floor(orphan.ageMinutes / 60)} ঘণ্টা`
                          : `${orphan.ageMinutes} মিনিট`}
                      </td>
                      <td className="py-1.5 px-2.5 text-right">
                        {orphan.eligibleForCleanup ? (
                          <span className="inline-block rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#b91c1c]">
                            ক্লিনআপ যোগ্য
                          </span>
                        ) : (
                          <span className="inline-block rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309]">
                            {report.minAgeMinutes} মিনিটের কম — সুরক্ষিত
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {report.orphans.length > 12 && (
                <div className="px-2.5 py-1.5 text-[10px] text-[#6b7280] bg-[#f9fafb] border-t border-[#e5e7eb] num">
                  আরও {report.orphans.length - 12}টি অরফান ফাইল আছে।
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[4px] border border-[#bbf7d0] bg-[#ecfdf5] px-3 py-2 text-[11px] font-medium text-[#15803d] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ডিস্কে কোনো অব্যবহৃত অরফান ছবি নেই — ./data/uploads/ সম্পূর্ণ পরিষ্কার।
            </div>
          )}
        </div>
      )}
    </section>
  );
}

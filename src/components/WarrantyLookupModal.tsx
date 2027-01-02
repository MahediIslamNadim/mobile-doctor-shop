"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Printer,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatDateTime } from "@/lib/format";
import { normalizeSearchText } from "@/lib/textNormalize";
import { sanitizePhotoUrl } from "@/lib/photoEvidence";
import { RepairJob } from "@/lib/types";
import {
  buildWarrantyRegister,
  exportWarrantyRegisterCsv,
  filterWarrantyRegister,
  WarrantyFilterTab,
  WarrantyRegisterItem,
} from "@/lib/warrantyRegister";
import { PhotoEvidenceModal } from "./PhotoEvidenceModal";

interface WarrantyLookupModalProps {
  open: boolean;
  onClose: () => void;
  onEditJob: (job: RepairJob) => void;
  onOpenReceipt: (job: RepairJob) => void;
}

export function WarrantyLookupModal({
  open,
  onClose,
  onEditJob,
  onOpenReceipt,
}: WarrantyLookupModalProps) {
  const { jobs, jobEvents } = useLedger();
  const [query, setQuery] = useState("");
  const [filterTab, setFilterTab] = useState<WarrantyFilterTab>("all");
  const [photoJob, setPhotoJob] = useState<RepairJob | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const summary = useMemo(
    () => buildWarrantyRegister(jobs, jobEvents),
    [jobs, jobEvents]
  );

  const filteredItems = useMemo(
    () => filterWarrantyRegister(summary.items, query, filterTab),
    [summary.items, query, filterTab]
  );

  const exactVerifyItem = useMemo<WarrantyRegisterItem | null>(() => {
    const q = normalizeSearchText(query);
    if (!q) return null;
    const exact = summary.items.find(
      (i) =>
        normalizeSearchText(i.sealCode) === q ||
        normalizeSearchText(i.job.id) === q ||
        (i.job.imei && normalizeSearchText(i.job.imei) === q)
    );
    if (exact) return exact;
    if (filteredItems.length === 1) return filteredItems[0];
    return null;
  }, [query, summary.items, filteredItems]);

  if (!open) return null;

  const handleDownloadCsv = () => {
    const csv = exportWarrantyRegisterCsv(filteredItems);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mobile-doctor-warranty-register-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderStatusBadge = (item: WarrantyRegisterItem) => {
    if (item.state === "active") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[11px] font-semibold bg-[#f0fdf4] text-[#15803d] border border-[#bbf7d0] num">
          <CheckCircle2 className="w-3 h-3" />
          বৈধ (বাকি {item.daysRemaining} দিন)
        </span>
      );
    }
    if (item.state === "expiring_soon") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[11px] font-semibold bg-[#fffbeb] text-[#b45309] border border-[#fde68a] num">
          <AlertTriangle className="w-3 h-3" />
          শীঘ্রই শেষ (বাকি {item.daysRemaining} দিন)
        </span>
      );
    }
    if (item.state === "expired") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[11px] font-semibold bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca] num">
          <XCircle className="w-3 h-3" />
          মেয়াদ শেষ ({Math.abs(item.daysRemaining ?? 0)} দিন আগে)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[11px] font-semibold bg-[#f3f4f6] text-[#4b5563] border border-[#d1d5db]">
        <Clock className="w-3 h-3" />
        ডেলিভারির অপেক্ষায় ({item.job.warranty_days} দিন)
      </span>
    );
  };

  const tabs: { key: WarrantyFilterTab; label: string; count: number }[] = [
    { key: "all", label: "সকল", count: summary.totalTracked },
    { key: "active", label: "অ্যাক্টিভ", count: summary.activeCount },
    {
      key: "expiring_soon",
      label: "শীঘ্রই শেষ",
      count: summary.expiringSoonCount,
    },
    { key: "expired", label: "মেয়াদ শেষ", count: summary.expiredCount },
    { key: "claimed", label: "ক্লেইম হয়েছে", count: summary.claimedJobsCount },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ওয়ারেন্টি ও সিল কোড ভেরিফায়ার"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#f9fafb] border-b border-[#d1d5db] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#0f766e] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-[#111827] truncate">
                ওয়ারেন্টি ও সিল কোড ভেরিফায়ার (Warranty & Seal Register)
              </h2>
              <p className="text-[11px] text-[#4b5563] truncate">
                সিল কোড, জব আইডি, ফোন বা IMEI দিয়ে তাৎক্ষণিক ওয়ারেন্টি যাচাই করুন
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={filteredItems.length === 0}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              CSV এক্সপোর্ট
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-secondary p-1.5"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4 text-[#4b5563]" />
            </button>
          </div>
        </div>

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#d1d5db] border-b border-[#d1d5db] bg-[#f9fafb]">
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">মোট অ্যাক্টিভ ওয়ারেন্টি</div>
            <div className="text-[18px] font-bold num text-[#15803d] mt-0.5">
              {summary.activeCount}টি
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">শীঘ্রই শেষ (≤৭ দিন)</div>
            <div className="text-[18px] font-bold num text-[#b45309] mt-0.5">
              {summary.expiringSoonCount}টি
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">মেয়াদ শেষ</div>
            <div className="text-[18px] font-bold num text-[#4b5563] mt-0.5">
              {summary.expiredCount}টি
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">ওয়ারেন্টি ক্লেইম</div>
            <div className="text-[18px] font-bold num text-[#0f766e] mt-0.5">
              {summary.totalClaimsCount}টি
              <span className="text-[10px] font-normal text-[#6b7280] ml-1">
                ({summary.claimedJobsCount} জব)
              </span>
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="px-4 py-2.5 border-b border-[#d1d5db] bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[230px]">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="সিল কোড (MD-...), জব আইডি, ফোন, মডেল বা IMEI লিখুন..."
              className="ledger-input w-full pl-8 pr-7 py-1.5 text-xs"
              id="warranty-lookup-input"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6b7280] hover:text-[#111827]"
                aria-label="সার্চ মুছুন"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilterTab(t.key)}
                className={`px-2.5 py-1 rounded-[4px] text-[11px] font-semibold border cursor-pointer ${
                  filterTab === t.key
                    ? "bg-[#0f766e] text-white border-[#0f766e]"
                    : "bg-white text-[#374151] border-[#d1d5db] hover:bg-[#f9fafb]"
                }`}
              >
                {t.label}{" "}
                <span className="num opacity-80">({t.count})</span>
              </button>
            ))}
          </div>
        </div>

        {/* Instant Verification Banner when exact or single match found */}
        {exactVerifyItem && (
          <div
            className={`px-4 py-3 border-b border-[#d1d5db] flex flex-wrap items-center justify-between gap-3 ${
              exactVerifyItem.state === "active"
                ? "bg-[#f0fdf4]"
                : exactVerifyItem.state === "expiring_soon"
                  ? "bg-[#fffbeb]"
                  : exactVerifyItem.state === "expired"
                    ? "bg-[#fef2f2]"
                    : "bg-[#f9fafb]"
            }`}
          >
            <div className="space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-[#111827]">
                  সিল: {exactVerifyItem.sealCode}
                </span>
                <span className="text-[#4b5563]">•</span>
                <span className="font-semibold text-[#111827]">
                  {exactVerifyItem.job.device_model} ({exactVerifyItem.job.problem})
                </span>
                {renderStatusBadge(exactVerifyItem)}
              </div>
              <div className="text-[11px] text-[#374151]">
                কাস্টমার: <strong>{exactVerifyItem.job.customer_name}</strong> (
                <span className="num">{exactVerifyItem.job.customer_phone}</span>)
                {exactVerifyItem.expiresAt && (
                  <>
                    {" "}
                    · মেয়াদ:{" "}
                    <span className="num font-semibold">
                      {formatDateTime(exactVerifyItem.expiresAt)}
                    </span>
                  </>
                )}
              </div>
              {exactVerifyItem.job.warranty_condition && (
                <div className="text-[11px] text-[#4b5563]">
                  শর্ত: {exactVerifyItem.job.warranty_condition}
                </div>
              )}
              {exactVerifyItem.claimCount > 0 && (
                <div className="text-[11px] text-[#b45309] font-semibold">
                  পূর্বের ওয়ারেন্টি ক্লেইম: {exactVerifyItem.claimCount} বার
                  {exactVerifyItem.lastClaimNote
                    ? ` — "${exactVerifyItem.lastClaimNote}"`
                    : ""}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {sanitizePhotoUrl(exactVerifyItem.job.photo_url) && (
                <button
                  type="button"
                  onClick={() => setPhotoJob(exactVerifyItem.job)}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] px-2.5 py-1.5 text-[11px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                  প্রুফ ছবি
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditJob(exactVerifyItem.job);
                }}
                className="ledger-btn-primary py-1.5 px-2.5 text-[11px]"
              >
                <ExternalLink className="w-3 h-3" />
                জব খুলুন
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReceipt(exactVerifyItem.job);
                }}
                className="ledger-btn-secondary py-1.5 px-2.5 text-[11px]"
              >
                <Printer className="w-3 h-3" />
                রশিদ
              </button>
            </div>
          </div>
        )}

        {/* Register Table */}
        <div className="flex-1 overflow-auto ledger-scroll">
          {filteredItems.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-[#6b7280]">
              কোনো ওয়ারেন্টি রেকর্ড পাওয়া যায়নি।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs min-w-[780px]">
              <thead className="sticky top-0 bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                <tr>
                  <th className="py-2 px-3">সিল / জব আইডি</th>
                  <th className="py-2 px-2">কাস্টমার ও ফোন</th>
                  <th className="py-2 px-2">ডিভাইস ও সমস্যা</th>
                  <th className="py-2 px-2">ওয়ারেন্টি স্ট্যাটাস</th>
                  <th className="py-2 px-2 text-center">ক্লেইম</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filteredItems.map((item) => (
                  <tr key={item.job.id} className="hover:bg-[#f9fafb]">
                    <td className="py-2 px-3">
                      <div className="font-mono font-bold text-[#111827]">
                        {item.sealCode}
                      </div>
                      <div className="text-[10px] font-mono text-[#6b7280]">
                        {item.job.id} · {item.job.warranty_days} দিন
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="font-semibold text-[#111827]">
                        {item.job.customer_name}
                      </div>
                      <div className="text-[11px] num text-[#4b5563]">
                        {item.job.customer_phone}
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="font-semibold text-[#111827]">
                        {item.job.device_model}
                      </div>
                      <div className="text-[11px] text-[#4b5563] truncate max-w-[200px]">
                        {item.job.problem}
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <div>{renderStatusBadge(item)}</div>
                      {item.expiresAt && (
                        <div className="text-[10px] text-[#6b7280] num mt-0.5">
                          শেষ: {item.expiresAt.slice(0, 10)}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center num">
                      {item.claimCount > 0 ? (
                        <span className="inline-block px-1.5 py-0.5 rounded-[3px] text-[11px] font-bold bg-[#fffbeb] text-[#b45309] border border-[#fde68a]">
                          {item.claimCount} বার
                        </span>
                      ) : (
                        <span className="text-[#9ca3af]">০</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {sanitizePhotoUrl(item.job.photo_url) && (
                          <button
                            type="button"
                            onClick={() => setPhotoJob(item.job)}
                            className="inline-flex items-center gap-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] py-1 px-2 text-[11px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer"
                            title="ড্যামেজ প্রুফ ছবি দেখুন"
                          >
                            <Camera className="w-3 h-3" />
                            প্রুফ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEditJob(item.job);
                          }}
                          className="ledger-btn-secondary py-1 px-2 text-[11px]"
                        >
                          জব
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenReceipt(item.job);
                          }}
                          className="ledger-btn-secondary py-1 px-2 text-[11px]"
                          title="রশিদ ও ওয়ারেন্টি স্লিপ"
                        >
                          <Printer className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <PhotoEvidenceModal job={photoJob} onClose={() => setPhotoJob(null)} />
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  ReceiptText,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, formatDateTime, todayDateKey, toShopDateKey } from "@/lib/format";
import {
  DEFAULT_PAGE_SIZE,
  PageSizeOption,
  paginateItems,
} from "@/lib/pagination";
import { RepairJob } from "@/lib/types";
import {
  buildWhatsAppUrl,
  evaluateWarranty,
  searchJobs,
} from "@/lib/warranty";
import {
  WarrantyFilterTab,
  buildQuickWarrantyChips,
  buildWarrantyRegister,
  exportWarrantyRegisterCsv,
  filterWarrantyRegister,
} from "@/lib/warrantyRegister";
import { sanitizePhotoUrl } from "@/lib/photoEvidence";
import { LedgerPaginationBar } from "./LedgerPaginationBar";
import { PhotoEvidenceModal } from "./PhotoEvidenceModal";
import { CustomerTypeBadge, JobStatusBadge } from "./StatusBadge";

interface WarrantyCheckerViewProps {
  onOpenReceipt: (job: RepairJob) => void;
  onEditJob: (job: RepairJob) => void;
}

export function WarrantyCheckerView({
  onOpenReceipt,
  onEditJob,
}: WarrantyCheckerViewProps) {
  const { jobs, jobEvents, settings, updateJobStatus, showToast } = useLedger();
  const [query, setQuery] = useState("");
  const [statusTab, setStatusTab] = useState<WarrantyFilterTab>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [photoModalJob, setPhotoModalJob] = useState<RepairJob | null>(null);

  const registerSummary = useMemo(
    () => buildWarrantyRegister(jobs, jobEvents),
    [jobs, jobEvents]
  );

  const filteredRegisterItems = useMemo(
    () => filterWarrantyRegister(registerSummary.items, query, statusTab),
    [registerSummary.items, query, statusTab]
  );

  const results = useMemo(() => {
    if (statusTab !== "all") {
      return filteredRegisterItems.map((item) => ({
        job: item.job,
        score: 0,
        reasons:
          item.state === "expiring_soon" && item.daysRemaining !== null
            ? [`${item.daysRemaining} দিন বাকি`]
            : item.claimCount > 0
              ? [`ক্লেইম: ${item.claimCount}বার`]
              : [],
      }));
    }
    if (!query.trim()) {
      return jobs.map((job) => ({ job, score: 0, reasons: [] }));
    }
    return searchJobs(jobs, query);
  }, [jobs, query, statusTab, filteredRegisterItems]);

  useEffect(() => {
    setPage(1);
  }, [query, statusTab]);

  const paginated = useMemo(
    () => paginateItems(results, page, pageSize),
    [results, page, pageSize]
  );

  const quickChips = useMemo(
    () => buildQuickWarrantyChips(registerSummary.items, jobs, 5),
    [registerSummary.items, jobs]
  );

  const handleExportCsv = () => {
    if (filteredRegisterItems.length === 0) return;
    const csv = exportWarrantyRegisterCsv(filteredRegisterItems);
    const filename = `mobile-doctor-warranty-${statusTab}-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`ওয়ারেন্টি রেজিস্টার CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  const hasActiveFilter = query.trim() !== "" || statusTab !== "all";

  return (
    <div className="space-y-4">
      {/* Warranty Register KPI Strip */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#d1d5db]">
          <button
            type="button"
            id="warranty-kpi-active"
            onClick={() => setStatusTab(statusTab === "active" ? "all" : "active")}
            className={`p-3 text-left cursor-pointer transition-colors ${
              statusTab === "active" ? "bg-[#f0fdf4]" : "hover:bg-[#f9fafb]"
            }`}
          >
            <div className="text-[11px] text-[#4b5563]">সচল ওয়ারেন্টি</div>
            <div className="num text-lg font-bold text-[#15803d] mt-0.5">
              {registerSummary.activeCount}টি
            </div>
          </button>
          <button
            type="button"
            id="warranty-kpi-expiring"
            onClick={() =>
              setStatusTab(statusTab === "expiring_soon" ? "all" : "expiring_soon")
            }
            className={`p-3 text-left cursor-pointer transition-colors ${
              statusTab === "expiring_soon" ? "bg-[#fffbeb]" : "hover:bg-[#f9fafb]"
            }`}
          >
            <div className="text-[11px] text-[#4b5563] flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 text-[#b45309]" />
              ৭ দিনে শেষ
            </div>
            <div className="num text-lg font-bold text-[#b45309] mt-0.5">
              {registerSummary.expiringSoonCount}টি
            </div>
          </button>
          <button
            type="button"
            id="warranty-kpi-expired"
            onClick={() => setStatusTab(statusTab === "expired" ? "all" : "expired")}
            className={`p-3 text-left cursor-pointer transition-colors ${
              statusTab === "expired" ? "bg-[#fef2f2]" : "hover:bg-[#f9fafb]"
            }`}
          >
            <div className="text-[11px] text-[#4b5563]">মেয়াদ শেষ</div>
            <div className="num text-lg font-bold text-[#b91c1c] mt-0.5">
              {registerSummary.expiredCount}টি
            </div>
          </button>
          <button
            type="button"
            id="warranty-kpi-pending"
            onClick={() => setStatusTab(statusTab === "pending" ? "all" : "pending")}
            className={`p-3 text-left cursor-pointer transition-colors ${
              statusTab === "pending" ? "bg-[#f3f4f6]" : "hover:bg-[#f9fafb]"
            }`}
          >
            <div className="text-[11px] text-[#4b5563]">ডেলিভারি বাকি</div>
            <div className="num text-lg font-bold text-[#111827] mt-0.5">
              {registerSummary.pendingCount}টি
            </div>
          </button>
          <button
            type="button"
            id="warranty-kpi-claimed"
            onClick={() => setStatusTab(statusTab === "claimed" ? "all" : "claimed")}
            className={`p-3 text-left cursor-pointer transition-colors col-span-2 sm:col-span-1 ${
              statusTab === "claimed" ? "bg-[#f0fdfa]" : "hover:bg-[#f9fafb]"
            }`}
          >
            <div className="text-[11px] text-[#4b5563]">ক্লেইম হয়েছে</div>
            <div className="num text-lg font-bold text-[#0f766e] mt-0.5">
              {registerSummary.claimedJobsCount}টি
              <span className="text-[10px] font-normal text-[#4b5563] ml-1">
                ({registerSummary.totalClaimsCount}বার)
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Smart Lookup Bar */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              ৪-স্তরের ওয়ারেন্টি যাচাই (Anti-Dispute Warranty Checker)
            </h2>
            <p className="text-xs text-[#4b5563] mt-0.5">
              ডেড ফোন বা IMEI না থাকলেও ভেতরের <span className="font-mono font-semibold text-[#111827]">Seal Code</span>, ফোনের শেষ ৪ ডিজিট, Job ID বা মডেল দিয়ে দ্রুত যাচাই করুন।
            </p>
          </div>
          <span className="text-[11px] font-semibold border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] px-2 py-1 rounded-[4px] num">
            কাউন্টডাউন লক: ডেলিভারি তারিখ থেকে
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#0f766e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            id="warranty-search-input"
            className="ledger-input pl-9 pr-16 py-2.5 text-sm font-medium num"
            placeholder="Seal Code / Job ID / ফোনের শেষ ৪ ডিজিট (যেমন 5566) / IMEI / কাস্টমার নাম / মডেল..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#4b5563] hover:text-[#111827] border border-[#d1d5db] bg-[#f9fafb] px-2 py-0.5 rounded-[4px] cursor-pointer"
            >
              ক্লিয়ার
            </button>
          )}
        </div>

        {/* Status Filter Chips & CSV Export */}
        <div className="pt-2.5 border-t border-[#e5e7eb] flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#4b5563] mr-1">
            ফিল্টার:
          </span>
          {(
            [
              ["all", `সব (${registerSummary.totalTracked})`],
              ["active", `সচল (${registerSummary.activeCount})`],
              ["expiring_soon", `≤৭ দিনে শেষ (${registerSummary.expiringSoonCount})`],
              ["expired", `মেয়াদ শেষ (${registerSummary.expiredCount})`],
              ["pending", `ডেলিভারি বাকি (${registerSummary.pendingCount})`],
              ["claimed", `ক্লেইম (${registerSummary.claimedJobsCount})`],
            ] as const
          ).map(([tab, label]) => {
            const active = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                id={`warranty-filter-${tab}`}
                onClick={() => setStatusTab(tab)}
                className={`px-2 py-1 rounded-[4px] border text-[11px] font-medium num cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0f766e] border-[#0f766e] text-white"
                    : "bg-white border-[#d1d5db] text-[#374151] hover:bg-[#f3f4f6]"
                }`}
              >
                {label}
              </button>
            );
          })}

          <div className="ml-auto flex items-center gap-1.5">
            {hasActiveFilter && (
              <button
                type="button"
                id="warranty-reset-filters-btn"
                onClick={() => {
                  setQuery("");
                  setStatusTab("all");
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] text-[11px] font-medium text-[#374151] hover:bg-[#e5e7eb] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                রিসেট
              </button>
            )}
            <button
              type="button"
              id="warranty-export-csv-btn"
              onClick={handleExportCsv}
              disabled={filteredRegisterItems.length === 0}
              className="ledger-btn-secondary py-1 px-2 text-[11px] disabled:opacity-50"
              title="ওয়ারেন্টি রেজিস্টার CSV ডাউনলোড করুন"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        {quickChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#4b5563] mr-1">দ্রুত লুকআপ:</span>
            {quickChips.map((chip) => (
              <button
                key={`${chip.kind}-${chip.value}`}
                type="button"
                onClick={() => {
                  setStatusTab("all");
                  setQuery(chip.value);
                }}
                className="border border-[#d1d5db] bg-[#f9fafb] hover:border-[#0f766e] hover:text-[#0f766e] rounded-[4px] px-2 py-1 text-[11px] num text-[#111827] cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-[#4b5563] px-0.5">
        <span>
          {query.trim()
            ? `"${query}" অনুসন্ধানে পাওয়া গেছে: `
            : "ওয়ারেন্টি ও জব তালিকা (সার্চ করে নির্দিষ্ট জব যাচাই করুন): "}
          <strong className="num text-[#111827]">{results.length}টি</strong>
        </span>
      </div>

      {/* Verdict Cards */}
      {results.length === 0 ? (
        <div className="bg-white border border-[#d1d5db] rounded-[6px] p-8 text-center text-xs text-[#4b5563]">
          <AlertCircle className="w-6 h-6 mx-auto mb-2 text-[#4b5563]" />
          <p className="font-semibold text-[#111827]">
            কোনো মিল পাওয়া যায়নি
          </p>
          <p className="mt-1">
            সিল কোড বানান, ফোনের শেষ ৪ ডিজিট অথবা মডেলের নাম দিয়ে আবার চেষ্টা করুন।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {paginated.items.map(({ job, reasons }) => {
            const w = evaluateWarranty(job);
            const events = jobEvents[job.id] || [];
            const waUrl = buildWhatsAppUrl(job, settings);

            const verdictStyle = {
              valid: {
                box: "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]",
                accent: "border-l-[#15803d]",
                Icon: ShieldCheck,
              },
              expired: {
                box: "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]",
                accent: "border-l-[#b91c1c]",
                Icon: ShieldX,
              },
              not_delivered: {
                box: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
                accent: "border-l-[#b45309]",
                Icon: Clock,
              },
              no_warranty: {
                box: "border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]",
                accent: "border-l-[#6b7280]",
                Icon: AlertCircle,
              },
            }[w.state];

            const VerdictIcon = verdictStyle.Icon;

            return (
              <article
                key={job.id}
                className={`bg-white border border-[#d1d5db] border-l-4 ${verdictStyle.accent} rounded-[6px] overflow-hidden`}
              >
                {/* Unmistakable Verdict Banner */}
                <div
                  className={`border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 ${verdictStyle.box}`}
                >
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                    <VerdictIcon className="w-4 h-4 shrink-0" />
                    <span className="num">{w.verdictText}</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {reasons.map((r) => (
                      <span
                        key={r}
                        className="rounded-[4px] border border-current bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold"
                      >
                        মিলেছে: {r}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 4-Layer Proof Grid */}
                <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                  {/* Layer 1: Job / Seal / IMEI */}
                  <div className="md:col-span-4 space-y-2 border-b md:border-b-0 md:border-r border-[#e5e7eb] pb-3 md:pb-0 md:pr-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-bold text-[#0f766e]">
                        {job.id}
                      </span>
                      <JobStatusBadge status={job.status} />
                      <CustomerTypeBadge type={job.customer_type} />
                    </div>

                    <div className="border border-[#111827] bg-[#f9fafb] rounded-[4px] px-2.5 py-1.5">
                      <div className="text-[10px] text-[#4b5563]">
                        ১) Internal Seal / Marker Code (প্রধান প্রমাণ)
                      </div>
                      <div className="font-mono text-sm font-bold text-[#111827] mt-0.5">
                        {job.seal_code || job.id}
                      </div>
                    </div>

                    <div className="text-[11px] text-[#4b5563]">
                      <span className="font-semibold text-[#111827]">IMEI:</span>{" "}
                      <span className="num">
                        {job.imei || "অনুপস্থিত (ডেড ফোন / স্টিকার নেই — Seal দিয়ে যাচাই)"}
                      </span>
                    </div>
                  </div>

                  {/* Layer 2 & 3: Customer, Device & Delivery-Locked Dates */}
                  <div className="md:col-span-4 space-y-1.5 border-b md:border-b-0 md:border-r border-[#e5e7eb] pb-3 md:pb-0 md:pr-4">
                    <div className="text-[#111827] font-semibold">
                      {job.customer_name} ·{" "}
                      <span className="num">{job.customer_phone}</span>
                    </div>
                    <div className="text-[#111827]">
                      <span className="font-medium">{job.device_model}</span> —{" "}
                      <span className="text-[#4b5563]">{job.problem}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 num text-[11px]">
                      <div className="border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] px-2 py-1">
                        <div className="text-[10px] text-[#4b5563]">জমা তারিখ</div>
                        <div className="font-semibold text-[#111827]">
                          {toShopDateKey(job.created_at)}
                        </div>
                      </div>
                      <div className="border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] px-2 py-1">
                        <div className="text-[10px] text-[#4b5563]">ডেলিভারি (লকড)</div>
                        <div className="font-semibold text-[#111827]">
                          {w.deliveredDate || "এখনো হয়নি"}
                        </div>
                      </div>
                      <div className="border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] px-2 py-1">
                        <div className="text-[10px] text-[#4b5563]">অতিবাহিত দিন</div>
                        <div className="font-semibold text-[#111827]">
                          {w.daysElapsed !== null ? `${w.daysElapsed} দিন` : "—"}
                        </div>
                      </div>
                      <div className="border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] px-2 py-1">
                        <div className="text-[10px] text-[#4b5563]">মেয়াদ শেষ</div>
                        <div className="font-semibold text-[#111827]">
                          {w.expiryDate || (job.warranty_days > 0 ? "ডেলিভারি পর" : "নেই")}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Layer 4: Physical Mark, Terms & Actions */}
                  <div className="md:col-span-4 flex flex-col justify-between space-y-2.5">
                    <div className="space-y-1.5">
                      <div>
                        <span className="text-[10px] font-semibold text-[#4b5563] uppercase">
                          ৪) ফিজিক্যাল মার্ক / দাগ:
                        </span>
                        <div className="text-[#111827] mt-0.5">
                          {job.device_color_mark || "উল্লেখ নেই"}
                        </div>
                      </div>
                      {(() => {
                        const safePhoto = sanitizePhotoUrl(job.photo_url);
                        if (!safePhoto) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => setPhotoModalJob(job)}
                            className="w-full flex items-center gap-2 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] px-2 py-1.5 text-left hover:bg-[#ccfbf1] cursor-pointer transition-colors"
                          >
                            <img
                              src={safePhoto}
                              alt={`${job.id} ড্যামেজ প্রুফ`}
                              className="h-9 w-9 rounded-[3px] border border-[#d1d5db] object-cover bg-white shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-bold text-[#0f766e] flex items-center gap-1">
                                <Camera className="w-3 h-3 shrink-0" />
                                <span>ড্যামেজ প্রুফ ছবি সংযুক্ত</span>
                              </div>
                              <div className="text-[10px] text-[#4b5563]">
                                ক্লিক করে বড় করে দেখুন
                              </div>
                            </div>
                          </button>
                        );
                      })()}
                      <div>
                        <span className="text-[10px] font-semibold text-[#4b5563]">
                          শর্তাবলি:
                        </span>
                        <div className="text-[11px] text-[#4b5563]">
                          {job.warranty_condition}
                        </div>
                      </div>
                      <div className="text-[11px] num text-[#4b5563]">
                        বিল: <strong className="text-[#111827]">{formatBDT(job.service_charge)}</strong> · বাকি:{" "}
                        <strong
                          className={
                            job.due_amount > 0 ? "text-[#b45309]" : "text-[#15803d]"
                          }
                        >
                          {formatBDT(job.due_amount)}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#e5e7eb]">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#15803d] bg-[#f0fdf4] px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#dcfce7]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        WhatsApp প্রমাণ
                      </a>
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(job)}
                        className="ledger-btn-secondary py-1 px-2 text-[11px]"
                      >
                        <ReceiptText className="w-3 h-3" />
                        প্রিন্ট
                      </button>
                      {w.state === "valid" && job.status === "Delivered" && (
                        <button
                          type="button"
                          onClick={() =>
                            updateJobStatus(
                              job.id,
                              "Returned",
                              `ওয়ারেন্টি ক্লেইম রিসিভ — Seal Code ${job.seal_code || job.id} যাচাইকৃত (${w.daysElapsed} দিন অতিবাহিত)`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-2 py-1 text-[11px] font-semibold text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          রিটার্ন মার্ক
                        </button>
                      )}
                      {job.status === "Returned" && (
                        <button
                          type="button"
                          onClick={() =>
                            updateJobStatus(
                              job.id,
                              "Delivered",
                              "ওয়ারেন্টি সার্ভিস শেষে পুনরায় ডেলিভারি (মূল ডেলিভারি তারিখ অপরিবর্তিত)"
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] px-2 py-1 text-[11px] font-semibold text-[#0f766e] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          রি-ডেলিভারি
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditJob(job)}
                        className="ledger-btn-secondary py-1 px-2 text-[11px] ml-auto"
                      >
                        বিস্তারিত
                      </button>
                    </div>
                  </div>
                </div>

                {/* Compact Event Audit Log when available */}
                {events.length > 0 && (
                  <div className="border-t border-[#e5e7eb] bg-[#f9fafb] px-4 py-2 text-[11px]">
                    <div className="font-semibold text-[#4b5563] mb-1">
                      সর্বশেষ ইভেন্ট লগ ({events.length}):
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {events.slice(-3).map((ev) => (
                        <span key={ev.id} className="text-[#111827]">
                          <span className="font-mono text-[#4b5563]">
                            [{formatDateTime(ev.created_at)}]
                          </span>{" "}
                          {ev.note}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <LedgerPaginationBar
        page={paginated.page}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        pageSize={pageSize}
        itemLabel="জব"
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPage(1);
        }}
      />

      <PhotoEvidenceModal
        job={photoModalJob}
        onClose={() => setPhotoModalJob(null)}
      />
    </div>
  );
}

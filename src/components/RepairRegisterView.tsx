"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Calendar,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey, toShopDateKey } from "@/lib/format";
import {
  RepairPeriodPreset,
  RepairSortKey,
  buildRepairRegisterCsv,
  computeRepairRegisterTotals,
  filterAndSortRepairJobs,
} from "@/lib/repairRegisterFilter";
import {
  CustomerType,
  JOB_STATUSES,
  JobStatus,
  RepairJob,
} from "@/lib/types";
import { evaluateWarranty } from "@/lib/warranty";
import { sanitizePhotoUrl } from "@/lib/photoEvidence";
import {
  DEFAULT_PAGE_SIZE,
  PageSizeOption,
  paginateItems,
} from "@/lib/pagination";
import { LedgerPaginationBar } from "./LedgerPaginationBar";
import { PhotoEvidenceModal } from "./PhotoEvidenceModal";
import { CustomerTypeBadge, WarrantyBadge } from "./StatusBadge";

interface RepairRegisterViewProps {
  initialStatusFilter?: JobStatus | "ALL";
  onNewJob: () => void;
  onEditJob: (job: RepairJob) => void;
  onOpenReceipt: (job: RepairJob) => void;
  onCollectDue: (job: RepairJob) => void;
}

export function RepairRegisterView({
  initialStatusFilter = "ALL",
  onNewJob,
  onEditJob,
  onOpenReceipt,
  onCollectDue,
}: RepairRegisterViewProps) {
  const { jobs, updateJobStatus, deliverAndPayFull, deleteJob, showToast } =
    useLedger();

  const [query, setQuery] = useState("");
  const [photoModalJob, setPhotoModalJob] = useState<RepairJob | null>(null);
  const [statusFilter, setStatusFilter] = useState<JobStatus | "ALL">(
    initialStatusFilter
  );
  const [typeFilter, setTypeFilter] = useState<CustomerType | "ALL">("ALL");
  const [dueOnly, setDueOnly] = useState(false);
  const [periodPreset, setPeriodPreset] = useState<RepairPeriodPreset>("ALL");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [sortBy, setSortBy] = useState<RepairSortKey>("newest");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const today = todayDateKey();

  const filtered = useMemo(
    () =>
      filterAndSortRepairJobs(jobs, {
        query,
        statusFilter,
        typeFilter,
        dueOnly,
        periodPreset,
        customFrom,
        customTo,
        sortBy,
        today,
      }),
    [
      jobs,
      query,
      statusFilter,
      typeFilter,
      dueOnly,
      periodPreset,
      customFrom,
      customTo,
      sortBy,
      today,
    ]
  );

  const totals = useMemo(() => computeRepairRegisterTotals(filtered), [filtered]);

  useEffect(() => {
    setPage(1);
  }, [
    query,
    statusFilter,
    typeFilter,
    dueOnly,
    periodPreset,
    customFrom,
    customTo,
    sortBy,
  ]);

  const paginated = useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  const hasActiveFilters =
    query.trim() !== "" ||
    statusFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    dueOnly ||
    periodPreset !== "ALL" ||
    sortBy !== "newest";

  const handleResetFilters = () => {
    setQuery("");
    setStatusFilter("ALL");
    setTypeFilter("ALL");
    setDueOnly(false);
    setPeriodPreset("ALL");
    setCustomFrom("");
    setCustomTo("");
    setSortBy("newest");
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const csv = buildRepairRegisterCsv(filtered);
    const suffix =
      periodPreset === "ALL" ? today : `${periodPreset.toLowerCase()}-${today}`;
    const filename = `mobile-doctor-repairs-${suffix}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`রিপেয়ার খাতা CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <div className="space-y-3">
      {/* Filter Toolbar */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] p-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              id="register-search-input"
              className="ledger-input pl-8"
              placeholder="খুঁজুন: Seal Code, ফোনের শেষ ৪ ডিজিট, Job ID, IMEI, মডেল বা নাম..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="register-status-filter"
              className="ledger-select text-xs"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as JobStatus | "ALL")
              }
            >
              <option value="ALL">সব স্ট্যাটাস ({jobs.length})</option>
              {JOB_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s} ({jobs.filter((j) => j.status === s).length})
                </option>
              ))}
            </select>

            <select
              id="register-type-filter"
              className="ledger-select text-xs"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as CustomerType | "ALL")
              }
            >
              <option value="ALL">Retail + B2B</option>
              <option value="Retail">Retail (খুচরা)</option>
              <option value="B2B">B2B (পার্টনার)</option>
            </select>

            <label className="inline-flex items-center gap-1.5 border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-2.5 py-1.5 text-xs cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={dueOnly}
                onChange={(e) => setDueOnly(e.target.checked)}
                className="accent-[#b45309]"
              />
              <span>শুধু বাকি (Due)</span>
            </label>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="ledger-btn-secondary text-xs py-1.5 px-2.5 disabled:opacity-50"
              id="register-export-csv-btn"
              title="ফিল্টারকৃত রিপেয়ার খাতা CSV ডাউনলোড করুন"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>

            <button
              type="button"
              onClick={onNewJob}
              className="ledger-btn-primary text-xs py-1.5"
              id="register-new-job-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              নতুন জব
            </button>
          </div>
        </div>

        {/* Date Range & Sort Bar */}
        <div className="mt-2.5 pt-2.5 border-t border-[#e5e7eb] flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4b5563]">
            <Calendar className="w-3.5 h-3.5 text-[#0f766e]" />
            সময়কাল:
          </span>
          {(
            [
              ["ALL", "সব (All)"],
              ["TODAY", "আজ"],
              ["LAST_7_DAYS", "গত ৭ দিন"],
              ["THIS_MONTH", "এই মাস"],
              ["LAST_MONTH", "গত মাস"],
              ["CUSTOM", "কাস্টম তারিখ"],
            ] as const
          ).map(([preset, label]) => {
            const active = periodPreset === preset;
            return (
              <button
                key={preset}
                type="button"
                id={`register-period-${preset.toLowerCase()}`}
                onClick={() => setPeriodPreset(preset)}
                className={`px-2 py-1 rounded-[4px] border text-[11px] font-medium cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0f766e] border-[#0f766e] text-white"
                    : "bg-white border-[#d1d5db] text-[#374151] hover:bg-[#f3f4f6]"
                }`}
              >
                {label}
              </button>
            );
          })}

          {periodPreset === "CUSTOM" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                id="register-date-from"
                className="ledger-input py-1 text-[11px] num w-auto"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="শুরুর তারিখ"
              />
              <span className="text-[11px] text-[#4b5563]">থেকে</span>
              <input
                type="date"
                id="register-date-to"
                className="ledger-input py-1 text-[11px] num w-auto"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="শেষ তারিখ"
              />
            </div>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label
              htmlFor="register-sort-select"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4b5563]"
            >
              <ArrowUpDown className="w-3 h-3 text-[#4b5563]" />
              সাজান:
            </label>
            <select
              id="register-sort-select"
              className="ledger-select py-1 text-[11px]"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as RepairSortKey)}
            >
              <option value="newest">সর্বশেষ আগে</option>
              <option value="oldest">পুরাতন আগে</option>
              <option value="highest_due">বেশি বাকি আগে</option>
              <option value="highest_bill">বেশি বিল আগে</option>
              <option value="highest_profit">বেশি লাভ আগে</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                id="register-reset-filters-btn"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] text-[11px] font-medium text-[#374151] hover:bg-[#e5e7eb] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                রিসেট
              </button>
            )}
          </div>
        </div>

        {/* Summary footer strip */}
        <div className="mt-2.5 pt-2.5 border-t border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4b5563]">
          <span className="num">
            দেখানো হচ্ছে: <strong className="text-[#111827]">{filtered.length}</strong>টি জব
          </span>
          <div className="flex flex-wrap items-center gap-3 num">
            <span>
              মোট বিল: <strong className="text-[#111827]">{formatBDT(totals.bill)}</strong>
            </span>
            <span>
              জমা: <strong className="text-[#15803d]">{formatBDT(totals.paid)}</strong>
            </span>
            <span>
              বাকি: <strong className="text-[#b45309]">{formatBDT(totals.due)}</strong>
            </span>
            <span>
              নিট লাভ: <strong className="text-[#0f766e]">{formatBDT(totals.profit)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Desktop Dense Ledger Table */}
      <section className="hidden md:block bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-xs text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                <th className="px-3 py-2.5 font-semibold">Job ID / Seal Code</th>
                <th className="px-3 py-2.5 font-semibold">কাস্টমার ও ফোন</th>
                <th className="px-3 py-2.5 font-semibold">ডিভাইস / সমস্যা / IMEI</th>
                <th className="px-3 py-2.5 font-semibold">স্ট্যাটাস</th>
                <th className="px-3 py-2.5 font-semibold">ওয়ারেন্টি স্ট্যাটাস</th>
                <th className="px-3 py-2.5 font-semibold text-right">বিল / পার্টস</th>
                <th className="px-3 py-2.5 font-semibold text-right">জমা / বাকি</th>
                <th className="px-3 py-2.5 font-semibold text-right">লাভ</th>
                <th className="px-3 py-2.5 font-semibold text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-[#4b5563]"
                  >
                    কোনো রিপেয়ার জব পাওয়া যায়নি। সার্চ বা ফিল্টার পরিবর্তন করুন।
                  </td>
                </tr>
              ) : (
                paginated.items.map((job) => {
                  const warranty = evaluateWarranty(job);
                  const canDeliverPay =
                    job.status !== "Delivered" || job.due_amount > 0;
                  return (
                    <tr key={job.id} className="hover:bg-[#f9fafb] align-top">
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0f766e]">
                          {job.id}
                        </div>
                        <div className="font-mono text-[10px] text-[#111827] mt-0.5">
                          Seal: {job.seal_code || job.id}
                        </div>
                        <div className="num text-[10px] text-[#4b5563]">
                          জমা: {toShopDateKey(job.created_at)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[#111827]">
                            {job.customer_name}
                          </span>
                          <CustomerTypeBadge type={job.customer_type} />
                        </div>
                        <div className="num text-[11px] text-[#4b5563] mt-0.5">
                          {job.customer_phone}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 max-w-[230px]">
                        <div className="font-semibold text-[#111827]">
                          {job.device_model}
                        </div>
                        <div className="text-[11px] text-[#4b5563]">
                          {job.problem}
                        </div>
                        <div className="num text-[10px] text-[#4b5563] mt-0.5">
                          IMEI: {job.imei || "নেই (Seal Verified)"}
                        </div>
                        {job.device_color_mark && (
                          <div className="text-[10px] text-[#4b5563] truncate" title={job.device_color_mark}>
                            মার্ক: {job.device_color_mark}
                          </div>
                        )}
                        {sanitizePhotoUrl(job.photo_url) && (
                          <button
                            type="button"
                            onClick={() => setPhotoModalJob(job)}
                            className="mt-1 inline-flex items-center gap-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] px-1.5 py-0.5 text-[10px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer"
                            title="ড্যামেজ প্রুফ ছবি দেখুন"
                          >
                            <Camera className="w-3 h-3" />
                            <span>প্রুফ ছবি</span>
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <select
                          aria-label={`${job.id} স্ট্যাটাস`}
                          value={job.status}
                          onChange={(e) =>
                            updateJobStatus(job.id, e.target.value as JobStatus)
                          }
                          className="border border-[#d1d5db] rounded-[4px] bg-white px-1.5 py-1 text-[11px] font-semibold text-[#111827] focus:border-[#0f766e] outline-none cursor-pointer"
                        >
                          {JOB_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        {warranty.deliveredDate && (
                          <div className="num text-[10px] text-[#4b5563] mt-1">
                            ডেলি: {warranty.deliveredDate}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <WarrantyBadge evaluation={warranty} />
                        {warranty.expiryDate && (
                          <div className="num text-[10px] text-[#4b5563] mt-1">
                            মেয়াদ: {warranty.expiryDate}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right num whitespace-nowrap">
                        <div className="font-semibold text-[#111827]">
                          {formatBDT(job.service_charge)}
                        </div>
                        <div className="text-[10px] text-[#4b5563]">
                          পার্টস: {formatBDT(job.parts_cost)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right num whitespace-nowrap">
                        <div className="text-[#15803d] font-medium">
                          {formatBDT(job.paid_amount)}
                        </div>
                        <div
                          className={`text-[10px] font-semibold ${
                            job.due_amount > 0
                              ? "text-[#b45309]"
                              : "text-[#4b5563]"
                          }`}
                        >
                          বাকি: {formatBDT(job.due_amount)}
                        </div>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right num font-bold whitespace-nowrap ${
                          job.net_profit >= 0
                            ? "text-[#0f766e]"
                            : "text-[#b91c1c]"
                        }`}
                      >
                        {formatBDT(job.net_profit)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1 flex-wrap max-w-[190px]">
                          {canDeliverPay && (
                            <button
                              type="button"
                              onClick={() => deliverAndPayFull(job.id)}
                              className="inline-flex items-center gap-1 rounded-[4px] border border-[#15803d] bg-[#f0fdf4] px-1.5 py-1 text-[10px] font-semibold text-[#15803d] hover:bg-[#dcfce7] cursor-pointer"
                              title="ডেলিভারি দিয়ে পূর্ণ বিল আদায় করুন"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Deliver & Pay
                            </button>
                          )}
                          {job.due_amount > 0 && (
                            <button
                              type="button"
                              onClick={() => onCollectDue(job)}
                              className="inline-flex items-center gap-1 rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-1.5 py-1 text-[10px] font-semibold text-[#b45309] hover:bg-[#fef3c7] cursor-pointer"
                              title="বাকি টাকা জমা নিন"
                            >
                              <Wallet className="w-3 h-3" />
                              বাকি
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(job)}
                            className="rounded-[4px] border border-[#d1d5db] bg-white p-1 text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                            title="রিসিপ্ট / WhatsApp / প্রিন্ট"
                            aria-label={`${job.id} রিসিপ্ট`}
                          >
                            <ReceiptText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditJob(job)}
                            className="rounded-[4px] border border-[#d1d5db] bg-white p-1 text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                            title="এডিট"
                            aria-label={`${job.id} এডিট`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === job.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteJob(job.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-[4px] bg-[#b91c1c] text-white px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                              >
                                নিশ্চিত
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-[4px] border border-[#d1d5db] bg-white px-1.5 py-0.5 text-[10px] cursor-pointer"
                              >
                                না
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(job.id)}
                              className="rounded-[4px] border border-[#fecaca] bg-white p-1 text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
                              title="মুছুন"
                              aria-label={`${job.id} মুছুন`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile Stacked Ledger Rows */}
      <section className="md:hidden bg-white border border-[#d1d5db] rounded-[6px] divide-y divide-[#d1d5db] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#4b5563]">
            কোনো রিপেয়ার জব পাওয়া যায়নি।
          </div>
        ) : (
          paginated.items.map((job) => {
            const warranty = evaluateWarranty(job);
            const canDeliverPay =
              job.status !== "Delivered" || job.due_amount > 0;
            return (
              <div key={job.id} className="p-3 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-[#0f766e]">
                        {job.id}
                      </span>
                      <CustomerTypeBadge type={job.customer_type} />
                      <span className="font-mono text-[10px] text-[#4b5563]">
                        Seal: {job.seal_code || job.id}
                      </span>
                    </div>
                    <div className="font-semibold text-[#111827] mt-0.5">
                      {job.customer_name} ·{" "}
                      <span className="num font-normal text-[#4b5563]">
                        {job.customer_phone}
                      </span>
                    </div>
                  </div>
                  <select
                    value={job.status}
                    onChange={(e) =>
                      updateJobStatus(job.id, e.target.value as JobStatus)
                    }
                    className="border border-[#d1d5db] rounded-[4px] bg-white px-1.5 py-1 text-[11px] font-semibold"
                  >
                    {JOB_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="font-medium text-[#111827]">
                    {job.device_model}
                  </span>{" "}
                  — <span className="text-[#4b5563]">{job.problem}</span>
                  <div className="num text-[10px] text-[#4b5563] mt-0.5">
                    IMEI: {job.imei || "নেই (Seal Verified)"}
                  </div>
                  {sanitizePhotoUrl(job.photo_url) && (
                    <button
                      type="button"
                      onClick={() => setPhotoModalJob(job)}
                      className="mt-1.5 inline-flex items-center gap-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] px-2 py-0.5 text-[11px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer"
                    >
                      <Camera className="w-3 h-3" />
                      <span>ড্যামেজ প্রুফ ছবি দেখুন</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <WarrantyBadge evaluation={warranty} />
                  <div className="flex items-center gap-2 num">
                    <span>বিল: {formatBDT(job.service_charge)}</span>
                    <span
                      className={
                        job.due_amount > 0
                          ? "text-[#b45309] font-bold"
                          : "text-[#15803d]"
                      }
                    >
                      বাকি: {formatBDT(job.due_amount)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#f3f4f6]">
                  {canDeliverPay && (
                    <button
                      type="button"
                      onClick={() => deliverAndPayFull(job.id)}
                      className="rounded-[4px] border border-[#15803d] bg-[#f0fdf4] px-2 py-1 text-[11px] font-semibold text-[#15803d]"
                    >
                      Deliver & Pay
                    </button>
                  )}
                  {job.due_amount > 0 && (
                    <button
                      type="button"
                      onClick={() => onCollectDue(job)}
                      className="rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-2 py-1 text-[11px] font-semibold text-[#b45309]"
                    >
                      বাকি জমা
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(job)}
                    className="ledger-btn-secondary py-1 px-2 text-[11px]"
                  >
                    রিসিপ্ট
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditJob(job)}
                    className="ledger-btn-secondary py-1 px-2 text-[11px]"
                  >
                    এডিট
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`জব ${job.id} মুছে ফেলতে চান?`)) {
                        deleteJob(job.id);
                      }
                    }}
                    className="ledger-btn-danger py-1 px-2 text-[11px] ml-auto"
                  >
                    মুছুন
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      <LedgerPaginationBar
        page={paginated.page}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        pageSize={pageSize}
        itemLabel="জব"
        onPageChange={setPage}
        onPageSizeChange={(nextSize) => {
          setPageSize(nextSize);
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

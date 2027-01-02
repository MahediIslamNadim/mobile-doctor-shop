"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Banknote,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Printer,
  ReceiptText,
  Search,
  Store,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  B2BPartnerSortKey,
  B2BPartnerSummary,
  buildB2BWhatsAppUrl,
  computeB2BLedger,
  filterAndSortB2BPartners,
  getAvailableB2BMonths,
} from "@/lib/b2b";
import {
  computeB2BCollectionInsights,
  exportB2BPartnersCsv,
} from "@/lib/b2bInsights";
import { formatBDT, todayDateKey, toShopDateKey } from "@/lib/format";
import {
  DEFAULT_PAGE_SIZE,
  PageSizeOption,
  paginateItems,
} from "@/lib/pagination";
import { RepairJob } from "@/lib/types";
import { evaluateWarranty } from "@/lib/warranty";
import { JobStatusBadge, WarrantyBadge } from "./StatusBadge";
import { B2BSettlementModal } from "./B2BSettlementModal";
import { LedgerPaginationBar } from "./LedgerPaginationBar";
import { RepairQuotationsModal } from "./RepairQuotationsModal";
import { computeQuotationSummary, loadRepairQuotations } from "@/lib/repairQuotations";

interface B2BLedgerViewProps {
  onEditJob: (job: RepairJob) => void;
  onOpenReceipt: (job: RepairJob) => void;
  onCollectDue: (job: RepairJob) => void;
  onOpenStatement: (partner: B2BPartnerSummary, monthLabel: string) => void;
}

export function B2BLedgerView({
  onEditJob,
  onOpenReceipt,
  onCollectDue,
  onOpenStatement,
}: B2BLedgerViewProps) {
  const { jobs, settings } = useLedger();

  const [query, setQuery] = useState("");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [onlyDue, setOnlyDue] = useState(false);
  const [sortBy, setSortBy] = useState<B2BPartnerSortKey>("due_desc");
  const [partnerPage, setPartnerPage] = useState(1);
  const [partnerPageSize, setPartnerPageSize] =
    useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [onlyDueJobs, setOnlyDueJobs] = useState(false);
  const [jobPage, setJobPage] = useState(1);
  const [jobPageSize, setJobPageSize] =
    useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const [settlementPartnerKey, setSettlementPartnerKey] = useState<string | null>(null);
  const [quotationsOpen, setQuotationsOpen] = useState(false);
  const [pendingQuoteCount, setPendingQuoteCount] = useState(0);

  useEffect(() => {
    setPendingQuoteCount(computeQuotationSummary(loadRepairQuotations()).pendingCount);
  }, []);

  const availableMonths = useMemo(() => getAvailableB2BMonths(jobs), [jobs]);
  const overview = useMemo(
    () => computeB2BLedger(jobs, monthFilter),
    [jobs, monthFilter]
  );
  const insights = useMemo(
    () => computeB2BCollectionInsights(overview.partners),
    [overview.partners]
  );

  const filteredPartners = useMemo(
    () =>
      filterAndSortB2BPartners(overview.partners, {
        query,
        onlyDue,
        sortBy,
      }),
    [overview.partners, query, onlyDue, sortBy]
  );

  useEffect(() => {
    setPartnerPage(1);
  }, [query, monthFilter, onlyDue, sortBy]);

  const paginatedPartners = useMemo(
    () => paginateItems(filteredPartners, partnerPage, partnerPageSize),
    [filteredPartners, partnerPage, partnerPageSize]
  );

  const activePartner = useMemo(() => {
    if (filteredPartners.length === 0) return null;
    if (selectedKey) {
      const found = filteredPartners.find((p) => p.key === selectedKey);
      if (found) return found;
    }
    return filteredPartners[0];
  }, [filteredPartners, selectedKey]);

  const visiblePartnerJobs = useMemo(() => {
    if (!activePartner) return [];
    if (!onlyDueJobs) return activePartner.jobs;
    return activePartner.jobs.filter((j) => j.due_amount > 0);
  }, [activePartner, onlyDueJobs]);

  useEffect(() => {
    setJobPage(1);
  }, [activePartner?.key, monthFilter, onlyDueJobs]);

  const paginatedJobs = useMemo(
    () => paginateItems(visiblePartnerJobs, jobPage, jobPageSize),
    [visiblePartnerJobs, jobPage, jobPageSize]
  );

  const settlementPartner = useMemo(() => {
    if (!settlementPartnerKey) return null;
    return overview.partners.find((p) => p.key === settlementPartnerKey) ?? null;
  }, [overview.partners, settlementPartnerKey]);

  const handleExportB2BCsv = () => {
    const csv = exportB2BPartnersCsv(filteredPartners, insights);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const periodSuffix = monthFilter === "ALL" ? "all" : monthFilter;
    a.href = url;
    a.download = `mobile-doctor-b2b-${periodSuffix}-${todayDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Flat 4-Column B2B KPI Strip */}
      <section
        aria-label="B2B খাতা সারসংক্ষেপ"
        className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <div className="p-3.5 border-b border-r lg:border-b-0 border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              পার্টনার দোকান (B2B)
            </div>
            <div className="num text-xl font-bold text-[#111827] mt-1">
              {overview.totalPartners}টি
            </div>
            <div className="text-[11px] text-[#4b5563] num mt-0.5">
              বাকি আছে: {overview.partnersWithDue}টি দোকানে
            </div>
          </div>

          <div className="p-3.5 border-b lg:border-b-0 lg:border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট B2B জব
            </div>
            <div className="num text-xl font-bold text-[#0f766e] mt-1">
              {overview.totalB2BJobs}টি
            </div>
            <div className="text-[11px] text-[#4b5563] mt-0.5">
              {monthFilter === "ALL" ? "সব সময়" : `মাস: ${monthFilter}`}
            </div>
          </div>

          <div className="p-3.5 border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট বিল / আদায়
            </div>
            <div className="num text-xl font-bold text-[#15803d] mt-1">
              {formatBDT(overview.totalB2BPaid)}
            </div>
            <div className="text-[11px] text-[#4b5563] num mt-0.5">
              মোট বিল: {formatBDT(overview.totalB2BBilled)}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট B2B বাকি (Due)
            </div>
            <div
              className={`num text-xl font-bold mt-1 ${
                overview.totalB2BDue > 0 ? "text-[#b45309]" : "text-[#15803d]"
              }`}
            >
              {formatBDT(overview.totalB2BDue)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-0.5">
              পার্টনার বকেয়া পাওনা
            </div>
          </div>
        </div>
      </section>

      {/* B2B Collection Health & Credit Risk Strip */}
      {overview.totalPartners > 0 && (
        <div
          className={`border rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            insights.highRiskCount > 0
              ? "border-[#fecaca] bg-[#fef2f2] text-[#991b1b]"
              : insights.watchCount > 0
                ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                : "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="num">
              কালেকশন রেট <strong>{insights.overallCollectionRatePct}%</strong> ·
              B2B নিট লাভ{" "}
              <strong>{formatBDT(insights.totalB2BNetProfit)}</strong>
              {insights.highRiskCount > 0 && (
                <> · ঝুঁকিপূর্ণ বাকি: <strong>{insights.highRiskCount}টি দোকান</strong></>
              )}
              {insights.watchCount > 0 && (
                <> · সতর্ক: <strong>{insights.watchCount}টি</strong></>
              )}
            </span>
          </div>
          {insights.priorityCollection.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {insights.priorityCollection.slice(0, 3).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedKey(item.key)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-white border border-current text-[11px] font-semibold hover:opacity-85 cursor-pointer num"
                >
                  <span>{item.partner.shopName}</span>
                  <span>({formatBDT(item.partner.totalDue)})</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Partner Ledger Table */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[#0f766e]" />
            <h2 className="text-xs font-bold text-[#111827]">
              B2B পার্টনার দোকানদার তালিকা ({filteredPartners.length}টি)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-[#4b5563] hidden sm:inline">
              নতুন জবে ধরন <strong>B2B</strong> দিলে এখানে অটো যুক্ত হয়
            </span>
            <button
              type="button"
              onClick={() => setQuotationsOpen(true)}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px]"
              id="b2b-quotations-btn"
              title="কাস্টমার ও B2B রিপেয়ার কোটেশন ও এস্টিমেট রেজিস্টার"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0f766e]" />
              কোটেশন খাতা
              {pendingQuoteCount > 0 && (
                <span className="num rounded-[3px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] px-1 text-[10px] font-bold">
                  {pendingQuoteCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportB2BCsv}
              disabled={filteredPartners.length === 0}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px] disabled:opacity-50"
              id="b2b-export-csv-btn"
            >
              <Download className="w-3.5 h-3.5 text-[#0f766e]" />
              CSV এক্সপোর্ট
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="p-3 border-b border-[#e5e7eb] flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 text-xs"
              placeholder="দোকান, ফোন, Job ID, Seal বা মডেল খুঁজুন (বাংলা/ইংরেজি সংখ্যা)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            aria-label="মাস নির্বাচন করুন"
            className="ledger-select text-xs num"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
          >
            <option value="ALL">সব মাস (All Time)</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                মাস: {m}
              </option>
            ))}
          </select>
          <div className="inline-flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#4b5563] shrink-0" />
            <select
              aria-label="পার্টনার সর্ট অর্ডার"
              className="ledger-select text-xs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as B2BPartnerSortKey)}
            >
              <option value="due_desc">বেশি বাকি আগে</option>
              <option value="recent_desc">সাম্প্রতিক জব আগে</option>
              <option value="billed_desc">বেশি বিল আগে</option>
              <option value="jobs_desc">বেশি জব আগে</option>
              <option value="name_asc">নাম অনুযায়ী (ক-হ)</option>
            </select>
          </div>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#d1d5db] rounded-[4px] bg-[#f9fafb] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyDue}
              onChange={(e) => setOnlyDue(e.target.checked)}
              className="accent-[#0f766e]"
            />
            <span className="font-medium text-[#111827]">শুধু বাকি আছে</span>
          </label>
        </div>

        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-left border-collapse text-xs min-w-[760px]">
            <thead>
              <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] text-[#4b5563] font-semibold">
                <th className="py-2 px-3">পার্টনার দোকান</th>
                <th className="py-2 px-3">ফোন</th>
                <th className="py-2 px-3 text-center">জব (চলমান)</th>
                <th className="py-2 px-3 text-right">মোট বিল</th>
                <th className="py-2 px-3 text-right">মোট জমা</th>
                <th className="py-2 px-3 text-right">মোট বাকি</th>
                <th className="py-2 px-3 text-right">স্টেটমেন্ট ও রিমাইন্ডার</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {paginatedPartners.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-[#4b5563] text-xs"
                  >
                    কোনো B2B পার্টনার জব পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                paginatedPartners.items.map((partner) => {
                  const isSelected = activePartner?.key === partner.key;
                  const waUrl = buildB2BWhatsAppUrl(
                    partner,
                    settings,
                    monthFilter
                  );
                  return (
                    <tr
                      key={partner.key}
                      onClick={() => setSelectedKey(partner.key)}
                      className={`cursor-pointer ${
                        isSelected
                          ? "bg-[#f0fdfa]"
                          : partner.totalDue > 0
                          ? "hover:bg-[#fffbeb]/60"
                          : "hover:bg-[#f9fafb]"
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-[#111827] flex flex-wrap items-center gap-1.5">
                          <span>{partner.shopName}</span>
                          {(() => {
                            const ins = insights.byKey[partner.key];
                            if (!ins) return null;
                            if (ins.riskLevel === "high_risk") {
                              return (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-[3px] bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca] num">
                                  ঝুঁকিপূর্ণ · {ins.oldestDueDays} দিন
                                </span>
                              );
                            }
                            if (ins.riskLevel === "watch") {
                              return (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-[3px] bg-[#fffbeb] text-[#b45309] border border-[#fde68a] num">
                                  সতর্ক · {ins.oldestDueDays} দিন
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                        <div className="text-[10px] text-[#4b5563] num">
                          সর্বশেষ জব: {toShopDateKey(partner.lastJobAt)} · কালেকশন{" "}
                          {insights.byKey[partner.key]?.collectionRatePct ?? 100}%
                        </div>
                      </td>
                      <td className="py-2.5 px-3 num text-[#4b5563] whitespace-nowrap">
                        {partner.phone}
                      </td>
                      <td className="py-2.5 px-3 text-center num whitespace-nowrap">
                        <span className="font-bold text-[#111827]">
                          {partner.totalJobs}
                        </span>
                        {partner.activeJobs > 0 && (
                          <span className="ml-1 text-[10px] text-[#0f766e] font-semibold">
                            ({partner.activeJobs} চলমান)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right num font-medium text-[#111827] whitespace-nowrap">
                        {formatBDT(partner.totalBilled)}
                      </td>
                      <td className="py-2.5 px-3 text-right num font-medium text-[#15803d] whitespace-nowrap">
                        {formatBDT(partner.totalPaid)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right num font-bold whitespace-nowrap ${
                          partner.totalDue > 0
                            ? "text-[#b45309]"
                            : "text-[#15803d]"
                        }`}
                      >
                        {formatBDT(partner.totalDue)}
                      </td>
                      <td
                        className="py-2.5 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {partner.totalDue > 0 && (
                            <button
                              type="button"
                              onClick={() => setSettlementPartnerKey(partner.key)}
                              className="inline-flex items-center gap-1 rounded-[4px] border border-[#0f766e] bg-[#f0fdfa] px-2 py-1 text-[11px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer"
                              title="এককালীন বাল্ক বকেয়া সমন্বয় (FIFO)"
                            >
                              <Banknote className="w-3 h-3" />
                              বাল্ক আদায়
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStatement(partner, monthFilter)
                            }
                            className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] font-semibold text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                            title="মাসিক স্টেটমেন্ট প্রিন্ট"
                          >
                            <Printer className="w-3 h-3 text-[#0f766e]" />
                            স্টেটমেন্ট
                          </button>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#dcfce7]"
                            title="WhatsApp-এ বকেয়া রিমাইন্ডার পাঠান"
                          >
                            <MessageCircle className="w-3 h-3" />
                            WhatsApp
                          </a>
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

      <LedgerPaginationBar
        page={paginatedPartners.page}
        totalPages={paginatedPartners.totalPages}
        totalItems={paginatedPartners.totalItems}
        startIndex={paginatedPartners.startIndex}
        endIndex={paginatedPartners.endIndex}
        pageSize={partnerPageSize}
        itemLabel="পার্টনার"
        onPageChange={setPartnerPage}
        onPageSizeChange={(nextSize) => {
          setPartnerPageSize(nextSize);
          setPartnerPage(1);
        }}
      />

      {/* Selected Partner Job History */}
      {activePartner && (
        <>
          <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
            <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#111827]">
                  {activePartner.shopName} — জব হিস্ট্রি ({visiblePartnerJobs.length}টি
                  {onlyDueJobs ? ` / মোট ${activePartner.totalJobs}টি` : ""})
                </h3>
                <p className="text-[11px] text-[#4b5563] num">
                  ফোন: {activePartner.phone} · মোট বিল:{" "}
                  {formatBDT(activePartner.totalBilled)} · বাকি:{" "}
                  <strong
                    className={
                      activePartner.totalDue > 0
                        ? "text-[#b45309]"
                        : "text-[#15803d]"
                    }
                  >
                    {formatBDT(activePartner.totalDue)}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activePartner.totalDue > 0 && (
                  <label className="inline-flex items-center gap-1.5 px-2 py-1 border border-[#d1d5db] rounded-[4px] bg-white cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={onlyDueJobs}
                      onChange={(e) => setOnlyDueJobs(e.target.checked)}
                      className="accent-[#0f766e]"
                    />
                    <span className="font-medium text-[#111827]">শুধু বাকি জব</span>
                  </label>
                )}
                {activePartner.totalDue > 0 && (
                  <button
                    type="button"
                    onClick={() => setSettlementPartnerKey(activePartner.key)}
                    className="ledger-btn-secondary text-xs py-1 border-[#0f766e] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1]"
                    id="b2b-bulk-settle-btn"
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    বাল্ক বকেয়া জমা
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenStatement(activePartner, monthFilter)}
                  className="ledger-btn-primary text-xs py-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  মাসিক স্টেটমেন্ট প্রিন্ট
                </button>
                <a
                  href={buildB2BWhatsAppUrl(activePartner, settings, monthFilter)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ledger-btn-secondary text-xs py-1"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#15803d]" />
                  বকেয়া রিমাইন্ডার
                </a>
              </div>
            </div>

            <div className="overflow-x-auto ledger-scroll">
              <table className="w-full text-left border-collapse text-xs min-w-[740px]">
                <thead>
                  <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] text-[#4b5563] font-semibold">
                    <th className="py-2 px-3">Job / Seal</th>
                    <th className="py-2 px-3">তারিখ</th>
                    <th className="py-2 px-3">মডেল ও সমস্যা</th>
                    <th className="py-2 px-3">স্ট্যাটাস / ওয়ারেন্টি</th>
                    <th className="py-2 px-3 text-right">বিল</th>
                    <th className="py-2 px-3 text-right">জমা</th>
                    <th className="py-2 px-3 text-right">বাকি</th>
                    <th className="py-2 px-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {paginatedJobs.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-6 text-center text-[#4b5563] text-xs"
                      >
                        এই ফিল্টারে কোনো জব পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    paginatedJobs.items.map((job) => {
                      const warranty = evaluateWarranty(job);
                      return (
                        <tr
                          key={job.id}
                          onClick={() => onEditJob(job)}
                          className="hover:bg-[#f9fafb] cursor-pointer"
                        >
                          <td className="py-2 px-3">
                            <div className="font-mono font-semibold text-[#0f766e]">
                              {job.id}
                            </div>
                            <div className="font-mono text-[10px] text-[#4b5563]">
                              Seal: {job.seal_code || job.id}
                            </div>
                          </td>
                          <td className="py-2 px-3 num text-[#4b5563] whitespace-nowrap">
                            {toShopDateKey(job.created_at)}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-[#111827]">
                              {job.device_model}
                            </div>
                            <div className="text-[11px] text-[#4b5563]">
                              {job.problem}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex flex-wrap items-center gap-1">
                              <JobStatusBadge status={job.status} />
                              <WarrantyBadge evaluation={warranty} />
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right num font-medium text-[#111827] whitespace-nowrap">
                            {formatBDT(job.service_charge)}
                          </td>
                          <td className="py-2 px-3 text-right num text-[#15803d] whitespace-nowrap">
                            {formatBDT(job.paid_amount)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right num font-semibold whitespace-nowrap ${
                              job.due_amount > 0
                                ? "text-[#b45309]"
                                : "text-[#15803d]"
                            }`}
                          >
                            {formatBDT(job.due_amount)}
                          </td>
                          <td
                            className="py-2 px-3 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              {job.due_amount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onCollectDue(job)}
                                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-2 py-1 text-[11px] font-semibold text-[#b45309] hover:bg-[#fef3c7] cursor-pointer"
                                  title="বাকি টাকা আদায় করুন"
                                >
                                  <Banknote className="w-3 h-3" />
                                  আদায়
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenReceipt(job)}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                                title="রিসিপ্ট দেখুন"
                              >
                                <ReceiptText className="w-3 h-3" />
                                রিসিপ্ট
                              </button>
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

          <LedgerPaginationBar
            page={paginatedJobs.page}
            totalPages={paginatedJobs.totalPages}
            totalItems={paginatedJobs.totalItems}
            startIndex={paginatedJobs.startIndex}
            endIndex={paginatedJobs.endIndex}
            pageSize={jobPageSize}
            itemLabel="জব"
            onPageChange={setJobPage}
            onPageSizeChange={(nextSize) => {
              setJobPageSize(nextSize);
              setJobPage(1);
            }}
          />
        </>
      )}

      <B2BSettlementModal
        partner={settlementPartner}
        onClose={() => setSettlementPartnerKey(null)}
      />
      <RepairQuotationsModal
        open={quotationsOpen}
        onClose={() => setQuotationsOpen(false)}
        onPendingCountChange={setPendingQuoteCount}
      />
    </div>
  );
}

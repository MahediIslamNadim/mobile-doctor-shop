"use client";

import React, { useMemo } from "react";
import { AlertTriangle, BarChart3, Download } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildMarginTiersCsv,
  computeMarginTiersReport,
} from "@/lib/marginTiers";

export function MarginTiersPanel() {
  const { jobs, showToast } = useLedger();

  const report = useMemo(() => computeMarginTiersReport(jobs, 25), [jobs]);

  const handleExportCsv = () => {
    const csv = buildMarginTiersCsv(report);
    const filename = `mobile-doctor-margin-tiers-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`বিল-সাইজ ও মার্জিন অ্যানালিটিক্স CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <section
      aria-label="জব বিল-সাইজ ও প্রফিট মার্জিন বিশ্লেষণ"
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
    >
      <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#0f766e]" />
          <div>
            <h3 className="text-xs font-bold text-[#111827]">
              জব বিল-সাইজ টিয়ার ও প্রফিট মার্জিন বিশ্লেষণ (Ticket-Size &amp; Margin Tiers)
            </h3>
            <p className="text-[11px] text-[#4b5563]">
              ছোট বনাম বড় রিপেয়ার কাজের লাভের অনুপাত এবং কম-মার্জিন (&lt;২৫%) জব অডিট
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={report.evaluatedJobCount === 0}
          className="ledger-btn-secondary py-1 px-2.5 text-[11px] disabled:opacity-50"
          id="export-margin-tiers-csv-btn"
        >
          <Download className="w-3.5 h-3.5 text-[#0f766e]" />
          CSV
        </button>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#e5e7eb] border-b border-[#d1d5db]">
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">গড় জব বিল (Avg Ticket)</div>
          <div className="num text-base font-bold text-[#111827] mt-0.5">
            {formatBDT(report.avgTicketSize)}
          </div>
          <div className="text-[10px] text-[#6b7280] num mt-0.5">
            মূল্যায়িত জব: {report.evaluatedJobCount}টি
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">গড় নিট মার্জিন</div>
          <div className="num text-base font-bold text-[#0f766e] mt-0.5">
            {report.overallMarginPct}%
          </div>
          <div className="text-[10px] text-[#6b7280] num mt-0.5">
            মোট নিট লাভ: {formatBDT(report.totalProfit)}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">সর্বোচ্চ লাভজনক টিয়ার</div>
          <div className="text-sm font-bold text-[#15803d] mt-1 truncate">
            {report.topProfitTier ? report.topProfitTier.label : "—"}
          </div>
          <div className="text-[10px] text-[#6b7280] num mt-0.5">
            {report.topProfitTier
              ? `${report.topProfitTier.rangeLabel} (${report.topProfitTier.profitSharePct}% লাভ)`
              : "পর্যাপ্ত জব নেই"}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">কম-মার্জিন জব (&lt;২৫%)</div>
          <div
            className={`num text-base font-bold mt-0.5 ${
              report.lowMarginJobs.length > 0
                ? "text-[#b45309]"
                : "text-[#15803d]"
            }`}
          >
            {report.lowMarginJobs.length}টি
          </div>
          <div className="text-[10px] text-[#6b7280] mt-0.5">
            পার্টস খরচ বেশি বা চার্জ কম ধরা জব
          </div>
        </div>
      </div>

      {/* Tier Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs min-w-[700px]">
          <thead>
            <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
              <th className="py-2 px-3">বিল-সাইজ টিয়ার</th>
              <th className="py-2 px-2 text-right">জব (অংশ %)</th>
              <th className="py-2 px-2 text-right">মোট বিল</th>
              <th className="py-2 px-2 text-right">পার্টস খরচ</th>
              <th className="py-2 px-2 text-right">নিট লাভ (অংশ %)</th>
              <th className="py-2 px-3 text-right">গড় মার্জিন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e7eb]">
            {report.tiers.map((tier) => (
              <tr key={tier.key} className="hover:bg-[#f9fafb]">
                <td className="py-2 px-3">
                  <div className="font-semibold text-[#111827]">
                    {tier.label}{" "}
                    <span className="num text-[11px] font-normal text-[#4b5563]">
                      ({tier.rangeLabel})
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-36 bg-[#e5e7eb] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-[#0f766e]"
                      style={{
                        width: `${Math.max(
                          tier.profitSharePct > 0 ? 3 : 0,
                          Math.min(100, tier.profitSharePct)
                        )}%`,
                      }}
                    />
                  </div>
                </td>
                <td className="py-2 px-2 text-right num text-[#374151]">
                  <strong className="text-[#111827]">{tier.jobCount}টি</strong>{" "}
                  <span className="text-[10px] text-[#6b7280]">
                    ({tier.jobSharePct}%)
                  </span>
                </td>
                <td className="py-2 px-2 text-right num font-medium text-[#111827]">
                  {formatBDT(tier.totalRevenue)}
                </td>
                <td className="py-2 px-2 text-right num text-[#4b5563]">
                  {formatBDT(tier.totalPartsCost)}
                </td>
                <td className="py-2 px-2 text-right num font-bold text-[#15803d]">
                  {formatBDT(tier.totalProfit)}{" "}
                  <span className="text-[10px] font-normal text-[#4b5563]">
                    ({tier.profitSharePct}%)
                  </span>
                </td>
                <td className="py-2 px-3 text-right num">
                  <span
                    className={`inline-block px-1.5 py-0.5 rounded-[3px] border text-[11px] font-bold ${
                      tier.jobCount === 0
                        ? "bg-[#f3f4f6] text-[#6b7280] border-[#d1d5db]"
                        : tier.avgMarginPct >= 50
                        ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                        : tier.avgMarginPct >= 25
                        ? "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
                        : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                    }`}
                  >
                    {tier.jobCount > 0 ? `${tier.avgMarginPct}%` : "—"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Low-Margin Alert Strip */}
      {report.lowMarginJobs.length > 0 && (
        <div className="border-t border-[#fde68a] bg-[#fffbeb]/70 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-[#b45309] mb-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            কম-মার্জিন সতর্কতা (&lt;২৫% মার্জিন — শীর্ষ{" "}
            {Math.min(4, report.lowMarginJobs.length)}টি জব):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {report.lowMarginJobs.slice(0, 4).map(({ job, netProfit, marginPct }) => (
              <div
                key={job.id}
                className="flex items-center justify-between gap-2 rounded-[4px] border border-[#fde68a] bg-white px-2.5 py-1.5 text-[11px]"
              >
                <div className="truncate">
                  <span className="font-mono font-bold text-[#0f766e]">
                    {job.id}
                  </span>{" "}
                  <span className="font-semibold text-[#111827]">
                    {job.device_model}
                  </span>
                </div>
                <div className="num whitespace-nowrap font-semibold text-[#b91c1c]">
                  লাভ {formatBDT(netProfit)} ({marginPct}%)
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

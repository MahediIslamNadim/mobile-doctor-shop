"use client";

import React, { useMemo } from "react";
import { Download, Users } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import {
  buildCustomerRetentionCsv,
  computeCustomerRetentionReport,
} from "@/lib/customerRetention";
import { formatBDT, todayDateKey } from "@/lib/format";

export function CustomerRetentionPanel() {
  const { jobs, showToast } = useLedger();

  const report = useMemo(() => computeCustomerRetentionReport(jobs, 5), [jobs]);

  const handleExportCsv = () => {
    const csv = buildCustomerRetentionCsv(report);
    const filename = `mobile-doctor-customer-retention-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`কাস্টমার রিটেনশন রিপোর্ট CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <section
      aria-label="কাস্টমার রিটেনশন ও রিপিট বিজনেস বিশ্লেষণ"
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
    >
      <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#0f766e]" />
          <div>
            <h3 className="text-xs font-bold text-[#111827]">
              কাস্টমার রিটেনশন ও রিপিট-বিজনেস বিশ্লেষণ (Customer Retention &amp; Repeat Revenue)
            </h3>
            <p className="text-[11px] text-[#4b5563]">
              নতুন বনাম নিয়মিত/VIP কাস্টমারদের জব শেয়ার, পুনরায় আসার হার ও শীর্ষ রিপিট গ্রাহক তালিকা
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={report.uniqueCustomerCount === 0}
          className="ledger-btn-secondary py-1 px-2.5 text-[11px] disabled:opacity-50"
          id="export-customer-retention-csv-btn"
        >
          <Download className="w-3.5 h-3.5 text-[#0f766e]" />
          CSV
        </button>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#e5e7eb] border-b border-[#d1d5db]">
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">মোট ইউনিক কাস্টমার</div>
          <div className="num text-base font-bold text-[#111827] mt-0.5">
            {report.uniqueCustomerCount}জন
          </div>
          <div className="text-[10px] text-[#6b7280] num mt-0.5">
            গড় ভিজিট: {report.avgVisitsPerCustomer} জব/গ্রাহক
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">রিপিট কাস্টমার হার</div>
          <div className="num text-base font-bold text-[#0f766e] mt-0.5">
            {report.repeatRatePct}%
          </div>
          <div className="text-[10px] text-[#6b7280] num mt-0.5">
            {report.repeatCustomerCount}জন (২+ বার এসেছেন)
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">রিপিট কাস্টমার আয়ের অংশ</div>
          <div className="num text-base font-bold text-[#15803d] mt-0.5">
            {report.repeatRevenueSharePct}%
          </div>
          <div className="text-[10px] text-[#6b7280] num mt-0.5">
            রিপিট বিল: {formatBDT(report.repeatRevenue)}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">রিপিট কাস্টমার নিট লাভ</div>
          <div className="num text-base font-bold text-[#111827] mt-0.5">
            {formatBDT(report.repeatProfit)}
          </div>
          <div className="text-[10px] text-[#6b7280] mt-0.5">
            স্থায়ী গ্রাহক ও B2B পার্টনার থেকে
          </div>
        </div>
      </div>

      {/* Cohort Breakdown + Top Repeat Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#e5e7eb]">
        <div className="lg:col-span-6 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                <th className="py-2 px-3">ভিজিট কোহর্ট</th>
                <th className="py-2 px-2 text-right">গ্রাহক</th>
                <th className="py-2 px-2 text-right">জব</th>
                <th className="py-2 px-3 text-right">আয় (অংশ %)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {report.cohorts.map((row) => (
                <tr key={row.key} className="hover:bg-[#f9fafb]">
                  <td className="py-2 px-3">
                    <div className="font-semibold text-[#111827]">
                      {row.label}{" "}
                      <span className="text-[10px] font-normal text-[#6b7280]">
                        ({row.rangeLabel})
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-32 bg-[#e5e7eb] rounded-[2px] overflow-hidden">
                      <div
                        className="h-full bg-[#0f766e]"
                        style={{
                          width: `${Math.max(
                            row.revenueSharePct > 0 ? 3 : 0,
                            Math.min(100, row.revenueSharePct)
                          )}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right num text-[#374151]">
                    <strong className="text-[#111827]">
                      {row.customerCount}
                    </strong>{" "}
                    <span className="text-[10px] text-[#6b7280]">
                      ({row.customerSharePct}%)
                    </span>
                  </td>
                  <td className="py-2 px-2 text-right num text-[#4b5563]">
                    {row.jobCount}টি
                  </td>
                  <td className="py-2 px-3 text-right num font-semibold text-[#15803d]">
                    {formatBDT(row.totalRevenue)}{" "}
                    <span className="text-[10px] font-normal text-[#4b5563]">
                      ({row.revenueSharePct}%)
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-6 overflow-x-auto">
          <div className="px-3 py-2 bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
            শীর্ষ রিপিট কাস্টমার ও পার্টনার (Top Returning)
          </div>
          {report.topRepeatCustomers.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[#6b7280]">
              এখনো ২+ বার আসা কোনো রিপিট কাস্টমার নেই।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <tbody className="divide-y divide-[#e5e7eb]">
                {report.topRepeatCustomers.map((c) => (
                  <tr key={c.customerKey} className="hover:bg-[#f9fafb]">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                        <span className="truncate max-w-[160px]">{c.name}</span>
                        {c.customerType === "B2B" && (
                          <span className="px-1 py-0.2 rounded-[3px] border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] text-[9px] font-bold">
                            B2B
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#6b7280] num">
                        {c.phone || "ফোন নেই"} · শেষ ভিজিট: {c.lastVisitDate}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right num font-bold text-[#0f766e] whitespace-nowrap">
                      {c.visitCount} জব
                    </td>
                    <td className="py-2 px-3 text-right num whitespace-nowrap">
                      <div className="font-bold text-[#111827]">
                        {formatBDT(c.totalRevenue)}
                      </div>
                      <div className="text-[10px] text-[#15803d]">
                        লাভ {formatBDT(c.totalProfit)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

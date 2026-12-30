"use client";

import React, { useMemo } from "react";
import { ShieldCheck } from "lucide-react";
import { AnalyticsPeriodFilter } from "@/lib/analytics";
import { formatBDT } from "@/lib/format";
import { computeRepairQualityAudit } from "@/lib/qualityAudit";
import { RepairJob } from "@/lib/types";

interface QualityAuditPanelProps {
  jobs: RepairJob[];
  period: AnalyticsPeriodFilter;
}

export function QualityAuditPanel({ jobs, period }: QualityAuditPanelProps) {
  const qualityReport = useMemo(
    () => computeRepairQualityAudit(jobs, period),
    [jobs, period]
  );

  return (
    <section
      aria-label="রিপেয়ার কোয়ালিটি ও রি-ওয়ার্ক অডিট"
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
      id="analytics-quality-audit-section"
    >
      <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />
          <h3 className="text-xs font-bold text-[#111827]">
            রিপেয়ার কোয়ালিটি, রিটার্ন ও ওয়ারেন্টি রি-ওয়ার্ক অডিট (Quality &amp; Rework)
          </h3>
        </div>
        {qualityReport.grade !== "NO_DATA" && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-[4px] border num ${
              qualityReport.grade === "EXCELLENT"
                ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                : qualityReport.grade === "GOOD"
                ? "bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]"
                : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
            }`}
          >
            {qualityReport.grade === "EXCELLENT"
              ? `চমৎকার কোয়ালিটি (${qualityReport.firstTimeFixRatePct}%)`
              : qualityReport.grade === "GOOD"
              ? `ভালো কোয়ালিটি (${qualityReport.firstTimeFixRatePct}%)`
              : `সতর্কতা প্রয়োজন (${qualityReport.firstTimeFixRatePct}%)`}
          </span>
        )}
      </div>

      {qualityReport.closedCount === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-[#6b7280]">
          এই সময়কালে কোয়ালিটি অডিটের জন্য কোনো ডেলিভার্ড বা রিটার্ন জব নেই।
        </div>
      ) : (
        <div>
          {/* 4-Column Quality KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#e5e7eb] text-xs num">
            <div className="p-3 border-b lg:border-b-0 border-r border-[#e5e7eb]">
              <div className="text-[11px] text-[#4b5563]">সফল রিপেয়ার রেট</div>
              <div className="text-lg font-bold text-[#15803d] mt-0.5">
                {qualityReport.firstTimeFixRatePct}%
              </div>
              <div className="text-[10px] text-[#4b5563]">
                ডেলিভার্ড {qualityReport.deliveredCount} / {qualityReport.closedCount}টি
              </div>
            </div>

            <div className="p-3 border-b lg:border-b-0 lg:border-r border-[#e5e7eb]">
              <div className="text-[11px] text-[#4b5563]">রিটার্ন রেট (Returned)</div>
              <div
                className={`text-lg font-bold mt-0.5 ${
                  qualityReport.returnRatePct >= 10
                    ? "text-[#b91c1c]"
                    : qualityReport.returnRatePct > 0
                    ? "text-[#b45309]"
                    : "text-[#15803d]"
                }`}
              >
                {qualityReport.returnRatePct}%
              </div>
              <div className="text-[10px] text-[#4b5563]">
                মোট রিটার্ন: {qualityReport.returnedCount}টি জব
              </div>
            </div>

            <div className="p-3 border-r border-[#e5e7eb]">
              <div className="text-[11px] text-[#4b5563]">রিটার্নে পার্টস ক্ষতি</div>
              <div
                className={`text-lg font-bold mt-0.5 ${
                  qualityReport.returnedPartsCost > 0
                    ? "text-[#b91c1c]"
                    : "text-[#15803d]"
                }`}
              >
                {formatBDT(qualityReport.returnedPartsCost)}
              </div>
              <div className="text-[10px] text-[#4b5563]">
                রিটার্ন জবে খরচ হওয়া পার্টস
              </div>
            </div>

            <div className="p-3">
              <div className="text-[11px] text-[#4b5563]">রিপিট কামব্যাক (≤৩০ দিন)</div>
              <div
                className={`text-lg font-bold mt-0.5 ${
                  qualityReport.warrantyComebackCount > 0
                    ? "text-[#b45309]"
                    : "text-[#111827]"
                }`}
              >
                {qualityReport.comebackCount}টি
              </div>
              <div className="text-[10px] text-[#4b5563]">
                ওয়ারেন্টির ভেতরে: {qualityReport.warrantyComebackCount}টি
              </div>
            </div>
          </div>

          {/* 2-Column Breakdown: Category Return Hotspots + Repeat Comebacks */}
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#e5e7eb]">
            <div className="lg:col-span-6 overflow-x-auto">
              <div className="px-3 py-2 bg-[#f9fafb] border-b border-[#e5e7eb] text-[11px] font-bold text-[#374151]">
                কাজের ধরন অনুযায়ী রিটার্ন হার (Return Hotspots)
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#4b5563]">
                    <th className="py-1.5 px-3">ক্যাটাগরি</th>
                    <th className="py-1.5 px-2 text-right">মোট</th>
                    <th className="py-1.5 px-2 text-right">রিটার্ন</th>
                    <th className="py-1.5 px-2 text-right">রিটার্ন %</th>
                    <th className="py-1.5 px-3 text-right">পার্টস ক্ষতি</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {qualityReport.problemReturnRates.map((row) => (
                    <tr key={row.category} className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-semibold text-[#111827]">
                        {row.category}
                      </td>
                      <td className="py-2 px-2 text-right num text-[#4b5563]">
                        {row.closedCount}
                      </td>
                      <td className="py-2 px-2 text-right num font-semibold text-[#b91c1c]">
                        {row.returnedCount}
                      </td>
                      <td className="py-2 px-2 text-right num">
                        <span
                          className={`font-bold ${
                            row.returnRatePct >= 15
                              ? "text-[#b91c1c]"
                              : row.returnRatePct > 0
                              ? "text-[#b45309]"
                              : "text-[#15803d]"
                          }`}
                        >
                          {row.returnRatePct}%
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right num text-[#4b5563]">
                        {row.returnedPartsCost > 0
                          ? formatBDT(row.returnedPartsCost)
                          : "৳0"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-6 overflow-x-auto">
              <div className="px-3 py-2 bg-[#f9fafb] border-b border-[#e5e7eb] text-[11px] font-bold text-[#374151]">
                সাম্প্রতিক রিপিট ডিভাইস কামব্যাক / ওয়ারেন্টি রি-ওয়ার্ক
              </div>
              {qualityReport.comebackCases.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#15803d] font-medium">
                  এই সময়ে একই ডিভাইস ৩০ দিন বা ওয়ারেন্টির মধ্যে পুনরায় ফিরে আসেনি।
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#4b5563]">
                      <th className="py-1.5 px-3">কাস্টমার ও মডেল</th>
                      <th className="py-1.5 px-2">জব ট্র্যাক</th>
                      <th className="py-1.5 px-3 text-right">ব্যবধান</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {qualityReport.comebackCases.map((item) => (
                      <tr key={item.currentJobId} className="hover:bg-[#f9fafb]">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827]">
                            {item.customerName} · {item.deviceModel}
                          </div>
                          <div className="text-[10px] text-[#4b5563]">
                            {item.problem}
                          </div>
                        </td>
                        <td className="py-2 px-2 font-mono text-[10px] text-[#0f766e] whitespace-nowrap">
                          {item.previousJobId} → {item.currentJobId}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap num">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-[3px] border text-[10px] font-bold ${
                              item.withinWarranty
                                ? "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                                : "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
                            }`}
                          >
                            {item.daysBetween} দিন
                            {item.withinWarranty ? " · ওয়ারেন্টি" : ""}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="px-3.5 py-2 border-t border-[#e5e7eb] bg-[#f9fafb] text-[11px] font-medium text-[#374151]">
            {qualityReport.insightBn}
          </div>
        </div>
      )}
    </section>
  );
}

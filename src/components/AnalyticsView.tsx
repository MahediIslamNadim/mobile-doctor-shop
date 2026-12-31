"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  Calendar,
  CalendarDays,
  Clock,
  FileSpreadsheet,
  Printer,
  ShieldAlert,
  Smartphone,
  Store,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  AnalyticsGranularity,
  AnalyticsPeriodFilter,
  computeBalanceSheet,
  computePeriodTrends,
  getAvailableAnalyticsMonths,
} from "@/lib/analytics";
import { computeDeviceProfitability } from "@/lib/deviceAnalytics";
import {
  computeTurnaroundAnalytics,
  formatTurnaroundDuration,
} from "@/lib/turnaroundAnalytics";
import { computeWeekdayAnalytics } from "@/lib/weekdayAnalytics";
import { computeExpenseAnalytics } from "@/lib/expenseAnalytics";
import { computeChannelAnalytics } from "@/lib/channelAnalytics";
import { formatBDT } from "@/lib/format";
import {
  CATEGORY_SHORT_LABELS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from "@/lib/types";
import { CashbookStatementModal } from "./CashbookStatementModal";
import { MoMComparisonPanel } from "./MoMComparisonPanel";
import { MonthlyCalendarPanel } from "./MonthlyCalendarPanel";
import { QualityAuditPanel } from "./QualityAuditPanel";
import { MarginTiersPanel } from "./MarginTiersPanel";
import { CustomerRetentionPanel } from "./CustomerRetentionPanel";

interface AnalyticsViewProps {
  onOpenBalanceSheet: (period: AnalyticsPeriodFilter) => void;
}

export function AnalyticsView({ onOpenBalanceSheet }: AnalyticsViewProps) {
  const { jobs, jobEvents, transactions, inventoryParts } = useLedger();

  const availableMonths = useMemo(
    () => getAvailableAnalyticsMonths(jobs, transactions),
    [jobs, transactions]
  );

  const [selectedPeriod, setSelectedPeriod] = useState<AnalyticsPeriodFilter>(
    availableMonths[0] || "ALL"
  );
  const [trendGranularity, setTrendGranularity] =
    useState<AnalyticsGranularity>("monthly");
  const [statementOpen, setStatementOpen] = useState(false);

  const report = useMemo(
    () =>
      computeBalanceSheet(jobs, transactions, inventoryParts, selectedPeriod),
    [jobs, transactions, inventoryParts, selectedPeriod]
  );

  const trends = useMemo(
    () => computePeriodTrends(jobs, transactions, trendGranularity, 12),
    [jobs, transactions, trendGranularity]
  );

  const deviceReport = useMemo(
    () => computeDeviceProfitability(jobs, jobEvents, selectedPeriod),
    [jobs, jobEvents, selectedPeriod]
  );

  const tatReport = useMemo(
    () => computeTurnaroundAnalytics(jobs, selectedPeriod),
    [jobs, selectedPeriod]
  );

  const weekdayReport = useMemo(
    () => computeWeekdayAnalytics(jobs, transactions, selectedPeriod),
    [jobs, transactions, selectedPeriod]
  );

  const expenseReport = useMemo(
    () => computeExpenseAnalytics(jobs, transactions, selectedPeriod, 5),
    [jobs, transactions, selectedPeriod]
  );

  const channelReport = useMemo(
    () => computeChannelAnalytics(jobs, jobEvents, selectedPeriod),
    [jobs, jobEvents, selectedPeriod]
  );

  const maxWeekdayIncome = Math.max(
    1,
    ...weekdayReport.days.map((d) => d.cashIncome)
  );

  const maxBrandProfit = Math.max(
    1,
    ...deviceReport.brands.map((b) => Math.max(0, b.netProfit))
  );

  const maxServiceProfit = Math.max(
    1,
    ...report.serviceBreakdown.map((r) => Math.max(0, r.netProfit))
  );
  const maxTrendBar = Math.max(
    1,
    ...trends.map((t) => Math.max(t.cashIncome, t.cashExpense, t.jobNetProfit))
  );

  return (
    <div className="space-y-4">
      {/* Top Action & Filter Bar */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#111827] flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-[#0f766e]" />
            অ্যাডভান্সড লাভ-ক্ষতি ও রিপেয়ার অ্যানালিটিক্স
          </h2>
          <p className="text-[11px] text-[#4b5563] mt-0.5">
            মাসিক/সাপ্তাহিক রিপোর্ট, কাজের ধরন অনুযায়ী নিট লাভ ও ১-ক্লিক ব্যালেন্স শিট
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#4b5563]" />
            <select
              aria-label="সময়কাল নির্বাচন"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="ledger-input py-1.5 text-xs min-w-[165px]"
              id="analytics-period-select"
            >
              <option value="ALL">সর্বমোট হিসাব (All Time)</option>
              <option value="LAST_7_DAYS">গত ৭ দিন (সাপ্তাহিক)</option>
              {availableMonths.map((month) => (
                <option key={month} value={month}>
                  মাস: {month}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setStatementOpen(true)}
            className="ledger-btn-secondary py-1.5 px-3 text-xs"
            id="open-cashbook-statement-btn"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0f766e]" />
            ক্যাশবুক স্টেটমেন্ট
          </button>

          <button
            type="button"
            onClick={() => onOpenBalanceSheet(selectedPeriod)}
            className="ledger-btn-primary py-1.5 px-3 text-xs"
            id="open-balance-sheet-btn"
          >
            <Printer className="w-3.5 h-3.5" />
            ব্যালেন্স শিট প্রিন্ট
          </button>
        </div>
      </section>

      {/* Top Profitable Category Callout Strip */}
      {report.topProfitService && (
        <div className="border border-[#99f6e4] bg-[#f0fdfa] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0f766e]">
          <div className="flex items-center gap-2 font-semibold">
            <Award className="w-4 h-4 shrink-0" />
            <span>
              সর্বোচ্চ নিট লাভের খাত ({report.periodLabel}):{" "}
              <strong className="text-[#111827]">
                {report.topProfitService.label}
              </strong>{" "}
              — নিট লাভ{" "}
              <span className="num font-bold">
                {formatBDT(report.topProfitService.netProfit)}
              </span>{" "}
              ({report.topProfitService.count}টি কাজ, মার্জিন{" "}
              <span className="num">
                {report.topProfitService.marginPct.toFixed(1)}%
              </span>
              )
            </span>
          </div>
          <span className="num text-[11px] font-bold">
            মোট লাভের {report.topProfitService.shareOfProfitPct.toFixed(1)}%
          </span>
        </div>
      )}

      {/* Flat 4-Column Period KPI Strip */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <div className="p-3.5 border-b border-r lg:border-b-0 border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              নগদ আয় ({report.periodKey === "ALL" ? "সর্বমোট" : report.periodKey})
            </div>
            <div className="num text-xl font-bold text-[#15803d] mt-1">
              {formatBDT(report.totalIncome)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              রিপেয়ার {formatBDT(report.incomeByCategory.repair)} · এক্সেসরিজ{" "}
              {formatBDT(report.incomeByCategory.accessories)}
            </div>
          </div>

          <div className="p-3.5 border-b lg:border-b-0 lg:border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট নগদ খরচ
            </div>
            <div className="num text-xl font-bold text-[#b91c1c] mt-1">
              {formatBDT(report.totalExpense)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              পার্টস {formatBDT(report.expenseByCategory.parts)} · ভাড়া{" "}
              {formatBDT(report.expenseByCategory.rent)}
            </div>
          </div>

          <div className="p-3.5 border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              নিট ক্যাশ উদ্বৃত্ত (Net Cashflow)
            </div>
            <div
              className={`num text-xl font-bold mt-1 ${
                report.netCashflow >= 0 ? "text-[#111827]" : "text-[#b91c1c]"
              }`}
            >
              {formatBDT(report.netCashflow)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              আয় − ব্যয় ({report.jobCount}টি জব)
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] font-medium text-[#4b5563]">
              রিপেয়ার নিট লাভ (Service − Parts)
            </div>
            <div className="num text-xl font-bold text-[#0f766e] mt-1">
              {formatBDT(report.grossRepairProfit)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              গড় মার্জিন {report.avgRepairMarginPct.toFixed(1)}% · বাকি{" "}
              {formatBDT(report.uncollectedPeriodDue)}
            </div>
          </div>
        </div>
      </section>

      {/* Service-Type Net Profit Breakdown Table */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#111827]">
            কাজের ধরন অনুযায়ী নিট লাভ ব্রেকডাউন (Display, IC Repair, FRP, Accessories)
          </h3>
          <span className="text-[11px] text-[#4b5563]">
            সর্বোচ্চ লাভ অনুযায়ী সাজানো (রিটার্নড জব বাদে)
          </span>
        </div>

        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-xs text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                <th className="px-3 py-2 font-semibold">কাজের ধরন</th>
                <th className="px-3 py-2 font-semibold text-right">কাজের সংখ্যা</th>
                <th className="px-3 py-2 font-semibold text-right">মোট বিল / বিক্রি</th>
                <th className="px-3 py-2 font-semibold text-right">পার্টস খরচ</th>
                <th className="px-3 py-2 font-semibold text-right">নিট লাভ</th>
                <th className="px-3 py-2 font-semibold text-right">গড় লাভ</th>
                <th className="px-3 py-2 font-semibold text-right">মার্জিন %</th>
                <th className="px-3 py-2 font-semibold w-40">লাভের অনুপাত</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {report.serviceBreakdown.map((row, idx) => {
                const barWidth =
                  row.netProfit > 0
                    ? Math.max(3, Math.round((row.netProfit / maxServiceProfit) * 100))
                    : 0;
                const isTop = idx === 0 && row.netProfit > 0;
                return (
                  <tr
                    key={row.category}
                    className={isTop ? "bg-[#f0fdfa]" : "hover:bg-[#f9fafb]"}
                  >
                    <td className="px-3 py-2 font-semibold text-[#111827]">
                      {row.label}
                      {isTop && (
                        <span className="ml-1.5 inline-block rounded-[4px] border border-[#99f6e4] bg-white px-1.5 py-0.2 text-[10px] font-bold text-[#0f766e]">
                          Top Profit
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right num text-[#4b5563]">
                      {row.count}
                    </td>
                    <td className="px-3 py-2 text-right num font-medium text-[#111827]">
                      {formatBDT(row.revenue)}
                    </td>
                    <td className="px-3 py-2 text-right num text-[#b91c1c]">
                      {formatBDT(row.partsCost)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right num font-bold ${
                        row.netProfit >= 0 ? "text-[#15803d]" : "text-[#b91c1c]"
                      }`}
                    >
                      {formatBDT(row.netProfit)}
                    </td>
                    <td className="px-3 py-2 text-right num text-[#4b5563]">
                      {formatBDT(row.avgProfit)}
                    </td>
                    <td className="px-3 py-2 text-right num font-semibold text-[#111827]">
                      {row.marginPct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-3 bg-[#f3f4f6] border border-[#e5e7eb] rounded-[2px] overflow-hidden">
                          <div
                            className={`h-full ${
                              isTop ? "bg-[#0f766e]" : "bg-[#15803d]"
                            }`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="num text-[10px] text-[#4b5563] w-9 text-right">
                          {row.shareOfProfitPct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Monthly / Weekly Trend Report */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#0f766e]" />
            {trendGranularity === "monthly"
              ? "মাসিক লাভ-ক্ষতি ও ক্যাশফ্লো ট্রেন্ড (Monthly Report)"
              : "সাপ্তাহিক লাভ-ক্ষতি ও ক্যাশফ্লো ট্রেন্ড (Weekly Report)"}
          </h3>
          <div className="inline-flex border border-[#d1d5db] rounded-[4px] overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setTrendGranularity("monthly")}
              className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                trendGranularity === "monthly"
                  ? "bg-[#0f766e] text-white"
                  : "text-[#4b5563] hover:bg-[#f9fafb]"
              }`}
            >
              মাসিক (Monthly)
            </button>
            <button
              type="button"
              onClick={() => setTrendGranularity("weekly")}
              className={`px-2.5 py-1 text-[11px] font-semibold border-l border-[#d1d5db] cursor-pointer ${
                trendGranularity === "weekly"
                  ? "bg-[#0f766e] text-white"
                  : "text-[#4b5563] hover:bg-[#f9fafb]"
              }`}
            >
              সাপ্তাহিক (Weekly)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-xs text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                <th className="px-3 py-2 font-semibold">সময়কাল</th>
                <th className="px-3 py-2 font-semibold text-right">মোট জব</th>
                <th className="px-3 py-2 font-semibold text-right">নগদ আয়</th>
                <th className="px-3 py-2 font-semibold text-right">নগদ খরচ</th>
                <th className="px-3 py-2 font-semibold text-right">নিট ক্যাশফ্লো</th>
                <th className="px-3 py-2 font-semibold text-right">রিপেয়ার নিট লাভ</th>
                <th className="px-3 py-2 font-semibold w-44">আয় বনাম ব্যয়</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {trends.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-6 text-center text-[#4b5563]"
                  >
                    এখনো কোনো ট্রেন্ড ডেটা পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                trends.map((row) => {
                  const incW =
                    row.cashIncome > 0
                      ? Math.max(2, Math.round((row.cashIncome / maxTrendBar) * 100))
                      : 0;
                  const expW =
                    row.cashExpense > 0
                      ? Math.max(2, Math.round((row.cashExpense / maxTrendBar) * 100))
                      : 0;
                  return (
                    <tr key={row.periodKey} className="hover:bg-[#f9fafb]">
                      <td className="px-3 py-2 font-mono font-semibold text-[#111827] whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="px-3 py-2 text-right num text-[#4b5563]">
                        {row.jobCount}{" "}
                        <span className="text-[10px]">
                          ({row.deliveredCount} ডেলিভার্ড)
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right num font-semibold text-[#15803d]">
                        {formatBDT(row.cashIncome)}
                      </td>
                      <td className="px-3 py-2 text-right num text-[#b91c1c]">
                        {formatBDT(row.cashExpense)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right num font-bold ${
                          row.netCashflow >= 0
                            ? "text-[#111827]"
                            : "text-[#b91c1c]"
                        }`}
                      >
                        {formatBDT(row.netCashflow)}
                      </td>
                      <td className="px-3 py-2 text-right num font-bold text-[#0f766e]">
                        {formatBDT(row.jobNetProfit)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="space-y-1">
                          <div className="h-2 bg-[#f3f4f6] border border-[#e5e7eb] rounded-[2px] overflow-hidden">
                            <div
                              className="h-full bg-[#15803d]"
                              style={{ width: `${incW}%` }}
                              title={`আয়: ${formatBDT(row.cashIncome)}`}
                            />
                          </div>
                          <div className="h-2 bg-[#f3f4f6] border border-[#e5e7eb] rounded-[2px] overflow-hidden">
                            <div
                              className="h-full bg-[#b91c1c]"
                              style={{ width: `${expW}%` }}
                              title={`ব্যয়: ${formatBDT(row.cashExpense)}`}
                            />
                          </div>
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

      {/* Bottom 2-Column Grid: Retail vs B2B + Balance Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Retail vs B2B Profitability */}
        <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5">
            <h3 className="text-xs font-bold text-[#111827]">
              রিটেইল বনাম B2B পার্টনার লাভ তুলনা
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                  <th className="px-3 py-2 font-semibold">কাস্টমার ধরন</th>
                  <th className="px-3 py-2 font-semibold text-right">জব</th>
                  <th className="px-3 py-2 font-semibold text-right">মোট বিল</th>
                  <th className="px-3 py-2 font-semibold text-right">নিট লাভ</th>
                  <th className="px-3 py-2 font-semibold text-right">বাকি</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {report.customerSegments.map((seg) => (
                  <tr key={seg.type}>
                    <td className="px-3 py-2 font-semibold text-[#111827]">
                      {seg.label}
                    </td>
                    <td className="px-3 py-2 text-right num text-[#4b5563]">
                      {seg.jobCount}
                    </td>
                    <td className="px-3 py-2 text-right num">
                      {formatBDT(seg.billed)}
                    </td>
                    <td className="px-3 py-2 text-right num font-bold text-[#15803d]">
                      {formatBDT(seg.netProfit)}
                    </td>
                    <td className="px-3 py-2 text-right num font-semibold text-[#b45309]">
                      {formatBDT(seg.due)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Assets & Category Quick Summary */}
        <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#111827]">
              দোকানের বর্তমান সম্পদ ও খাতভিত্তিক সারাংশ
            </h3>
            <button
              type="button"
              onClick={() => onOpenBalanceSheet(selectedPeriod)}
              className="text-[11px] font-semibold text-[#0f766e] hover:underline cursor-pointer"
            >
              পূর্ণ ব্যালেন্স শিট
            </button>
          </div>
          <div className="p-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 num">
              <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2">
                <div className="text-[10px] text-[#4b5563]">হাতে নগদ</div>
                <div className="font-bold text-[#111827]">
                  {formatBDT(report.allTimeCashInHand)}
                </div>
              </div>
              <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2">
                <div className="text-[10px] text-[#4b5563]">মোট পাওনা (Due)</div>
                <div className="font-bold text-[#b45309]">
                  {formatBDT(report.totalReceivables)}
                </div>
              </div>
              <div className="border border-[#99f6e4] bg-[#f0fdfa] rounded-[4px] p-2 col-span-2 sm:col-span-1">
                <div className="text-[10px] text-[#0f766e]">মোট দোকান সম্পদ</div>
                <div className="font-bold text-[#0f766e]">
                  {formatBDT(report.totalEstimatedEquity)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#e5e7eb]">
              <div>
                <div className="text-[11px] font-semibold text-[#4b5563] mb-1">
                  আয়ের খাত
                </div>
                {INCOME_CATEGORIES.map((cat) => (
                  <div
                    key={cat}
                    className="flex justify-between py-0.5 text-[11px]"
                  >
                    <span>{CATEGORY_SHORT_LABELS[cat]}</span>
                    <span className="num font-semibold text-[#15803d]">
                      {formatBDT(report.incomeByCategory[cat])}
                    </span>
                  </div>
                ))}
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#4b5563] mb-1">
                  ব্যয়ের খাত
                </div>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <div
                    key={cat}
                    className="flex justify-between py-0.5 text-[11px]"
                  >
                    <span>{CATEGORY_SHORT_LABELS[cat]}</span>
                    <span className="num font-semibold text-[#b91c1c]">
                      {formatBDT(report.expenseByCategory[cat])}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Device Brand/Model Profitability & Repair Quality Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[4px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#f9fafb] border-b border-[#d1d5db] flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-[#111827] flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#0f766e]" />
              ব্র্যান্ড অনুযায়ী লাভ ও ভলিউম (Brand Profitability)
            </h3>
            <span className="text-[11px] text-[#4b5563] num">
              {deviceReport.brands.length}টি ব্র্যান্ড
            </span>
          </div>

          {deviceReport.brands.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-[#6b7280]">
              এই সময়ে কোনো ডিভাইস রিপেয়ার ডেটা নেই।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                    <th className="py-2 px-3">ব্র্যান্ড</th>
                    <th className="py-2 px-2 text-right">জব</th>
                    <th className="py-2 px-2 text-right">আয়</th>
                    <th className="py-2 px-2 text-right">নিট লাভ</th>
                    <th className="py-2 px-3 text-right">রিটার্ন %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {deviceReport.brands.map((row) => {
                    const barWidth = Math.max(
                      row.netProfit > 0 ? 4 : 0,
                      Math.round((Math.max(0, row.netProfit) / maxBrandProfit) * 100)
                    );
                    return (
                      <tr key={row.brand} className="hover:bg-[#f9fafb]">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827]">
                            {row.brand}
                          </div>
                          <div className="mt-1 h-1.5 w-full bg-[#e5e7eb] rounded-[2px] overflow-hidden">
                            <div
                              className="h-full bg-[#0f766e]"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num text-[#374151]">
                          {row.totalJobs}
                        </td>
                        <td className="py-2 px-2 text-right num text-[#111827]">
                          {formatBDT(row.revenue)}
                        </td>
                        <td
                          className={`py-2 px-2 text-right num font-semibold ${
                            row.netProfit >= 0 ? "text-[#15803d]" : "text-[#b91c1c]"
                          }`}
                        >
                          {formatBDT(row.netProfit)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right num font-semibold ${
                            row.returnRatePct >= 15
                              ? "text-[#b91c1c]"
                              : row.returnRatePct > 0
                                ? "text-[#b45309]"
                                : "text-[#4b5563]"
                          }`}
                        >
                          {row.returnRatePct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[4px] overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 bg-[#f9fafb] border-b border-[#d1d5db] flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-[#111827] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#0f766e]" />
              রিপেয়ার কোয়ালিটি ও শীর্ষ মডেল (Quality & Top Models)
            </h3>
            {deviceReport.topBrand && (
              <span className="text-[11px] font-semibold text-[#0f766e] bg-[#f0fdfa] border border-[#99f6e4] px-2 py-0.5 rounded-[3px]">
                সেরা: {deviceReport.topBrand.brand}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#d1d5db] border-b border-[#d1d5db] bg-[#f9fafb]">
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#4b5563]">সফল ডেলিভারি রেট</div>
              <div className="text-[16px] font-bold num text-[#15803d] mt-0.5">
                {deviceReport.successRatePct}%
              </div>
              <div className="text-[10px] text-[#6b7280] num">
                {deviceReport.deliveredCount}টি ডেলিভারড
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#4b5563]">রিটার্ন রেট</div>
              <div
                className={`text-[16px] font-bold num mt-0.5 ${
                  deviceReport.returnRatePct >= 15
                    ? "text-[#b91c1c]"
                    : deviceReport.returnRatePct > 0
                      ? "text-[#b45309]"
                      : "text-[#111827]"
                }`}
              >
                {deviceReport.returnRatePct}%
              </div>
              <div className="text-[10px] text-[#6b7280] num">
                {deviceReport.returnedCount}টি রিটার্নড
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[11px] text-[#4b5563]">ওয়ারেন্টি ক্লেইম</div>
              <div
                className={`text-[16px] font-bold num mt-0.5 ${
                  deviceReport.warrantyClaimCount > 0
                    ? "text-[#b45309]"
                    : "text-[#111827]"
                }`}
              >
                {deviceReport.warrantyClaimCount}টি
              </div>
              <div className="text-[10px] text-[#6b7280] num">
                হার: {deviceReport.warrantyClaimRatePct}%
              </div>
            </div>
          </div>

          {deviceReport.topModels.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-[#6b7280]">
              শীর্ষ মডেল দেখানোর মতো পর্যাপ্ত রিপেয়ার ডেটা নেই।
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                    <th className="py-2 px-3">মডেল</th>
                    <th className="py-2 px-2 text-right">জব</th>
                    <th className="py-2 px-2 text-right">আয়</th>
                    <th className="py-2 px-2 text-right">নিট লাভ</th>
                    <th className="py-2 px-3 text-right">গড় লাভ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {deviceReport.topModels.map((row) => (
                    <tr key={row.model} className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3">
                        <div className="font-semibold text-[#111827] truncate max-w-[180px]">
                          {row.model}
                        </div>
                        <div className="text-[10px] text-[#6b7280]">
                          {row.brand}
                          {row.warrantyClaims > 0 && (
                            <span className="ml-1.5 text-[#b45309] font-semibold">
                              • ওয়ারেন্টি {row.warrantyClaims}টি
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right num text-[#374151]">
                        {row.totalJobs}
                      </td>
                      <td className="py-2 px-2 text-right num text-[#111827]">
                        {formatBDT(row.revenue)}
                      </td>
                      <td
                        className={`py-2 px-2 text-right num font-semibold ${
                          row.netProfit >= 0 ? "text-[#15803d]" : "text-[#b91c1c]"
                        }`}
                      >
                        {formatBDT(row.netProfit)}
                      </td>
                      <td className="py-2 px-3 text-right num text-[#4b5563]">
                        {formatBDT(row.avgProfitPerJob)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Repair Turnaround Time (TAT) & Workshop Speed Analytics */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-xs font-bold text-[#111827]">
                রিপেয়ার টার্নঅ্যারাউন্ড টাইম (TAT) ও ওয়ার্কশপ স্পিড
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                জব গ্রহণ থেকে ডেলিভারি পর্যন্ত গড় সময়, সেম-ডে ডেলিভারি হার ও ক্যাটাগরি-ভিত্তিক গতি
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded-[4px] bg-[#f3f4f6] border border-[#d1d5db] text-[#374151] num">
              ডেলিভার্ড: {tatReport.deliveredCount}টি
            </span>
            {tatReport.over72hCount > 0 && (
              <span className="px-2 py-0.5 rounded-[4px] bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] font-semibold num">
                ৭২+ ঘণ্টা বিলম্ব: {tatReport.over72hCount}টি
              </span>
            )}
          </div>
        </div>

        {/* 4-Cell KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#e5e7eb] border-b border-[#d1d5db]">
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">গড় ডেলিভারি সময় (Avg TAT)</div>
            <div className="text-base font-bold text-[#111827] num mt-0.5">
              {tatReport.deliveredCount > 0
                ? formatTurnaroundDuration(tatReport.avgHours)
                : "—"}
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              মিডিয়ান: {tatReport.deliveredCount > 0 ? formatTurnaroundDuration(tatReport.medianHours) : "—"}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">সেম-ডে ডেলিভারি (≤২৪ ঘণ্টা)</div>
            <div className="text-base font-bold text-[#0f766e] num mt-0.5">
              {tatReport.sameDayRatePct}%
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              {tatReport.sameDayCount} / {tatReport.deliveredCount} জব • দ্রুততম: {formatTurnaroundDuration(tatReport.fastestHours)}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">৪৮ ঘণ্টার মধ্যে ডেলিভারি</div>
            <div className="text-base font-bold text-[#15803d] num mt-0.5">
              {tatReport.within48hRatePct}%
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              {tatReport.within48hCount}টি জব • সর্বোচ্চ: {formatTurnaroundDuration(tatReport.slowestHours)}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">বর্তমান বেঞ্চ ওয়ার্কলোড</div>
            <div className="text-base font-bold text-[#111827] num mt-0.5">
              {tatReport.activePendingCount + tatReport.activeWorkingCount + tatReport.activeReadyCount}টি সক্রিয়
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              পেন্ডিং {tatReport.activePendingCount} • কাজ চলছে {tatReport.activeWorkingCount} • রেডি {tatReport.activeReadyCount}
            </div>
          </div>
        </div>

        {/* Category Turnaround Breakdown Table */}
        {tatReport.byCategory.length === 0 ? (
          <div className="px-4 py-6 text-center text-[12px] text-[#6b7280]">
            এই সময়কালে ডেলিভার্ড জব না থাকায় টার্নঅ্যারাউন্ড হিসাব পাওয়া যায়নি।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                  <th className="py-2 px-3">রিপেয়ার ক্যাটাগরি</th>
                  <th className="py-2 px-2 text-right">ডেলিভার্ড</th>
                  <th className="py-2 px-2 text-right">গড় সময়</th>
                  <th className="py-2 px-2 text-right">সেম-ডে %</th>
                  <th className="py-2 px-2 text-right">দ্রুততম</th>
                  <th className="py-2 px-3 text-right">সর্বোচ্চ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {tatReport.byCategory.map((row) => (
                  <tr key={row.category} className="hover:bg-[#f9fafb]">
                    <td className="py-2 px-3 font-semibold text-[#111827]">
                      {row.category}
                    </td>
                    <td className="py-2 px-2 text-right num text-[#374151]">
                      {row.deliveredCount}
                    </td>
                    <td className="py-2 px-2 text-right num font-semibold text-[#111827]">
                      {formatTurnaroundDuration(row.avgHours)}
                    </td>
                    <td className="py-2 px-2 text-right num">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded-[4px] text-[11px] font-semibold ${
                          row.sameDayRatePct >= 70
                            ? "bg-[#ecfdf5] text-[#15803d] border border-[#bbf7d0]"
                            : row.sameDayRatePct >= 40
                            ? "bg-[#fffbeb] text-[#b45309] border border-[#fde68a]"
                            : "bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]"
                        }`}
                      >
                        {row.sameDayRatePct}%
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right num text-[#4b5563]">
                      {formatTurnaroundDuration(row.fastestHours)}
                    </td>
                    <td className="py-2 px-3 text-right num text-[#4b5563]">
                      {formatTurnaroundDuration(row.slowestHours)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Weekday Workshop Demand & Peak Revenue Analytics */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-xs font-bold text-[#111827]">
                বার-ভিত্তিক কাজের চাপ ও পিক-ডে বিশ্লেষণ (Weekday Demand & Peak Revenue)
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                শনি–শুক্র কোন বারে সবচেয়ে বেশি জব ও নগদ আয় হচ্ছে এবং ভারী IC কাজের জন্য ফাঁকা দিন কোনটি
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {weekdayReport.peakByIncome && (
              <span className="px-2 py-0.5 rounded-[4px] bg-[#ecfdf5] border border-[#bbf7d0] text-[#15803d] font-semibold">
                পিক-ডে (আয়): {weekdayReport.peakByIncome.shortBn}
              </span>
            )}
            {weekdayReport.peakByJobs && (
              <span className="px-2 py-0.5 rounded-[4px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] font-semibold">
                সর্বোচ্চ জব: {weekdayReport.peakByJobs.shortBn} ({weekdayReport.peakByJobs.jobCount}টি)
              </span>
            )}
            {weekdayReport.quietestDay && (
              <span className="px-2 py-0.5 rounded-[4px] bg-[#f3f4f6] border border-[#d1d5db] text-[#374151]">
                সবচেয়ে ফাঁকা: {weekdayReport.quietestDay.shortBn}
              </span>
            )}
          </div>
        </div>

        {weekdayReport.totalJobs === 0 && weekdayReport.totalIncome === 0 ? (
          <div className="px-4 py-6 text-center text-[12px] text-[#6b7280]">
            এই সময়কালে বার-ভিত্তিক বিশ্লেষণ দেখানোর মতো জব বা আয় নেই।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px] min-w-[640px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                  <th className="py-2 px-3">বার (Weekday)</th>
                  <th className="py-2 px-2 text-right">জব সংখ্যা</th>
                  <th className="py-2 px-2 text-right">গড় জব বিল</th>
                  <th className="py-2 px-2 text-right">নগদ আয়</th>
                  <th className="py-2 px-2 text-right">রিপেয়ার নিট লাভ</th>
                  <th className="py-2 px-3 w-44">আয়ের অনুপাত</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {weekdayReport.days.map((row) => {
                  const isPeak =
                    weekdayReport.peakByIncome?.dayIndex === row.dayIndex &&
                    row.cashIncome > 0;
                  const barW =
                    row.cashIncome > 0
                      ? Math.max(3, Math.round((row.cashIncome / maxWeekdayIncome) * 100))
                      : 0;
                  return (
                    <tr
                      key={row.dayIndex}
                      className={isPeak ? "bg-[#f0fdfa]" : "hover:bg-[#f9fafb]"}
                    >
                      <td className="py-2 px-3 font-semibold text-[#111827]">
                        {row.labelBn}
                        {isPeak && (
                          <span className="ml-1.5 inline-block rounded-[4px] border border-[#99f6e4] bg-white px-1.5 text-[10px] font-bold text-[#0f766e]">
                            Peak
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-right num text-[#374151]">
                        {row.jobCount}{" "}
                        <span className="text-[10px] text-[#6b7280]">
                          ({row.jobSharePct}%)
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right num text-[#4b5563]">
                        {row.jobCount > 0 ? formatBDT(row.avgJobValue) : "—"}
                      </td>
                      <td className="py-2 px-2 text-right num font-semibold text-[#15803d]">
                        {formatBDT(row.cashIncome)}
                      </td>
                      <td
                        className={`py-2 px-2 text-right num font-semibold ${
                          row.repairProfit >= 0 ? "text-[#0f766e]" : "text-[#b91c1c]"
                        }`}
                      >
                        {formatBDT(row.repairProfit)}
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 bg-[#f3f4f6] border border-[#e5e7eb] rounded-[2px] overflow-hidden">
                            <div
                              className={`h-full ${isPeak ? "bg-[#0f766e]" : "bg-[#15803d]"}`}
                              style={{ width: `${barW}%` }}
                            />
                          </div>
                          <span className="num text-[10px] text-[#4b5563] w-8 text-right">
                            {row.incomeSharePct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Operating Expense Breakdown, Break-Even Coverage & Top Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[#0f766e]" />
              ওভারহেড খরচ ও ব্রেক-ইভেন কভারেজ (Expense &amp; Break-Even)
            </h3>
            <span
              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-[4px] border num ${
                expenseReport.isBreakEvenReached
                  ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                  : "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
              }`}
            >
              {expenseReport.isBreakEvenReached
                ? `ব্রেক-ইভেন অর্জিত (${expenseReport.breakEvenCoveragePct}%)`
                : `ব্রেক-ইভেন ${expenseReport.breakEvenCoveragePct}%`}
            </span>
          </div>

          <div className="p-3 border-b border-[#e5e7eb] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs num">
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2">
              <div className="text-[10px] text-[#4b5563]">দোকান ওভারহেড</div>
              <div className="font-bold text-[#111827]">
                {formatBDT(expenseReport.operatingOverhead)}
              </div>
            </div>
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2">
              <div className="text-[10px] text-[#4b5563]">ব্রেক-ইভেন বাকি</div>
              <div
                className={`font-bold ${
                  expenseReport.remainingToBreakEven === 0
                    ? "text-[#15803d]"
                    : "text-[#b91c1c]"
                }`}
              >
                {expenseReport.remainingToBreakEven === 0
                  ? "পূর্ণ"
                  : formatBDT(expenseReport.remainingToBreakEven)}
              </div>
            </div>
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2">
              <div className="text-[10px] text-[#4b5563]">আরও প্রয়োজন জব</div>
              <div className="font-bold text-[#0f766e]">
                {expenseReport.estimatedJobsToBreakEven === null
                  ? "—"
                  : `${expenseReport.estimatedJobsToBreakEven}টি`}
              </div>
            </div>
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2">
              <div className="text-[10px] text-[#4b5563]">ব্যয় / আয় অনুপাত</div>
              <div
                className={`font-bold ${
                  expenseReport.expenseToIncomePct >= 80
                    ? "text-[#b91c1c]"
                    : "text-[#111827]"
                }`}
              >
                {expenseReport.expenseToIncomePct}%
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                  <th className="py-2 px-3">ব্যয়ের খাত</th>
                  <th className="py-2 px-2 text-right">এন্ট্রি</th>
                  <th className="py-2 px-2 text-right">মোট ব্যয়</th>
                  <th className="py-2 px-2 text-right">অংশ %</th>
                  {expenseReport.prevPeriod && (
                    <th className="py-2 px-3 text-right">গত মাস</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {expenseReport.categories.map((row) => (
                  <tr key={row.category} className="hover:bg-[#f9fafb]">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-[#111827]">
                        {row.label}
                      </div>
                      <div className="mt-1 h-1.5 w-full bg-[#e5e7eb] rounded-[2px] overflow-hidden">
                        <div
                          className="h-full bg-[#b91c1c]"
                          style={{
                            width: `${Math.max(row.sharePct > 0 ? 3 : 0, row.sharePct)}%`,
                          }}
                        />
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right num text-[#4b5563]">
                      {row.count}
                    </td>
                    <td className="py-2 px-2 text-right num font-semibold text-[#111827]">
                      {formatBDT(row.amount)}
                    </td>
                    <td className="py-2 px-2 text-right num text-[#4b5563]">
                      {row.sharePct}%
                    </td>
                    {expenseReport.prevPeriod && (
                      <td className="py-2 px-3 text-right num">
                        {row.deltaPct === null ? (
                          "—"
                        ) : (
                          <span
                            className={`text-[11px] font-semibold ${
                              row.deltaPct > 0
                                ? "text-[#b91c1c]"
                                : row.deltaPct < 0
                                ? "text-[#15803d]"
                                : "text-[#6b7280]"
                            }`}
                          >
                            {row.deltaPct > 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-[#b91c1c]" />
              শীর্ষ একক ব্যয় (Top Single Expenses)
            </h3>
            <span className="text-[11px] text-[#4b5563] num">
              মোট ব্যয়: {formatBDT(expenseReport.totalExpense)}
              {expenseReport.expenseChangePct !== null && (
                <span
                  className={`ml-1.5 font-semibold ${
                    expenseReport.expenseChangePct > 0
                      ? "text-[#b91c1c]"
                      : "text-[#15803d]"
                  }`}
                >
                  ({expenseReport.expenseChangePct > 0
                    ? `+${expenseReport.expenseChangePct}%`
                    : `${expenseReport.expenseChangePct}%`})
                </span>
              )}
            </span>
          </div>

          {expenseReport.topExpenses.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#6b7280]">
              এই সময়ে কোনো খরচের এন্ট্রি পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                    <th className="py-2 px-3">তারিখ</th>
                    <th className="py-2 px-2">খাত</th>
                    <th className="py-2 px-2">বিবরণ</th>
                    <th className="py-2 px-3 text-right">পরিমাণ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {expenseReport.topExpenses.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 num text-[#4b5563] whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span className="inline-block px-1.5 py-0.5 rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] text-[10px] font-semibold text-[#374151]">
                          {CATEGORY_SHORT_LABELS[tx.category]}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-[#111827] truncate max-w-[200px]">
                        {tx.description || "—"}
                      </td>
                      <td className="py-2 px-3 text-right num font-bold text-[#b91c1c] whitespace-nowrap">
                        {formatBDT(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Retail vs. B2B Channel Profitability & Mix Comparison */}
      <section
        id="channel-comparison-section"
        className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
      >
        <div className="px-3.5 py-2.5 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Store className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-xs font-bold text-[#111827]">
                রিটেইল বনাম B2B চ্যানেল বিশ্লেষণ (Retail vs. B2B Profitability)
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                সরাসরি গ্রাহক (Walk-in) ও পার্টনার দোকানদার (B2B) কাজের গড় লাভ, মার্জিন, আদায় হার ও ৬ মাসের ট্রেন্ড
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="num px-2 py-0.5 rounded-[4px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] font-semibold">
              B2B নিট লাভ শেয়ার: {channelReport.b2b.profitSharePct}%
            </span>
            {channelReport.higherProfitPerJobChannel &&
              channelReport.higherProfitPerJobChannel !== "TIE" && (
                <span className="px-2 py-0.5 rounded-[4px] bg-[#ecfdf5] border border-[#bbf7d0] text-[#15803d] font-semibold">
                  জবপ্রতি বেশি লাভ:{" "}
                  {channelReport.higherProfitPerJobChannel === "B2B"
                    ? "B2B পার্টনার"
                    : "রিটেইল"}
                </span>
              )}
          </div>
        </div>

        {channelReport.totalBillableJobs === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[#6b7280]">
            এই সময়কালে রিটেইল বনাম B2B চ্যানেল তুলনার মতো বিলযোগ্য জব পাওয়া যায়নি।
          </div>
        ) : (
          <div className="space-y-0">
            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#e5e7eb]">
              {/* Side-by-side Channel Metrics Table */}
              <div className="lg:col-span-7 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                      <th className="py-2 px-3">মেট্রিক</th>
                      <th className="py-2 px-3 text-right">রিটেইল (Walk-in)</th>
                      <th className="py-2 px-3 text-right">B2B পার্টনার</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb] num">
                    <tr className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-medium text-[#374151]">
                        বিলযোগ্য জব (রিটার্ন হার)
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#111827]">
                        {channelReport.retail.billableJobs}টি{" "}
                        <span className="text-[10px] font-normal text-[#6b7280]">
                          ({channelReport.retail.returnRatePct}% রিটার্ন)
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#111827]">
                        {channelReport.b2b.billableJobs}টি{" "}
                        <span className="text-[10px] font-normal text-[#6b7280]">
                          ({channelReport.b2b.returnRatePct}% রিটার্ন)
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-medium text-[#374151]">
                        মোট বিল ও শেয়ার
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#111827]">
                        {formatBDT(channelReport.retail.revenue)}{" "}
                        <span className="text-[10px] font-normal text-[#6b7280]">
                          ({channelReport.retail.revenueSharePct}%)
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#111827]">
                        {formatBDT(channelReport.b2b.revenue)}{" "}
                        <span className="text-[10px] font-normal text-[#6b7280]">
                          ({channelReport.b2b.revenueSharePct}%)
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-medium text-[#374151]">
                        নিট লাভ ও মার্জিন
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-[#0f766e]">
                        {formatBDT(channelReport.retail.netProfit)}{" "}
                        <span className="text-[10px] font-semibold text-[#4b5563]">
                          ({channelReport.retail.grossMarginPct}%)
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-[#0f766e]">
                        {formatBDT(channelReport.b2b.netProfit)}{" "}
                        <span className="text-[10px] font-semibold text-[#4b5563]">
                          ({channelReport.b2b.grossMarginPct}%)
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-medium text-[#374151]">
                        গড় বিল / জবপ্রতি নিট লাভ
                      </td>
                      <td className="py-2 px-3 text-right text-[#111827]">
                        {formatBDT(channelReport.retail.avgTicket)} /{" "}
                        <span className="font-bold text-[#15803d]">
                          {formatBDT(channelReport.retail.avgNetProfit)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right text-[#111827]">
                        {formatBDT(channelReport.b2b.avgTicket)} /{" "}
                        <span className="font-bold text-[#15803d]">
                          {formatBDT(channelReport.b2b.avgNetProfit)}
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-medium text-[#374151]">
                        আদায় হার ও বকেয়া
                      </td>
                      <td className="py-2 px-3 text-right">
                        <span className="font-semibold text-[#111827]">
                          {channelReport.retail.collectionRatePct}%
                        </span>{" "}
                        <span className="text-[10px] text-[#b91c1c]">
                          (বাকি {formatBDT(channelReport.retail.dueAmount)})
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <span className="font-semibold text-[#111827]">
                          {channelReport.b2b.collectionRatePct}%
                        </span>{" "}
                        <span className="text-[10px] text-[#b91c1c]">
                          (বাকি {formatBDT(channelReport.b2b.dueAmount)})
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-medium text-[#374151]">
                        ওয়ারেন্টি ক্লেইম
                      </td>
                      <td className="py-2 px-3 text-right text-[#374151]">
                        {channelReport.retail.warrantyClaims}টি
                      </td>
                      <td className="py-2 px-3 text-right text-[#374151]">
                        {channelReport.b2b.warrantyClaims}টি
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 6-Month Retail vs B2B Profit Mix */}
              <div className="lg:col-span-5 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#111827]">
                    মাসিক B2B বনাম রিটেইল নিট লাভ শেয়ার (সর্বশেষ ৬ মাস)
                  </span>
                </div>
                {channelReport.monthlyMix.length === 0 ? (
                  <div className="text-xs text-[#6b7280] py-4 text-center">
                    মাসিক ট্রেন্ড দেখানোর মতো ডেটা নেই।
                  </div>
                ) : (
                  <div className="space-y-2">
                    {channelReport.monthlyMix.map((row) => (
                      <div key={row.monthKey} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] num">
                          <span className="font-mono font-semibold text-[#374151]">
                            {row.monthKey}
                          </span>
                          <span className="text-[#4b5563]">
                            রিটেইল {formatBDT(row.retailProfit)} · B2B{" "}
                            <span className="font-bold text-[#0f766e]">
                              {formatBDT(row.b2bProfit)} ({row.b2bProfitSharePct}%)
                            </span>
                          </span>
                        </div>
                        <div className="h-2 w-full bg-[#e5e7eb] rounded-[3px] overflow-hidden flex">
                          <div
                            className="h-full bg-[#4b5563]"
                            style={{
                              width: `${Math.max(0, 100 - row.b2bProfitSharePct)}%`,
                            }}
                            title={`রিটেইল: ${100 - row.b2bProfitSharePct}%`}
                          />
                          <div
                            className="h-full bg-[#0f766e]"
                            style={{ width: `${row.b2bProfitSharePct}%` }}
                            title={`B2B: ${row.b2bProfitSharePct}%`}
                          />
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center gap-3 pt-1 text-[10px] text-[#4b5563]">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2 rounded-[2px] bg-[#4b5563] inline-block" />
                        রিটেইল
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2 rounded-[2px] bg-[#0f766e] inline-block" />
                        B2B পার্টনার
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Strategic Channel Insight Bar */}
            <div className="px-3.5 py-2 border-t border-[#99f6e4] bg-[#f0fdfa] text-[11px] font-medium text-[#0f766e]">
              {channelReport.insightBn}
            </div>
          </div>
        )}
      </section>

      <MonthlyCalendarPanel
        jobs={jobs}
        transactions={transactions}
        selectedPeriod={selectedPeriod}
      />

      <MoMComparisonPanel
        jobs={jobs}
        transactions={transactions}
        inventoryParts={inventoryParts}
        availableMonths={availableMonths}
        selectedPeriod={selectedPeriod}
      />

      <QualityAuditPanel jobs={jobs} period={selectedPeriod} />

      <MarginTiersPanel />

      <CustomerRetentionPanel />

      <CashbookStatementModal
        open={statementOpen}
        onClose={() => setStatementOpen(false)}
      />
    </div>
  );
}

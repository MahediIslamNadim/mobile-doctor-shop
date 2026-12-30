"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  BD_WEEKDAY_HEADERS,
  buildMonthlyCalendarCsv,
  CalendarDaySummary,
  computeMonthlyCalendarReport,
  shiftMonthKey,
} from "@/lib/monthlyCalendar";
import {
  CATEGORY_SHORT_LABELS,
  CashTransaction,
  RepairJob,
} from "@/lib/types";
import type { AnalyticsPeriodFilter } from "@/lib/analytics";

interface MonthlyCalendarPanelProps {
  jobs: RepairJob[];
  transactions: CashTransaction[];
  selectedPeriod: AnalyticsPeriodFilter;
}

export function MonthlyCalendarPanel({
  jobs,
  transactions,
  selectedPeriod,
}: MonthlyCalendarPanelProps) {
  const currentMonthKey = todayDateKey().slice(0, 7);
  const [monthKey, setMonthKey] = useState<string>(
    selectedPeriod !== "ALL" && /^\d{4}-\d{2}$/.test(selectedPeriod)
      ? selectedPeriod
      : currentMonthKey
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  useEffect(() => {
    if (selectedPeriod !== "ALL" && /^\d{4}-\d{2}$/.test(selectedPeriod)) {
      setMonthKey(selectedPeriod);
      setSelectedDateKey(null);
    }
  }, [selectedPeriod]);

  const report = useMemo(
    () => computeMonthlyCalendarReport(jobs, transactions, monthKey),
    [jobs, transactions, monthKey]
  );

  const maxAbsNet = useMemo(() => {
    let maxVal = 1;
    for (const d of report.days) {
      const abs = Math.abs(d.netCash);
      if (abs > maxVal) maxVal = abs;
    }
    return maxVal;
  }, [report.days]);

  const selectedDay: CalendarDaySummary | null = useMemo(() => {
    if (selectedDateKey) {
      const found = report.days.find((d) => d.dateKey === selectedDateKey);
      if (found) return found;
    }
    const today = todayDateKey();
    const todayBucket = report.days.find((d) => d.dateKey === today);
    if (todayBucket && todayBucket.hasActivity) return todayBucket;
    return report.bestDay || report.days[0] || null;
  }, [report.days, report.bestDay, selectedDateKey]);

  const handleExportCsv = () => {
    const csv = buildMonthlyCalendarCsv(report);
    const filename = `mobile-doctor-daily-calendar-${report.monthKey}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
  };

  const getCellBg = (day: CalendarDaySummary, isSelected: boolean): string => {
    if (isSelected) return "bg-[#f0fdfa] border-[#0f766e]";
    if (!day.hasActivity) return "bg-[#f9fafb] border-[#e5e7eb]";
    if (day.netCash > 0) {
      const ratio = day.netCash / maxAbsNet;
      if (ratio >= 0.65) return "bg-[#dcfce7] border-[#86efac]";
      return "bg-[#f0fdf4] border-[#bbf7d0]";
    }
    if (day.netCash < 0) {
      return "bg-[#fef2f2] border-[#fecaca]";
    }
    return "bg-white border-[#d1d5db]";
  };

  const leadingBlanks = Array.from({ length: report.leadingEmptyCells });

  return (
    <section
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
      aria-label="মাসিক দৈনিক ক্যাশফ্লো ক্যালেন্ডার"
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-[#0f766e]" />
          <div>
            <h3 className="text-xs font-bold text-[#111827]">
              মাসিক দৈনিক আয়-ব্যয় ক্যালেন্ডার (Daily Cashflow Calendar — {report.monthKey})
            </h3>
            <p className="text-[11px] text-[#4b5563]">
              শনি–শুক্র প্রতিদিনের নিট ক্যাশ ও রিপেয়ার ভলিউম দেখুন; যেকোনো তারিখে ক্লিক করে ওই দিনের বিস্তারিত লেনদেন দেখুন
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setMonthKey((prev) => shiftMonthKey(prev, -1));
              setSelectedDateKey(null);
            }}
            className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] cursor-pointer"
            title="আগের মাস"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono font-bold text-[#111827] px-2 num">
            {report.monthKey}
          </span>
          <button
            type="button"
            onClick={() => {
              setMonthKey((prev) => shiftMonthKey(prev, 1));
              setSelectedDateKey(null);
            }}
            className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] cursor-pointer"
            title="পরের মাস"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {monthKey !== currentMonthKey && (
            <button
              type="button"
              onClick={() => {
                setMonthKey(currentMonthKey);
                setSelectedDateKey(null);
              }}
              className="ledger-btn-secondary py-1 px-2 text-[11px]"
            >
              এই মাস
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="ledger-btn-secondary py-1 px-2 text-[11px]"
            id="export-monthly-calendar-csv-btn"
          >
            <Download className="w-3 h-3" />
            CSV
          </button>
        </div>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#d1d5db] text-xs num">
        <div className="p-3 border-b lg:border-b-0 border-r border-[#e5e7eb]">
          <div className="text-[11px] text-[#4b5563]">সক্রিয় কাজের দিন</div>
          <div className="text-base font-bold text-[#111827] mt-0.5">
            {report.activeDaysCount} / {report.daysInMonth} দিন
          </div>
          <div className="text-[10px] text-[#4b5563]">
            নতুন জব: {report.totalJobsCreated} · ডেলিভার্ড: {report.totalJobsDelivered}
          </div>
        </div>
        <div className="p-3 border-b lg:border-b-0 lg:border-r border-[#e5e7eb]">
          <div className="text-[11px] text-[#4b5563]">মাসিক নিট ক্যাশ</div>
          <div
            className={`text-base font-bold mt-0.5 ${
              report.netCash >= 0 ? "text-[#15803d]" : "text-[#b91c1c]"
            }`}
          >
            {formatBDT(report.netCash)}
          </div>
          <div className="text-[10px] text-[#4b5563]">
            আয় {formatBDT(report.totalIncome)} · ব্যয় {formatBDT(report.totalExpense)}
          </div>
        </div>
        <div className="p-3 border-r border-[#e5e7eb]">
          <div className="text-[11px] text-[#4b5563]">দৈনিক গড় নিট ক্যাশ</div>
          <div className="text-base font-bold text-[#0f766e] mt-0.5">
            {formatBDT(report.avgDailyNetCash)}
          </div>
          <div className="text-[10px] text-[#4b5563]">
            রিপেয়ার নিট লাভ: {formatBDT(report.totalRepairProfit)}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">মাসের সেরা দিন</div>
          <div className="text-base font-bold text-[#15803d] mt-0.5">
            {report.bestDay ? formatBDT(report.bestDay.netCash) : "—"}
          </div>
          <div className="text-[10px] text-[#4b5563]">
            {report.bestDay
              ? `${report.bestDay.dateKey} (${report.bestDay.jobsDeliveredCount} ডেলিভার্ড)`
              : "কোনো রেকর্ড নেই"}
          </div>
        </div>
      </div>

      {/* Sat-Fri Calendar Grid */}
      <div className="p-3 overflow-x-auto ledger-scroll">
        <div className="min-w-[620px]">
          <div className="grid grid-cols-7 gap-1.5 mb-1.5">
            {BD_WEEKDAY_HEADERS.map((label, idx) => (
              <div
                key={label}
                className={`text-center text-[11px] font-bold py-1 rounded-[3px] border border-[#e5e7eb] ${
                  idx === 6
                    ? "bg-[#fffbeb] text-[#b45309]"
                    : "bg-[#f9fafb] text-[#374151]"
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {leadingBlanks.map((_, idx) => (
              <div
                key={`blank-${idx}`}
                className="min-h-[68px] rounded-[4px] border border-dashed border-[#e5e7eb] bg-[#f9fafb]/50"
              />
            ))}

            {report.days.map((day) => {
              const isSelected = selectedDay?.dateKey === day.dateKey;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(day.dateKey)}
                  className={`min-h-[68px] p-1.5 rounded-[4px] border text-left flex flex-col justify-between transition-colors cursor-pointer ${getCellBg(
                    day,
                    isSelected
                  )}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[11px] font-bold num ${
                        isSelected ? "text-[#0f766e]" : "text-[#111827]"
                      }`}
                    >
                      {day.dayOfMonth}
                    </span>
                    {(day.jobsCreatedCount > 0 || day.jobsDeliveredCount > 0) && (
                      <span className="text-[9px] font-semibold px-1 rounded-[3px] bg-white border border-[#d1d5db] text-[#374151] num">
                        {day.jobsCreatedCount}/{day.jobsDeliveredCount} জব
                      </span>
                    )}
                  </div>

                  {day.hasActivity ? (
                    <div className="num">
                      <div
                        className={`text-[11px] font-bold leading-tight ${
                          day.netCash > 0
                            ? "text-[#15803d]"
                            : day.netCash < 0
                            ? "text-[#b91c1c]"
                            : "text-[#4b5563]"
                        }`}
                      >
                        {day.netCash > 0 ? "+" : ""}
                        {formatBDT(day.netCash)}
                      </div>
                      <div className="text-[9px] text-[#4b5563] truncate">
                        আয় {day.cashIncome.toLocaleString("en-US")} · ব্যয়{" "}
                        {day.cashExpense.toLocaleString("en-US")}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[10px] text-[#9ca3af]">—</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Day Drilldown Strip */}
      {selectedDay && (
        <div className="border-t border-[#d1d5db] bg-[#f9fafb] p-3.5 text-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[#111827] num">
              নির্বাচিত তারিখ: {selectedDay.dateKey} (
              {BD_WEEKDAY_HEADERS[selectedDay.bdWeekdayIndex]}বার)
            </div>
            <div className="flex flex-wrap items-center gap-3 num text-[11px]">
              <span className="text-[#15803d] font-semibold">
                আয়: {formatBDT(selectedDay.cashIncome)}
              </span>
              <span className="text-[#b91c1c] font-semibold">
                ব্যয়: {formatBDT(selectedDay.cashExpense)}
              </span>
              <span className="font-bold text-[#111827]">
                নিট: {formatBDT(selectedDay.netCash)}
              </span>
              <span className="text-[#0f766e] font-semibold">
                রিপেয়ার লাভ: {formatBDT(selectedDay.repairNetProfit)}
              </span>
            </div>
          </div>

          {!selectedDay.hasActivity ? (
            <div className="text-[11px] text-[#6b7280]">
              এই তারিখে কোনো লেনদেন বা জব রেকর্ড নেই।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Day's Transactions */}
              <div className="bg-white border border-[#d1d5db] rounded-[4px] overflow-hidden">
                <div className="px-2.5 py-1.5 bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-bold text-[#374151] num">
                  ক্যাশবুক লেনদেন ({selectedDay.transactions.length}টি)
                </div>
                {selectedDay.transactions.length === 0 ? (
                  <div className="p-2.5 text-[11px] text-[#6b7280]">
                    কোনো লেনদেন নেই।
                  </div>
                ) : (
                  <div className="divide-y divide-[#f3f4f6] max-h-40 overflow-y-auto ledger-scroll">
                    {selectedDay.transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#111827]">
                            {CATEGORY_SHORT_LABELS[tx.category]}
                          </span>
                          <span className="text-[#4b5563] ml-1.5 truncate">
                            {tx.description}
                          </span>
                        </div>
                        <span
                          className={`num font-bold whitespace-nowrap ${
                            tx.type === "income"
                              ? "text-[#15803d]"
                              : "text-[#b91c1c]"
                          }`}
                        >
                          {tx.type === "income" ? "+" : "-"}
                          {formatBDT(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Day's Delivered Jobs */}
              <div className="bg-white border border-[#d1d5db] rounded-[4px] overflow-hidden">
                <div className="px-2.5 py-1.5 bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-bold text-[#374151] num">
                  ডেলিভার্ড জব ({selectedDay.deliveredJobs.length}টি)
                </div>
                {selectedDay.deliveredJobs.length === 0 ? (
                  <div className="p-2.5 text-[11px] text-[#6b7280]">
                    এই তারিখে কোনো ডেলিভার্ড জব নেই।
                  </div>
                ) : (
                  <div className="divide-y divide-[#f3f4f6] max-h-40 overflow-y-auto ledger-scroll">
                    {selectedDay.deliveredJobs.map((job) => (
                      <div
                        key={job.id}
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-semibold text-[#0f766e]">
                            {job.id}
                          </span>{" "}
                          <span className="font-semibold text-[#111827]">
                            {job.device_model}
                          </span>{" "}
                          <span className="text-[#4b5563]">
                            ({job.problem})
                          </span>
                        </div>
                        <span className="num font-bold text-[#15803d] whitespace-nowrap">
                          লাভ {formatBDT(job.net_profit)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  GitCompareArrows,
  Minus,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { AnalyticsPeriodFilter } from "@/lib/analytics";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT } from "@/lib/format";
import {
  buildMomComparisonCsv,
  computeMomComparison,
  getPreviousMonthKey,
  resolveDefaultComparisonMonths,
} from "@/lib/momAnalytics";
import { CashTransaction, InventoryPart, RepairJob } from "@/lib/types";

interface MoMComparisonPanelProps {
  jobs: RepairJob[];
  transactions: CashTransaction[];
  inventoryParts: InventoryPart[];
  availableMonths: string[];
  selectedPeriod: AnalyticsPeriodFilter;
}

export function MoMComparisonPanel({
  jobs,
  transactions,
  inventoryParts,
  availableMonths,
  selectedPeriod,
}: MoMComparisonPanelProps) {
  const { showToast } = useLedger();

  const defaults = useMemo(
    () => resolveDefaultComparisonMonths(availableMonths, selectedPeriod),
    [availableMonths, selectedPeriod]
  );

  const [currentMonth, setCurrentMonth] = useState<string>(defaults.currentMonth);
  const [previousMonth, setPreviousMonth] = useState<string>(defaults.previousMonth);

  useEffect(() => {
    setCurrentMonth(defaults.currentMonth);
    setPreviousMonth(defaults.previousMonth);
  }, [defaults.currentMonth, defaults.previousMonth]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>(availableMonths);
    if (currentMonth) set.add(currentMonth);
    if (previousMonth) set.add(previousMonth);
    if (currentMonth) {
      const prevCal = getPreviousMonthKey(currentMonth);
      if (prevCal) set.add(prevCal);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, currentMonth, previousMonth]);

  const report = useMemo(() => {
    if (!currentMonth || !previousMonth) return null;
    return computeMomComparison(
      jobs,
      transactions,
      inventoryParts,
      currentMonth,
      previousMonth
    );
  }, [jobs, transactions, inventoryParts, currentMonth, previousMonth]);

  if (!report || monthOptions.length === 0) {
    return null;
  }

  const handleExportCsv = () => {
    const csv = buildMomComparisonCsv(report);
    const filename = `mobile-doctor-mom-${report.previousMonth}-vs-${report.currentMonth}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`মাসিক তুলনা CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <section
      aria-label="মাস-টু-মাস প্রবৃদ্ধি ও তুলনা"
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
    >
      {/* Header */}
      <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitCompareArrows className="w-4 h-4 text-[#0f766e]" />
          <div>
            <h3 className="text-xs font-bold text-[#111827]">
              মাস-টু-মাস প্রবৃদ্ধি ও তুলনা (Month-over-Month Comparison)
            </h3>
            <p className="text-[11px] text-[#4b5563]">
              দুটি মাসের আয়, খরচ, নিট লাভ, জব সংখ্যা ও খাতভিত্তিক পরিবর্তনের সরাসরি তুলনা
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#4b5563]">তুলনা:</span>
            <select
              aria-label="বর্তমান মাস"
              value={currentMonth}
              onChange={(e) => {
                const next = e.target.value;
                setCurrentMonth(next);
                if (next === previousMonth) {
                  setPreviousMonth(getPreviousMonthKey(next));
                }
              }}
              className="ledger-select py-1 text-xs font-mono"
              id="mom-current-month-select"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-[#6b7280] font-semibold">বনাম</span>
            <select
              aria-label="পূর্ববর্তী মাস"
              value={previousMonth}
              onChange={(e) => setPreviousMonth(e.target.value)}
              className="ledger-select py-1 text-xs font-mono"
              id="mom-previous-month-select"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="ledger-btn-secondary py-1 px-2.5 text-xs"
            id="mom-export-csv-btn"
          >
            <Download className="w-3.5 h-3.5 text-[#0f766e]" />
            CSV
          </button>
        </div>
      </div>

      {/* 6-KPI Comparison Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border-b border-[#e5e7eb]">
        {report.metrics.map((m, idx) => {
          const isPositive = m.trend === "positive";
          const isNegative = m.trend === "negative";
          const badgeClass = isPositive
            ? "bg-[#f0fdf4] text-[#15803d] border-[#bbf7d0]"
            : isNegative
            ? "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
            : "bg-[#f3f4f6] text-[#4b5563] border-[#d1d5db]";
          const formatVal = (v: number) =>
            m.unit === "bdt" ? formatBDT(v) : `${v}টি`;
          const deltaPrefix = m.delta > 0 ? "+" : "";

          return (
            <div
              key={m.key}
              className={`p-3 border-b lg:border-b-0 ${
                idx < report.metrics.length - 1 ? "border-r" : ""
              } border-[#e5e7eb]`}
            >
              <div className="text-[11px] font-medium text-[#4b5563] truncate">
                {m.labelBn}
              </div>
              <div className="num text-base font-bold text-[#111827] mt-1">
                {formatVal(m.currentValue)}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <span
                  className={`num inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-[3px] border text-[10px] font-bold ${badgeClass}`}
                >
                  {m.delta > 0 ? (
                    <ArrowUpRight className="w-3 h-3" />
                  ) : m.delta < 0 ? (
                    <ArrowDownRight className="w-3 h-3" />
                  ) : (
                    <Minus className="w-2.5 h-2.5" />
                  )}
                  {m.deltaPct === null
                    ? m.currentValue > 0
                      ? "নতুন"
                      : "০%"
                    : `${deltaPrefix}${m.deltaPct}%`}
                </span>
                <span className="num text-[10px] text-[#6b7280]">
                  আগে: {formatVal(m.previousValue)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Service Category Profit Shift Table */}
      {report.serviceShifts.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                <th className="py-2 px-3">কাজের খাত (Service Shift)</th>
                <th className="py-2 px-2 text-right font-mono">
                  {report.previousMonth} (জব / লাভ)
                </th>
                <th className="py-2 px-2 text-right font-mono">
                  {report.currentMonth} (জব / লাভ)
                </th>
                <th className="py-2 px-3 text-right">লাভের পরিবর্তন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {report.serviceShifts.map((row) => (
                <tr key={row.category} className="hover:bg-[#f9fafb]">
                  <td className="py-2 px-3 font-semibold text-[#111827]">
                    {row.label}
                  </td>
                  <td className="py-2 px-2 text-right num text-[#4b5563] whitespace-nowrap">
                    {row.previousCount}টি · {formatBDT(row.previousProfit)}
                  </td>
                  <td className="py-2 px-2 text-right num font-semibold text-[#111827] whitespace-nowrap">
                    {row.currentCount}টি · {formatBDT(row.currentProfit)}
                  </td>
                  <td className="py-2 px-3 text-right num font-bold whitespace-nowrap">
                    <span
                      className={
                        row.profitDelta > 0
                          ? "text-[#15803d]"
                          : row.profitDelta < 0
                          ? "text-[#b91c1c]"
                          : "text-[#6b7280]"
                      }
                    >
                      {row.profitDelta > 0 ? "+" : ""}
                      {formatBDT(row.profitDelta)}
                      {row.profitDeltaPct !== null
                        ? ` (${row.profitDeltaPct > 0 ? "+" : ""}${row.profitDeltaPct}%)`
                        : ""}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Insight Bar */}
      <div className="px-3.5 py-2 border-t border-[#99f6e4] bg-[#f0fdfa] text-[11px] font-medium text-[#0f766e]">
        {report.insightBn}
      </div>
    </section>
  );
}

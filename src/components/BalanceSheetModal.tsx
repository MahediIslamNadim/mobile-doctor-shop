"use client";

import React from "react";
import { Printer, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { AnalyticsPeriodFilter, computeBalanceSheet } from "@/lib/analytics";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from "@/lib/types";

interface BalanceSheetModalProps {
  period: AnalyticsPeriodFilter | null;
  onClose: () => void;
}

export function BalanceSheetModal({ period, onClose }: BalanceSheetModalProps) {
  const { jobs, transactions, inventoryParts, settings } = useLedger();

  if (!period) return null;

  const report = computeBalanceSheet(
    jobs,
    transactions,
    inventoryParts,
    period
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-6 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="balance-sheet-title"
    >
      <div className="w-full max-w-4xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden print:border-0 print:rounded-none print:max-w-none print:w-full">
        {/* Toolbar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 no-print">
          <div>
            <h2
              id="balance-sheet-title"
              className="text-sm font-bold text-[#111827]"
            >
              প্রিন্টেবল ব্যালেন্স শিট ও লাভ-ক্ষতি বিবরণী
            </h2>
            <p className="text-[11px] text-[#4b5563]">
              {report.periodLabel} · প্রিন্ট তারিখ: {todayDateKey()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="ledger-btn-primary text-xs py-1.5"
              id="balance-sheet-print-btn"
            >
              <Printer className="w-3.5 h-3.5" />
              ব্যালেন্স শিট প্রিন্ট
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#4b5563] hover:text-[#111827] rounded-[4px] cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Body */}
        <div className="p-5 sm:p-6 space-y-4 text-xs text-[#111827] print:p-2">
          {/* Shop Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#d1d5db] pb-3">
            <div>
              <div className="text-base font-bold text-[#111827]">
                {settings.shop_name}
              </div>
              <div className="text-[11px] text-[#4b5563]">
                {settings.shop_location}
              </div>
              {settings.shop_phone && (
                <div className="text-[11px] text-[#4b5563] num">
                  ফোন: {settings.shop_phone}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-xs font-bold uppercase tracking-wide text-[#0f766e]">
                লাভ-ক্ষতি ও মাসিক ব্যালেন্স শিট (P&amp;L Statement)
              </div>
              <div className="text-[11px] text-[#4b5563] num mt-0.5">
                {report.periodLabel}
              </div>
              <div className="text-[11px] text-[#4b5563] num">
                প্রিন্ট তারিখ: {todayDateKey()}
              </div>
            </div>
          </div>

          {/* 4-Card Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 num">
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2.5">
              <div className="text-[10px] text-[#4b5563]">মোট নগদ আয়</div>
              <div className="text-sm font-bold text-[#15803d] mt-0.5">
                {formatBDT(report.totalIncome)}
              </div>
            </div>
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2.5">
              <div className="text-[10px] text-[#4b5563]">মোট নগদ খরচ</div>
              <div className="text-sm font-bold text-[#b91c1c] mt-0.5">
                {formatBDT(report.totalExpense)}
              </div>
            </div>
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2.5">
              <div className="text-[10px] text-[#4b5563]">নিট ক্যাশ উদ্বৃত্ত</div>
              <div
                className={`text-sm font-bold mt-0.5 ${
                  report.netCashflow >= 0 ? "text-[#0f766e]" : "text-[#b91c1c]"
                }`}
              >
                {formatBDT(report.netCashflow)}
              </div>
            </div>
            <div className="border border-[#99f6e4] bg-[#f0fdfa] rounded-[4px] p-2.5">
              <div className="text-[10px] text-[#0f766e]">
                রিপেয়ার নিট লাভ ({report.avgRepairMarginPct.toFixed(1)}%)
              </div>
              <div className="text-sm font-bold text-[#0f766e] mt-0.5">
                {formatBDT(report.grossRepairProfit)}
              </div>
            </div>
          </div>

          {/* Side-by-Side Income & Expense Tables */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Income Table */}
            <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
              <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 font-bold text-[#111827]">
                আয়ের বিবরণী (Income)
              </div>
              <table className="w-full text-xs border-collapse">
                <tbody className="divide-y divide-[#e5e7eb]">
                  {INCOME_CATEGORIES.map((cat) => (
                    <tr key={cat}>
                      <td className="px-3 py-1.5 text-[#111827]">
                        {CATEGORY_LABELS[cat]}
                      </td>
                      <td className="px-3 py-1.5 text-right num font-semibold text-[#15803d]">
                        {formatBDT(report.incomeByCategory[cat])}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#f9fafb] border-t border-[#d1d5db] font-bold">
                    <td className="px-3 py-2">মোট আয়</td>
                    <td className="px-3 py-2 text-right num text-[#15803d]">
                      {formatBDT(report.totalIncome)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Expense Table */}
            <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
              <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 font-bold text-[#111827]">
                ব্যয়ের বিবরণী (Expenses)
              </div>
              <table className="w-full text-xs border-collapse">
                <tbody className="divide-y divide-[#e5e7eb]">
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <tr key={cat}>
                      <td className="px-3 py-1.5 text-[#111827]">
                        {CATEGORY_LABELS[cat]}
                      </td>
                      <td className="px-3 py-1.5 text-right num font-semibold text-[#b91c1c]">
                        {formatBDT(report.expenseByCategory[cat])}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#f9fafb] border-t border-[#d1d5db] font-bold">
                    <td className="px-3 py-2">মোট ব্যয়</td>
                    <td className="px-3 py-2 text-right num text-[#b91c1c]">
                      {formatBDT(report.totalExpense)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Service-Type Net Profit Breakdown */}
          <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
            <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 font-bold text-[#111827]">
              কাজের ধরন অনুযায়ী নিট লাভ (Service-Type Profitability)
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[11px] text-[#4b5563]">
                  <th className="px-3 py-1.5 font-semibold">কাজের ধরন</th>
                  <th className="px-3 py-1.5 font-semibold text-right">সংখ্যা</th>
                  <th className="px-3 py-1.5 font-semibold text-right">মোট বিল</th>
                  <th className="px-3 py-1.5 font-semibold text-right">পার্টস খরচ</th>
                  <th className="px-3 py-1.5 font-semibold text-right">নিট লাভ</th>
                  <th className="px-3 py-1.5 font-semibold text-right">মার্জিন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {report.serviceBreakdown.map((row) => (
                  <tr key={row.category}>
                    <td className="px-3 py-1.5 font-medium text-[#111827]">
                      {row.label}
                    </td>
                    <td className="px-3 py-1.5 text-right num text-[#4b5563]">
                      {row.count}
                    </td>
                    <td className="px-3 py-1.5 text-right num">
                      {formatBDT(row.revenue)}
                    </td>
                    <td className="px-3 py-1.5 text-right num text-[#b91c1c]">
                      {formatBDT(row.partsCost)}
                    </td>
                    <td className="px-3 py-1.5 text-right num font-bold text-[#15803d]">
                      {formatBDT(row.netProfit)}
                    </td>
                    <td className="px-3 py-1.5 text-right num text-[#4b5563]">
                      {row.marginPct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Assets & Receivables Balance Snapshot */}
          <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
            <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 font-bold text-[#111827]">
              দোকানের সম্পদ ও পাওনা স্ন্যাপশট (Balance Snapshot — সর্বমোট)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#e5e7eb] num">
              <div className="p-2.5">
                <div className="text-[10px] text-[#4b5563]">হাতে নগদ (Cash)</div>
                <div className="text-sm font-bold text-[#111827] mt-0.5">
                  {formatBDT(report.allTimeCashInHand)}
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] text-[#4b5563]">রিটেইল বাকি</div>
                <div className="text-sm font-bold text-[#b45309] mt-0.5">
                  {formatBDT(report.retailReceivables)}
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] text-[#4b5563]">B2B পার্টনার বাকি</div>
                <div className="text-sm font-bold text-[#b45309] mt-0.5">
                  {formatBDT(report.b2bReceivables)}
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] text-[#4b5563]">পার্টস স্টক মূল্য</div>
                <div className="text-sm font-bold text-[#111827] mt-0.5">
                  {formatBDT(report.inventoryStockValue)}
                </div>
              </div>
              <div className="p-2.5 bg-[#f0fdfa] col-span-2 sm:col-span-1">
                <div className="text-[10px] font-semibold text-[#0f766e]">
                  মোট দোকান সম্পদ
                </div>
                <div className="text-sm font-bold text-[#0f766e] mt-0.5">
                  {formatBDT(report.totalEstimatedEquity)}
                </div>
              </div>
            </div>
          </div>

          {/* Signature Footer */}
          <div className="pt-6 flex items-end justify-between text-[11px] text-[#4b5563]">
            <div>
              <div className="border-t border-[#9ca3af] w-36 pt-1">
                হিসাব প্রস্তুতকারী
              </div>
            </div>
            <div className="text-right">
              <div className="border-t border-[#9ca3af] w-40 pt-1 ml-auto">
                {settings.shop_name} (স্বত্বাধিকারী)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

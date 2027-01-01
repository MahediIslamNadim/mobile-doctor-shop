"use client";

import { PrintPortal } from "./PrintPortal";
import React, { useMemo, useState } from "react";
import {
  Calendar,
  Download,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  buildCashbookStatement,
  exportCashbookStatementCsv,
} from "@/lib/cashbookStatement";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  CATEGORY_SHORT_LABELS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TransactionCategory,
  TransactionType,
} from "@/lib/types";

interface CashbookStatementModalProps {
  open: boolean;
  onClose: () => void;
}

function shiftDateKey(baseDateKey: string, deltaDays: number): string {
  const ms = Date.parse(`${baseDateKey}T00:00:00Z`);
  if (Number.isNaN(ms)) return baseDateKey;
  return new Date(ms + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

export function CashbookStatementModal({
  open,
  onClose,
}: CashbookStatementModalProps) {
  const { transactions, settings } = useLedger();
  const today = todayDateKey();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [fromDate, setFromDate] = useState<string>(monthStart);
  const [toDate, setToDate] = useState<string>(today);
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | TransactionCategory
  >("all");
  const [query, setQuery] = useState<string>("");

  const filter = useMemo(
    () => ({
      fromDate,
      toDate,
      type: typeFilter,
      category: categoryFilter,
      query,
    }),
    [fromDate, toDate, typeFilter, categoryFilter, query]
  );

  const report = useMemo(
    () => buildCashbookStatement(transactions, filter),
    [transactions, filter]
  );

  if (!open) return null;

  const handleDownloadCsv = () => {
    const csv = exportCashbookStatementCsv(report, filter);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const suffix =
      fromDate || toDate ? `${fromDate || "start"}_to_${toDate || "now"}` : "all";
    a.href = url;
    a.download = `mobile-doctor-cashbook-${suffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    setFromDate(monthStart);
    setToDate(today);
    setTypeFilter("all");
    setCategoryFilter("all");
    setQuery("");
  };

  const allCategories: TransactionCategory[] = [
    ...INCOME_CATEGORIES,
    ...EXPENSE_CATEGORIES,
  ];

  return (
    <PrintPortal>
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="ক্যাশবুক স্টেটমেন্ট ও অডিট এক্সপোর্ট"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden print:max-h-none print:max-w-none print:border-0 print:rounded-none print:overflow-visible"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#f9fafb] border-b border-[#d1d5db] flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-[#0f766e] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-[#111827] truncate">
                তারিখ-ভিত্তিক ক্যাশবুক স্টেটমেন্ট ও এক্সপোর্ট (Cashbook Ledger)
              </h2>
              <p className="text-[11px] text-[#4b5563] truncate">
                ওপেনিং ব্যালেন্স, রানিং ব্যালেন্স ও Excel-ready CSV/প্রিন্ট রিপোর্ট
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="ledger-btn-secondary py-1.5 px-2.5 text-[11px]"
              id="cashbook-export-csv-btn"
            >
              <Download className="w-3.5 h-3.5" />
              CSV এক্সপোর্ট
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="ledger-btn-primary py-1.5 px-2.5 text-[11px]"
              id="cashbook-print-btn"
            >
              <Printer className="w-3.5 h-3.5" />
              প্রিন্ট
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-secondary p-1.5"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4 text-[#4b5563]" />
            </button>
          </div>
        </div>

        {/* Printable Title Banner (visible in print) */}
        <div className="hidden print:block px-4 py-3 border-b border-[#d1d5db]">
          <div className="text-base font-bold text-[#111827]">
            {settings.shop_name} — ক্যাশবুক স্টেটমেন্ট
          </div>
          <div className="text-xs text-[#4b5563]">
            সময়কাল: {fromDate || "শুরু"} থেকে {toDate || "বর্তমান"} · প্রিন্ট:{" "}
            {today}
          </div>
        </div>

        {/* Filter Controls */}
        <div className="px-4 py-2.5 bg-white border-b border-[#d1d5db] space-y-2 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#4b5563] mr-1 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              দ্রুত সময়কাল:
            </span>
            <button
              type="button"
              onClick={() => {
                setFromDate(today);
                setToDate(today);
              }}
              className="px-2 py-0.5 text-[11px] rounded-[3px] border border-[#d1d5db] bg-[#f9fafb] hover:bg-[#f3f4f6] text-[#111827] cursor-pointer"
            >
              আজ
            </button>
            <button
              type="button"
              onClick={() => {
                setFromDate(shiftDateKey(today, -6));
                setToDate(today);
              }}
              className="px-2 py-0.5 text-[11px] rounded-[3px] border border-[#d1d5db] bg-[#f9fafb] hover:bg-[#f3f4f6] text-[#111827] cursor-pointer"
            >
              গত ৭ দিন
            </button>
            <button
              type="button"
              onClick={() => {
                setFromDate(monthStart);
                setToDate(today);
              }}
              className="px-2 py-0.5 text-[11px] rounded-[3px] border border-[#d1d5db] bg-[#f9fafb] hover:bg-[#f3f4f6] text-[#111827] cursor-pointer"
            >
              চলতি মাস
            </button>
            <button
              type="button"
              onClick={() => {
                setFromDate("");
                setToDate("");
              }}
              className="px-2 py-0.5 text-[11px] rounded-[3px] border border-[#d1d5db] bg-[#f9fafb] hover:bg-[#f3f4f6] text-[#111827] cursor-pointer"
            >
              সর্বমোট
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="ml-auto inline-flex items-center gap-1 text-[11px] text-[#4b5563] hover:text-[#111827] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              রিসেট
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input
              type="date"
              aria-label="শুরুর তারিখ"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="ledger-input py-1 px-2 text-xs num"
            />
            <input
              type="date"
              aria-label="শেষ তারিখ"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="ledger-input py-1 px-2 text-xs num"
            />
            <select
              aria-label="লেনদেনের ধরন"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "all" | TransactionType)
              }
              className="ledger-input py-1 px-2 text-xs"
            >
              <option value="all">সব ধরন (আয় + ব্যয়)</option>
              <option value="income">শুধু আয় (+)</option>
              <option value="expense">শুধু ব্যয় (−)</option>
            </select>
            <select
              aria-label="খাত নির্বাচন"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(
                  e.target.value as "all" | TransactionCategory
                )
              }
              className="ledger-input py-1 px-2 text-xs"
            >
              <option value="all">সব খাত</option>
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_SHORT_LABELS[cat]}
                </option>
              ))}
            </select>
            <div className="relative col-span-2 sm:col-span-1">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="বিবরণ বা জব ID..."
                className="ledger-input w-full pl-7 pr-2 py-1 text-xs"
              />
            </div>
          </div>
        </div>

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#d1d5db] border-b border-[#d1d5db] bg-[#f9fafb]">
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">ওপেনিং ব্যালেন্স</div>
            <div className="text-[16px] font-bold num text-[#111827] mt-0.5">
              {formatBDT(report.openingBalance)}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">এই সময়ে মোট আয়</div>
            <div className="text-[16px] font-bold num text-[#15803d] mt-0.5">
              +{formatBDT(report.periodIncome)}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">এই সময়ে মোট ব্যয়</div>
            <div className="text-[16px] font-bold num text-[#b91c1c] mt-0.5">
              −{formatBDT(report.periodExpense)}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] text-[#4b5563]">ক্লোজিং ব্যালেন্স</div>
            <div
              className={`text-[16px] font-bold num mt-0.5 ${
                report.closingBalance >= 0 ? "text-[#0f766e]" : "text-[#b91c1c]"
              }`}
            >
              {formatBDT(report.closingBalance)}
            </div>
          </div>
        </div>

        {/* Statement Table */}
        <div className="flex-1 overflow-auto ledger-scroll">
          <table className="w-full text-left border-collapse text-xs min-w-[740px]">
            <thead className="sticky top-0 bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
              <tr>
                <th className="py-2 px-3">তারিখ</th>
                <th className="py-2 px-2">খাত</th>
                <th className="py-2 px-2">বিবরণ ও জব আইডি</th>
                <th className="py-2 px-2 text-right">আয় (+)</th>
                <th className="py-2 px-2 text-right">ব্যয় (−)</th>
                <th className="py-2 px-3 text-right">রানিং ব্যালেন্স</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {fromDate && (
                <tr className="bg-[#f9fafb] text-[#4b5563] font-medium">
                  <td className="py-2 px-3 font-mono num">{fromDate}</td>
                  <td className="py-2 px-2">ওপেনিং</td>
                  <td className="py-2 px-2">পূর্বের জের (Brought Forward)</td>
                  <td className="py-2 px-2 text-right num">—</td>
                  <td className="py-2 px-2 text-right num">—</td>
                  <td className="py-2 px-3 text-right num font-bold text-[#111827]">
                    {formatBDT(report.openingBalance)}
                  </td>
                </tr>
              )}

              {report.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-4 text-center text-[#6b7280]"
                  >
                    নির্বাচিত সময়কাল ও ফিল্টারে কোনো লেনদেন পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                report.rows.map(({ tx, runningBalance }) => {
                  const isInc = tx.type === "income";
                  return (
                    <tr key={tx.id} className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-mono num text-[#374151] whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded-[3px] text-[10px] font-semibold border ${
                            isInc
                              ? "bg-[#f0fdf4] text-[#15803d] border-[#bbf7d0]"
                              : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                          }`}
                        >
                          {CATEGORY_SHORT_LABELS[tx.category] || tx.category}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-[#111827]">
                        <span>{tx.description || "—"}</span>
                        {tx.linked_job_id && (
                          <span className="ml-1.5 font-mono text-[10px] text-[#0f766e] bg-[#f0fdfa] border border-[#99f6e4] px-1 py-0.2 rounded-[3px]">
                            {tx.linked_job_id}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-right num font-semibold text-[#15803d]">
                        {isInc ? formatBDT(tx.amount) : ""}
                      </td>
                      <td className="py-2 px-2 text-right num font-semibold text-[#b91c1c]">
                        {!isInc ? formatBDT(tx.amount) : ""}
                      </td>
                      <td
                        className={`py-2 px-3 text-right num font-bold ${
                          runningBalance >= 0
                            ? "text-[#111827]"
                            : "text-[#b91c1c]"
                        }`}
                      >
                        {formatBDT(runningBalance)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot className="bg-[#f3f4f6] border-t-2 border-[#d1d5db] font-bold text-[#111827]">
              <tr>
                <td colSpan={3} className="py-2.5 px-3">
                  মোট ({report.rowCount}টি লেনদেন · নিট{" "}
                  <span className="num">
                    {report.periodNet >= 0 ? "+" : ""}
                    {formatBDT(report.periodNet)}
                  </span>
                  )
                </td>
                <td className="py-2.5 px-2 text-right num text-[#15803d]">
                  {formatBDT(report.periodIncome)}
                </td>
                <td className="py-2.5 px-2 text-right num text-[#b91c1c]">
                  {formatBDT(report.periodExpense)}
                </td>
                <td className="py-2.5 px-3 text-right num text-[#0f766e]">
                  {formatBDT(report.closingBalance)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
    </PrintPortal>
  );
}

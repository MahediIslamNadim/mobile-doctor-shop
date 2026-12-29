"use client";

import React, { useMemo, useState } from "react";
import { Calendar, CheckCircle2, Printer, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { computeDailyClosingSummary } from "@/lib/dailyOps";
import { formatBDT, todayDateKey } from "@/lib/format";
import { CATEGORY_SHORT_LABELS, EXPENSE_CATEGORIES } from "@/lib/types";

interface DailyClosingModalProps {
  open: boolean;
  onClose: () => void;
}

export function DailyClosingModal({ open, onClose }: DailyClosingModalProps) {
  const { jobs, transactions, settings } = useLedger();
  const [selectedDate, setSelectedDate] = useState<string>(() => todayDateKey());
  const [countedDrawerCash, setCountedDrawerCash] = useState<string>("");

  const summary = useMemo(
    () => computeDailyClosingSummary(jobs, transactions, selectedDate),
    [jobs, transactions, selectedDate]
  );

  if (!open) return null;

  const parsedCounted =
    countedDrawerCash.trim() === "" ? null : Number(countedDrawerCash);
  const cashVariance =
    parsedCounted !== null && Number.isFinite(parsedCounted)
      ? parsedCounted - summary.netCash
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="দৈনিক ক্যাশ ক্লোজিং শিট"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-3xl my-2 print:border-0 print:rounded-none print:max-w-none print:my-0">
        {/* Modal Header (Hidden on Print) */}
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0f766e]" />
            <h2 className="text-sm font-bold text-[#111827]">
              দৈনিক ক্যাশ ক্লোজিং শিট (Daily Closing Sheet)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value || todayDateKey());
                setCountedDrawerCash("");
              }}
              className="ledger-input py-1 px-2 text-xs num"
              aria-label="তারিখ নির্বাচন করুন"
            />
            <button
              type="button"
              onClick={() => window.print()}
              className="ledger-btn-primary py-1.5 px-3 text-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              প্রিন্ট / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-secondary p-1.5"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Body */}
        <div className="p-4 sm:p-5 space-y-4 text-xs text-[#111827]">
          {/* Print Shop Header */}
          <div className="border-b border-[#d1d5db] pb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#111827]">
                {settings.shop_name}
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                {settings.shop_location} · {settings.shop_phone}
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs font-bold text-[#0f766e]">
                দৈনিক হিসাব ক্লোজিং রিপোর্ট
              </div>
              <div className="num text-[11px] text-[#4b5563]">
                তারিখ: {summary.dateKey}
              </div>
            </div>
          </div>

          {/* 4-Column Flat KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#d1d5db] rounded-[4px] overflow-hidden">
            <div className="p-3 border-b sm:border-b-0 border-r border-[#d1d5db]">
              <div className="text-[11px] text-[#4b5563]">আজকের মোট আয়</div>
              <div className="num text-base font-bold text-[#15803d] mt-0.5">
                {formatBDT(summary.totalIncome)}
              </div>
              <div className="num text-[10px] text-[#4b5563] mt-0.5">
                {summary.incomeEntries.length}টি এন্ট্রি
              </div>
            </div>

            <div className="p-3 border-b sm:border-b-0 sm:border-r border-[#d1d5db]">
              <div className="text-[11px] text-[#4b5563]">আজকের মোট খরচ</div>
              <div className="num text-base font-bold text-[#b91c1c] mt-0.5">
                {formatBDT(summary.totalExpense)}
              </div>
              <div className="num text-[10px] text-[#4b5563] mt-0.5">
                {summary.expenseEntries.length}টি এন্ট্রি
              </div>
            </div>

            <div className="p-3 border-r border-[#d1d5db]">
              <div className="text-[11px] text-[#4b5563]">আজকের নিট ক্যাশ</div>
              <div
                className={`num text-base font-bold mt-0.5 ${
                  summary.netCash >= 0 ? "text-[#111827]" : "text-[#b91c1c]"
                }`}
              >
                {formatBDT(summary.netCash)}
              </div>
              <div className="text-[10px] text-[#4b5563] mt-0.5">
                আয় − খরচ
              </div>
            </div>

            <div className="p-3">
              <div className="text-[11px] text-[#4b5563]">ডেলিভার্ড ও লাভ</div>
              <div className="num text-base font-bold text-[#0f766e] mt-0.5">
                {summary.jobsDeliveredCount}টি জব
              </div>
              <div className="num text-[10px] text-[#4b5563] mt-0.5">
                লাভ {formatBDT(summary.deliveredNetProfit)} · নতুন জব{" "}
                {summary.jobsReceivedCount}
              </div>
            </div>
          </div>

          {/* Drawer Cash Reconciliation Check */}
          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-bold text-[#111827]">
                ক্যাশ ড্রয়ার মিলানো (Drawer Cash Check)
              </div>
              <div className="text-[11px] text-[#4b5563]">
                হাতে গোনা নগদ টাকা লিখলে আজকের নিট ক্যাশের সাথে পার্থক্য দেখাবে।
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                placeholder="হাতে গোনা ক্যাশ (৳)"
                value={countedDrawerCash}
                onChange={(e) => setCountedDrawerCash(e.target.value)}
                className="ledger-input py-1.5 px-2.5 text-xs num w-40 bg-white no-print"
              />
              {cashVariance !== null && (
                <div
                  className={`inline-flex items-center gap-1 rounded-[4px] border px-2.5 py-1 text-xs font-bold num ${
                    cashVariance === 0
                      ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
                      : cashVariance > 0
                      ? "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]"
                      : "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                  }`}
                >
                  {cashVariance === 0 ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ক্যাশ মিলেছে (৳০ পার্থক্য)
                    </>
                  ) : cashVariance > 0 ? (
                    <>ড্রয়ারে বেশি: +{formatBDT(cashVariance)}</>
                  ) : (
                    <>ড্রয়ারে কম: -{formatBDT(Math.abs(cashVariance))}</>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Income & Expense Category Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
              <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 font-bold text-[#111827]">
                আয়ের খাত (Income Breakdown)
              </div>
              <div className="divide-y divide-[#e5e7eb]">
                <div className="px-3 py-1.5 flex justify-between">
                  <span>রিপেয়ার আয়</span>
                  <span className="num font-semibold text-[#15803d]">
                    {formatBDT(summary.repairIncome)}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span>এক্সেসরিজ বিক্রি</span>
                  <span className="num font-semibold text-[#15803d]">
                    {formatBDT(summary.accessoriesIncome)}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span>অন্যান্য আয়</span>
                  <span className="num font-semibold text-[#15803d]">
                    {formatBDT(summary.otherIncome)}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between bg-[#f9fafb] font-bold">
                  <span>নতুন বকেয়া (আজকের জবে)</span>
                  <span className="num text-[#b45309]">
                    {formatBDT(summary.newDueCreated)}
                  </span>
                </div>
              </div>
            </div>

            <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
              <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 font-bold text-[#111827]">
                খরচের খাত (Expense Breakdown)
              </div>
              <div className="divide-y divide-[#e5e7eb]">
                {EXPENSE_CATEGORIES.map((cat) => (
                  <div key={cat} className="px-3 py-1.5 flex justify-between">
                    <span>{CATEGORY_SHORT_LABELS[cat]}</span>
                    <span className="num font-semibold text-[#b91c1c]">
                      {formatBDT(summary.expenseByCategory[cat])}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Delivered Jobs on Selected Date */}
          <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
            <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 font-bold text-[#111827] flex justify-between">
              <span>আজকের ডেলিভার্ড জব ({summary.jobsDeliveredCount}টি)</span>
              <span className="num text-[#0f766e]">
                নিট লাভ: {formatBDT(summary.deliveredNetProfit)}
              </span>
            </div>
            {summary.deliveredJobs.length === 0 ? (
              <div className="px-3 py-4 text-center text-[#4b5563]">
                এই তারিখে কোনো ডেলিভার্ড জব নেই।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                      <th className="px-3 py-1.5 font-semibold">Job ID</th>
                      <th className="px-3 py-1.5 font-semibold">কাস্টমার ও মডেল</th>
                      <th className="px-3 py-1.5 font-semibold text-right">বিল</th>
                      <th className="px-3 py-1.5 font-semibold text-right">জমা</th>
                      <th className="px-3 py-1.5 font-semibold text-right">বাকি</th>
                      <th className="px-3 py-1.5 font-semibold text-right">লাভ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {summary.deliveredJobs.map((job) => (
                      <tr key={job.id}>
                        <td className="px-3 py-1.5 font-mono font-semibold text-[#0f766e]">
                          {job.id}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="font-semibold">{job.customer_name}</span>{" "}
                          <span className="text-[#4b5563]">· {job.device_model}</span>
                        </td>
                        <td className="px-3 py-1.5 text-right num">
                          {formatBDT(job.service_charge)}
                        </td>
                        <td className="px-3 py-1.5 text-right num text-[#15803d]">
                          {formatBDT(job.paid_amount)}
                        </td>
                        <td className="px-3 py-1.5 text-right num text-[#b45309]">
                          {formatBDT(job.due_amount)}
                        </td>
                        <td className="px-3 py-1.5 text-right num font-semibold">
                          {formatBDT(job.net_profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

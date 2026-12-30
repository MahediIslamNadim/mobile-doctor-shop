"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildRecurringBillPaymentPayload,
  buildRecurringBillsCsv,
  DEFAULT_RECURRING_BILLS,
  evaluateRecurringBills,
  loadRecurringBills,
  RecurringBill,
  sanitizeDueDay,
  saveRecurringBills,
} from "@/lib/recurringBills";
import {
  CATEGORY_SHORT_LABELS,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
} from "@/lib/types";

interface RecurringBillsModalProps {
  open: boolean;
  onClose: () => void;
}

export function RecurringBillsModal({ open, onClose }: RecurringBillsModalProps) {
  const { transactions, createTransaction, showToast } = useLedger();
  const todayKey = todayDateKey();

  const [monthKey, setMonthKey] = useState<string>(() => todayKey.slice(0, 7));
  const [bills, setBills] = useState<RecurringBill[]>(DEFAULT_RECURRING_BILLS);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("rent");
  const [amount, setAmount] = useState("");
  const [dueDay, setDueDay] = useState("5");
  const [payingBillId, setPayingBillId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setBills(loadRecurringBills());
  }, [open]);

  const summary = useMemo(
    () => evaluateRecurringBills(bills, transactions, monthKey, todayKey),
    [bills, transactions, monthKey, todayKey]
  );

  if (!open) return null;

  const handleAddBill = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanAmount = Math.round(Number(amount) || 0);
    if (!cleanTitle || cleanAmount <= 0) {
      showToast("বিলের নাম এবং সঠিক টাকা লিখুন।", "error");
      return;
    }

    const nextBill: RecurringBill = {
      id: `bill-${Date.now()}`,
      title: cleanTitle,
      category,
      amount: cleanAmount,
      dueDay: sanitizeDueDay(dueDay),
      active: true,
    };

    const updated = saveRecurringBills([...bills, nextBill]);
    setBills(updated);
    setTitle("");
    setAmount("");
    setDueDay("5");
    showToast(`"${cleanTitle}" মাসিক বিলের তালিকায় যোগ হয়েছে।`, "success");
  };

  const handleDeleteBill = (billId: string) => {
    const updated = saveRecurringBills(bills.filter((b) => b.id !== billId));
    setBills(updated);
    showToast("বিলটি তালিকা থেকে সরানো হয়েছে।", "info");
  };

  const handleRestoreDefaults = () => {
    const updated = saveRecurringBills(DEFAULT_RECURRING_BILLS);
    setBills(updated);
    showToast("ডিফল্ট মাসিক বিল তালিকা রিস্টোর হয়েছে।", "info");
  };

  const handlePayNow = async (bill: RecurringBill) => {
    if (payingBillId) return;
    setPayingBillId(bill.id);
    try {
      const payload = buildRecurringBillPaymentPayload(bill, monthKey, todayKey);
      await createTransaction(payload);
      showToast(
        `${bill.title} (${formatBDT(bill.amount)}) ক্যাশবুকে পরিশোধ হিসেবে যুক্ত হয়েছে।`,
        "success"
      );
    } catch {
      showToast("বিল পরিশোধ এন্ট্রি যোগ করা যায়নি।", "error");
    } finally {
      setPayingBillId(null);
    }
  };

  const handleExportCsv = () => {
    const csv = buildRecurringBillsCsv(summary);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `recurring-bills-${summary.monthKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("মাসিক ফিক্সড বিলের CSV ডাউনলোড হয়েছে।", "success");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="মাসিক ফিক্সড বিল ও ওভারহেড রিমাইন্ডার"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-sm font-bold text-[#111827]">
                মাসিক ফিক্সড বিল ও ওভারহেড রিমাইন্ডার
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                দোকান ভাড়া, বিদ্যুৎ, ওয়াই-ফাই ও নিয়মিত বিলের স্ট্যাটাস ও ১-ক্লিক ক্যাশবুক পরিশোধ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              aria-label="মাস নির্বাচন"
              className="ledger-input py-1 px-2 text-xs num"
              id="recurring-bills-month-input"
            />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] text-[#374151] cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#d1d5db] border-b border-[#d1d5db] bg-[#f9fafb] num">
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মোট মাসিক ফিক্সড বিল</div>
            <div className="text-base font-bold text-[#111827] mt-0.5">
              {formatBDT(summary.totalMonthlyCommitment)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              সক্রিয় বিল: {summary.activeCount}টি
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">এই মাসে পরিশোধিত</div>
            <div className="text-base font-bold text-[#15803d] mt-0.5">
              {formatBDT(summary.paidThisMonthTotal)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              {summary.paidCount}টি বিল পরিশোধিত
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">এখনো পরিশোধ বাকি</div>
            <div className="text-base font-bold text-[#b45309] mt-0.5">
              {formatBDT(summary.unpaidThisMonthTotal)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              {summary.unpaidCount}টি বিল বাকি
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মেয়াদোত্তীর্ণ / আসন্ন</div>
            <div
              className={`text-base font-bold mt-0.5 ${
                summary.overdueCount > 0 ? "text-[#b91c1c]" : "text-[#0f766e]"
              }`}
            >
              {summary.overdueCount > 0
                ? `${summary.overdueCount}টি বকেয়া (${formatBDT(summary.overdueAmount)})`
                : `${summary.dueSoonCount}টি আসন্ন (≤৫ দিন)`}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              মাস: {summary.monthKey}
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto ledger-scroll p-4 space-y-4">
          {/* Add New Recurring Bill Form */}
          <form
            onSubmit={handleAddBill}
            className="border border-[#d1d5db] rounded-[4px] bg-[#f9fafb] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs"
          >
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                নতুন বিলের নাম
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: হেল্পার বেতন, প্রিপেইড মিটার..."
                className="ledger-input w-full py-1.5 px-2.5 text-xs"
                required
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                খরচের খাত
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="ledger-input w-full py-1.5 px-2 text-xs"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_SHORT_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                পরিমাণ (৳)
              </label>
              <input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500"
                className="ledger-input w-full py-1.5 px-2 text-xs num"
                required
              />
            </div>

            <div className="sm:col-span-1">
              <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                তারিখ
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="ledger-input w-full py-1.5 px-2 text-xs num text-center"
                title="প্রতি মাসের ১ থেকে ২৮ তারিখ"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="ledger-btn-primary w-full justify-center py-1.5 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                যোগ করুন
              </button>
            </div>
          </form>

          {/* Bills Table */}
          <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[640px]">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                    <th className="py-2 px-3">বিলের বিবরণ</th>
                    <th className="py-2 px-2">খাত</th>
                    <th className="py-2 px-2">শেষ তারিখ</th>
                    <th className="py-2 px-2 text-right">পরিমাণ</th>
                    <th className="py-2 px-2 text-center">স্ট্যাটাস</th>
                    <th className="py-2 px-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {summary.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-6 px-4 text-center text-[#6b7280]"
                      >
                        কোনো মাসিক ফিক্সড বিল সেট করা নেই।
                      </td>
                    </tr>
                  ) : (
                    summary.items.map((item) => (
                      <tr
                        key={item.bill.id}
                        className={
                          item.status === "OVERDUE"
                            ? "bg-[#fef2f2]"
                            : item.status === "PAID"
                            ? "bg-[#f9fafb]"
                            : "hover:bg-[#f9fafb]"
                        }
                      >
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827]">
                            {item.bill.title}
                          </div>
                          {item.paidDate && (
                            <div className="text-[10px] text-[#15803d] num">
                              পরিশোধের তারিখ: {item.paidDate}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2">
                          <span className="inline-block px-1.5 py-0.5 rounded-[4px] border border-[#d1d5db] bg-white text-[10px] font-semibold text-[#374151]">
                            {CATEGORY_SHORT_LABELS[item.bill.category]}
                          </span>
                        </td>
                        <td className="py-2 px-2 num text-[#374151]">
                          {item.dueDateKey}
                          <div className="text-[10px] text-[#6b7280]">
                            প্রতি মাসের {item.bill.dueDay} তারিখ
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num font-bold text-[#111827]">
                          {formatBDT(item.bill.amount)}
                        </td>
                        <td className="py-2 px-2 text-center">
                          {item.status === "PAID" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#ecfdf5] border border-[#bbf7d0] text-[#15803d] text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              পরিশোধিত
                            </span>
                          ) : item.status === "OVERDUE" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[10px] font-bold num">
                              <AlertCircle className="w-3 h-3" />
                              {Math.abs(item.daysUntilDue)} দিন ওভারডিউ
                            </span>
                          ) : item.status === "DUE_SOON" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] text-[10px] font-bold num">
                              {item.daysUntilDue === 0
                                ? "আজই শেষ দিন"
                                : `${item.daysUntilDue} দিন বাকি`}
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-[4px] bg-[#f3f4f6] border border-[#d1d5db] text-[#4b5563] text-[10px] font-semibold num">
                              {item.daysUntilDue} দিন বাকি
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {item.status !== "PAID" && (
                              <button
                                type="button"
                                disabled={payingBillId === item.bill.id}
                                onClick={() => handlePayNow(item.bill)}
                                className="ledger-btn-primary py-1 px-2 text-[11px] disabled:opacity-60"
                              >
                                {payingBillId === item.bill.id
                                  ? "..."
                                  : "পরিশোধ করুন"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteBill(item.bill.id)}
                              className="p-1 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#fef2f2] hover:border-[#fecaca] text-[#6b7280] hover:text-[#b91c1c] cursor-pointer"
                              title="তালিকা থেকে মুছুন"
                              aria-label={`${item.bill.title} মুছুন`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="ledger-btn-secondary py-1.5 px-3 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ডিফল্ট তালিকা
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="ledger-btn-secondary py-1.5 px-3 text-xs"
          >
            <Download className="w-3.5 h-3.5 text-[#0f766e]" />
            CSV ডাউনলোড
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Copy,
  Download,
  Printer,
  RotateCcw,
  Save,
  Scale,
  Smartphone,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  BDT_DENOMINATIONS,
  BdtDenomination,
  DenominationCounts,
  MfsBalances,
  buildCashDrawerCsv,
  buildCashDrawerPrintHtml,
  buildCashDrawerWhatsAppSummary,
  computeCashDrawerReport,
  createEmptyDenominationCounts,
} from "@/lib/cashDrawer";
import { formatBDT, todayDateKey } from "@/lib/format";

interface CashDrawerModalProps {
  open: boolean;
  onClose: () => void;
}

const OPENING_FLOAT_STORAGE_KEY = "md_cash_drawer_opening_float_v1";

export function CashDrawerModal({ open, onClose }: CashDrawerModalProps) {
  const { transactions, settings, createTransaction, showToast } = useLedger();

  const [dateKey, setDateKey] = useState<string>(() => todayDateKey());
  const [openingFloat, setOpeningFloat] = useState<number>(0);
  const [counts, setCounts] = useState<DenominationCounts>(() =>
    createEmptyDenominationCounts()
  );
  const [mfs, setMfs] = useState<MfsBalances>({
    bkash: 0,
    nagad: 0,
    rocket: 0,
  });
  const [note, setNote] = useState<string>("");
  const [postingAdjustment, setPostingAdjustment] = useState(false);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(OPENING_FLOAT_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0) {
          setOpeningFloat(Math.round(parsed));
        }
      }
    } catch {
      // Ignore storage access errors in private browsing
    }
  }, [open]);

  const report = useMemo(
    () =>
      computeCashDrawerReport(transactions, {
        dateKey,
        openingFloat,
        counts,
        mfs,
        note,
      }),
    [transactions, dateKey, openingFloat, counts, mfs, note]
  );

  if (!open) return null;

  const updateCount = (denom: BdtDenomination, rawValue: string) => {
    const parsed = Math.max(0, Math.floor(Number(rawValue) || 0));
    setCounts((prev) => ({ ...prev, [denom]: parsed }));
  };

  const stepCount = (denom: BdtDenomination, delta: number) => {
    setCounts((prev) => ({
      ...prev,
      [denom]: Math.max(0, (prev[denom] || 0) + delta),
    }));
  };

  const saveOpeningFloatToLocal = (amount: number, toastLabel: string) => {
    const clean = Math.max(0, Math.round(amount));
    setOpeningFloat(clean);
    try {
      window.localStorage.setItem(OPENING_FLOAT_STORAGE_KEY, String(clean));
      showToast(toastLabel, "success");
    } catch {
      showToast("ওপেনিং ক্যাশ সেভ করা যায়নি।", "error");
    }
  };

  const handleReset = () => {
    setCounts(createEmptyDenominationCounts());
    setMfs({ bkash: 0, nagad: 0, rocket: 0 });
    setNote("");
  };

  const handleCopyWhatsApp = async () => {
    const summary = buildCashDrawerWhatsAppSummary(
      report,
      settings.shop_name || "Mobile Doctor"
    );
    try {
      await navigator.clipboard.writeText(summary);
      showToast("WhatsApp ক্লোজিং সারাংশ কপি হয়েছে।", "success");
    } catch {
      showToast("ক্লিপবোর্ডে কপি করা যায়নি।", "error");
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildCashDrawerCsv(report);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cash-drawer-${report.dateKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("ক্যাশ গণনার CSV ডাউনলোড হয়েছে।", "success");
  };

  const handlePrintSlip = () => {
    const html = buildCashDrawerPrintHtml(
      report,
      settings.shop_name || "Mobile Doctor",
      settings.shop_location
    );
    const win = window.open("", "_blank", "width=480,height=720");
    if (!win) {
      showToast("পপ-আপ ব্লক করা আছে — প্রিন্ট উইন্ডো খোলা যায়নি।", "error");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const handlePostVarianceAdjustment = async () => {
    if (report.variance === 0 || postingAdjustment) return;
    setPostingAdjustment(true);
    try {
      const isShortage = report.status === "SHORTAGE";
      await createTransaction({
        date: report.dateKey,
        type: isShortage ? "expense" : "income",
        category: isShortage ? "emergency" : "other_income",
        amount: report.absVariance,
        linked_job_id: null,
        description: isShortage
          ? `ক্যাশ ড্রয়ার ঘাটতি সমন্বয় (${report.dateKey})${report.note ? ` — ${report.note}` : ""}`
          : `ক্যাশ ড্রয়ার উদ্বৃত্ত সমন্বয় (${report.dateKey})${report.note ? ` — ${report.note}` : ""}`,
      });
      showToast(
        isShortage
          ? `${formatBDT(report.absVariance)} ঘাটতি সমন্বয় ক্যাশবুকে যুক্ত হয়েছে।`
          : `${formatBDT(report.absVariance)} উদ্বৃত্ত সমন্বয় ক্যাশবুকে যুক্ত হয়েছে।`,
        "success"
      );
    } catch {
      showToast("সমন্বয় এন্ট্রি যোগ করা যায়নি।", "error");
    } finally {
      setPostingAdjustment(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="ক্যাশ ড্রয়ার নোট গণনা ও ক্লোজিং রিকনসিলিয়েশন"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-sm font-bold text-[#111827]">
                ক্যাশ ড্রয়ার নোট গণনা ও ক্লোজিং রিকনসিলিয়েশন
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                বাংলাদেশী টাকা নোট + bKash/Nagad/Rocket গুনে আজকের ক্যাশবুকের সাথে মিলিয়ে নিন
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              aria-label="তারিখ নির্বাচন"
              className="ledger-input py-1 px-2 text-xs num"
              id="cash-drawer-date-input"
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

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#d1d5db] border-b border-[#d1d5db] bg-[#f9fafb] num">
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">
              প্রত্যাশিত ক্লোজিং (Expected)
            </div>
            <div className="text-base font-bold text-[#111827] mt-0.5">
              {formatBDT(report.expectedClosingTotal)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              ওপেনিং + আয় ({formatBDT(report.ledgerIncome)}) − খরচ ({formatBDT(report.ledgerExpense)})
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">
              হাতে গোনা নগদ (Physical)
            </div>
            <div className="text-base font-bold text-[#0f766e] mt-0.5">
              {formatBDT(report.physicalCashTotal)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              মোট {report.totalNotesCount}টি নোট ও কয়েন
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">
              বিকাশ / নগদ / রকেট (MFS)
            </div>
            <div className="text-base font-bold text-[#111827] mt-0.5">
              {formatBDT(report.mfsTotal)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              মোট হাতে + MFS: {formatBDT(report.grandCountedTotal)}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">
              মিল / গরমিল (Variance)
            </div>
            <div
              className={`text-base font-bold mt-0.5 ${
                report.status === "MATCHED"
                  ? "text-[#15803d]"
                  : report.status === "SHORTAGE"
                  ? "text-[#b91c1c]"
                  : "text-[#b45309]"
              }`}
            >
              {report.status === "MATCHED"
                ? "৳0 (১০০% মিল)"
                : report.status === "SHORTAGE"
                ? `-${formatBDT(report.absVariance)} ঘাটতি`
                : `+${formatBDT(report.absVariance)} উদ্বৃত্ত`}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              {report.transactionCount}টি এন্ট্রি ({report.dateKey})
            </div>
          </div>
        </div>

        {/* Scrollable 2-Column Body */}
        <div className="flex-1 overflow-y-auto ledger-scroll p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: BDT Denomination Counter Table */}
          <div className="lg:col-span-7 border border-[#d1d5db] rounded-[4px] overflow-hidden bg-white">
            <div className="px-3 py-2 bg-[#f3f4f6] border-b border-[#d1d5db] flex items-center justify-between">
              <span className="text-xs font-bold text-[#111827]">
                বাংলাদেশী টাকা নোট ও কয়েন কাউন্টার (BDT)
              </span>
              <span className="text-[11px] text-[#4b5563] num">
                মোট: {formatBDT(report.physicalCashTotal)}
              </span>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                  <th className="py-1.5 px-3 text-left font-semibold">নোট</th>
                  <th className="py-1.5 px-2 text-center font-semibold">সংখ্যা</th>
                  <th className="py-1.5 px-3 text-right font-semibold">মোট টাকা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb] num">
                {BDT_DENOMINATIONS.map((denom) => {
                  const qty = counts[denom] || 0;
                  const sub = qty * denom;
                  return (
                    <tr
                      key={denom}
                      className={qty > 0 ? "bg-[#f0fdfa]" : "hover:bg-[#f9fafb]"}
                    >
                      <td className="py-1.5 px-3 font-semibold text-[#111827]">
                        ৳{denom}
                      </td>
                      <td className="py-1.5 px-2">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => stepCount(denom, -1)}
                            className="w-6 h-6 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] text-xs font-bold text-[#374151] cursor-pointer"
                            aria-label={`৳${denom} কমান`}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={qty === 0 ? "" : qty}
                            placeholder="0"
                            onChange={(e) => updateCount(denom, e.target.value)}
                            className="ledger-input w-20 py-1 px-2 text-center text-xs num"
                            aria-label={`৳${denom} নোটের সংখ্যা`}
                          />
                          <button
                            type="button"
                            onClick={() => stepCount(denom, 1)}
                            className="w-6 h-6 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] text-xs font-bold text-[#374151] cursor-pointer"
                            aria-label={`৳${denom} বাড়ান`}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right font-semibold text-[#111827]">
                        {formatBDT(sub)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Right: Opening Float, MFS Balances & Reconciliation Box */}
          <div className="lg:col-span-5 space-y-3">
            {/* Opening Float Box */}
            <div className="border border-[#d1d5db] rounded-[4px] p-3 bg-white space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="opening-float-input"
                  className="text-xs font-bold text-[#111827]"
                >
                  সকালের ওপেনিং ক্যাশ (Opening Float)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    saveOpeningFloatToLocal(
                      openingFloat,
                      "সকালের ওপেনিং ক্যাশ সেভ হয়েছে।"
                    )
                  }
                  className="text-[11px] font-semibold text-[#0f766e] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3 h-3" />
                  সেভ করুন
                </button>
              </div>
              <input
                id="opening-float-input"
                type="number"
                min={0}
                step={50}
                value={openingFloat === 0 ? "" : openingFloat}
                placeholder="0"
                onChange={(e) =>
                  setOpeningFloat(Math.max(0, Math.round(Number(e.target.value) || 0)))
                }
                className="ledger-input w-full py-1.5 px-2.5 text-xs num"
              />
              {report.physicalCashTotal > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    saveOpeningFloatToLocal(
                      report.recommendedNextOpeningFloat,
                      `আগামীকালের ওপেনিং ক্যাশ ${formatBDT(report.recommendedNextOpeningFloat)} সেভ হয়েছে।`
                    )
                  }
                  className="text-[11px] text-[#4b5563] hover:text-[#0f766e] underline cursor-pointer"
                >
                  আজকের হাতে নগদ ({formatBDT(report.recommendedNextOpeningFloat)}) আগামীকালের ওপেনিং হিসেবে সেভ করুন
                </button>
              )}
            </div>

            {/* MFS Balances */}
            <div className="border border-[#d1d5db] rounded-[4px] p-3 bg-white space-y-2">
              <div className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#0f766e]" />
                মোবাইল ব্যাংকিং ব্যালেন্স (MFS)
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-[#4b5563] mb-1">
                    bKash (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={mfs.bkash === 0 ? "" : mfs.bkash}
                    placeholder="0"
                    onChange={(e) =>
                      setMfs((prev) => ({
                        ...prev,
                        bkash: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      }))
                    }
                    className="ledger-input w-full py-1 px-2 text-xs num"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#4b5563] mb-1">
                    Nagad (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={mfs.nagad === 0 ? "" : mfs.nagad}
                    placeholder="0"
                    onChange={(e) =>
                      setMfs((prev) => ({
                        ...prev,
                        nagad: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      }))
                    }
                    className="ledger-input w-full py-1 px-2 text-xs num"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#4b5563] mb-1">
                    Rocket (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={mfs.rocket === 0 ? "" : mfs.rocket}
                    placeholder="0"
                    onChange={(e) =>
                      setMfs((prev) => ({
                        ...prev,
                        rocket: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      }))
                    }
                    className="ledger-input w-full py-1 px-2 text-xs num"
                  />
                </div>
              </div>
            </div>

            {/* Closing Note */}
            <div className="border border-[#d1d5db] rounded-[4px] p-3 bg-white space-y-1.5">
              <label
                htmlFor="cash-drawer-note"
                className="text-xs font-bold text-[#111827]"
              >
                ক্লোজিং নোট (ঐচ্ছিক)
              </label>
              <input
                id="cash-drawer-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="যেমন: ব্যাংক ডিপোজিট, খুচরা ঘাটতির কারণ..."
                className="ledger-input w-full py-1.5 px-2.5 text-xs"
              />
            </div>

            {/* Reconciliation Status & 1-Click Adjustment */}
            <div
              className={`border rounded-[4px] p-3 space-y-2 ${
                report.status === "MATCHED"
                  ? "border-[#bbf7d0] bg-[#ecfdf5]"
                  : report.status === "SHORTAGE"
                  ? "border-[#fecaca] bg-[#fef2f2]"
                  : "border-[#fde68a] bg-[#fffbeb]"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[#111827]">
                  {report.status === "MATCHED" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                  ) : (
                    <Scale className="w-4 h-4 text-[#b45309]" />
                  )}
                  ক্যাশবুক মিলানো ফলাফল
                </span>
                <span className="num">
                  {report.status === "MATCHED"
                    ? "১০০% মিল"
                    : report.status === "SHORTAGE"
                    ? `ঘাটতি ${formatBDT(report.absVariance)}`
                    : `উদ্বৃত্ত ${formatBDT(report.absVariance)}`}
                </span>
              </div>
              <p className="text-[11px] text-[#374151]">
                {report.status === "MATCHED"
                  ? "ক্যাশবুকের হিসাব এবং হাতে গোনা নগদ + MFS ব্যালেন্স সম্পূর্ণ মিলেছে।"
                  : report.status === "SHORTAGE"
                  ? "প্রত্যাশিত ক্যাশের চেয়ে হাতে কম আছে। কোনো খরচ এন্ট্রি বাদ পড়েছে কি না দেখুন, অথবা ১-ক্লিকে ঘাটতি সমন্বয় করুন।"
                  : "প্রত্যাশিত ক্যাশের চেয়ে হাতে বেশি আছে। কোনো নগদ আয় এন্ট্রি বাদ পড়েছে কি না দেখুন, অথবা ১-ক্লিকে উদ্বৃত্ত সমন্বয় করুন।"}
              </p>

              {report.variance !== 0 && (
                <button
                  type="button"
                  disabled={postingAdjustment}
                  onClick={handlePostVarianceAdjustment}
                  className="ledger-btn-primary w-full justify-center py-1.5 text-xs disabled:opacity-60"
                  id="cash-drawer-adjust-btn"
                >
                  {postingAdjustment
                    ? "সমন্বয় করা হচ্ছে..."
                    : report.status === "SHORTAGE"
                    ? `১-ক্লিক ঘাটতি সমন্বয় (${formatBDT(report.absVariance)} খরচ যোগ)`
                    : `১-ক্লিক উদ্বৃত্ত সমন্বয় (${formatBDT(report.absVariance)} আয় যোগ)`}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-2.5 border-t border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="ledger-btn-secondary py-1.5 px-3 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            রিসেট
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="ledger-btn-secondary py-1.5 px-3 text-xs"
            >
              <Download className="w-3.5 h-3.5 text-[#0f766e]" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="ledger-btn-secondary py-1.5 px-3 text-xs"
            >
              <Copy className="w-3.5 h-3.5 text-[#0f766e]" />
              WhatsApp সারাংশ
            </button>
            <button
              type="button"
              onClick={handlePrintSlip}
              className="ledger-btn-primary py-1.5 px-3 text-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              ক্লোজিং স্লিপ প্রিন্ট
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

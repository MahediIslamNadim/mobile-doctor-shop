"use client";

import { PrintPortal } from "./PrintPortal";
import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  Printer,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { B2BPartnerSummary } from "@/lib/b2b";
import {
  B2B_PAYMENT_METHODS,
  buildB2BSettlementReceiptText,
  buildB2BSettlementWhatsAppUrl,
  computeFifoSettlementPlan,
  FifoSettlementPlan,
} from "@/lib/b2bSettlement";
import { formatBDT, todayDateKey, toShopDateKey } from "@/lib/format";

interface B2BSettlementModalProps {
  partner: B2BPartnerSummary | null;
  onClose: () => void;
}

export function B2BSettlementModal({
  partner,
  onClose,
}: B2BSettlementModalProps) {
  const { recordJobPayment, settings, showToast } = useLedger();
  const [amountInput, setAmountInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>(
    B2B_PAYMENT_METHODS[0]
  );
  const [customNote, setCustomNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [completedPlan, setCompletedPlan] = useState<FifoSettlementPlan | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const partnerKey = partner?.key ?? null;
  const partnerTotalDue = partner?.totalDue ?? 0;

  useEffect(() => {
    if (partnerKey) {
      setAmountInput(partnerTotalDue > 0 ? String(partnerTotalDue) : "");
      setPaymentMethod(B2B_PAYMENT_METHODS[0]);
      setCustomNote("");
      setCompletedPlan(null);
      setCopied(false);
    }
  }, [partnerKey, partnerTotalDue]);

  const numericAmount = Number(amountInput) || 0;

  const livePlan = useMemo(() => {
    if (!partner) return null;
    return computeFifoSettlementPlan(partner.jobs, numericAmount);
  }, [partner, numericAmount]);

  if (!partner || !livePlan) return null;

  const activePlan = completedPlan ?? livePlan;

  const receiptText = buildB2BSettlementReceiptText(
    partner.shopName,
    activePlan,
    settings,
    paymentMethod,
    customNote
  );
  const waUrl = buildB2BSettlementWhatsAppUrl(
    partner.shopName,
    partner.phone,
    activePlan,
    settings,
    paymentMethod,
    customNote
  );

  const handleConfirmSettlement = async () => {
    if (submitting || livePlan.allocations.length === 0) return;
    setSubmitting(true);
    try {
      const noteParts = [
        `B2B বাল্ক জমা (${paymentMethod})`,
        customNote.trim() ? customNote.trim() : null,
      ].filter(Boolean);
      const paymentNote = noteParts.join(" — ");

      for (const alloc of livePlan.allocations) {
        await recordJobPayment(alloc.jobId, alloc.allocateAmount, paymentNote);
      }

      setCompletedPlan(livePlan);
      showToast(
        `${partner.shopName}-এর ${formatBDT(livePlan.appliedAmount)} (${livePlan.allocations.length}টি জব) সমন্বয় হয়েছে`
      );
    } catch {
      showToast("বাল্ক বকেয়া সমন্বয় করা যায়নি", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReceipt = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      showToast("B2B জমা রশিদ কপি হয়েছে");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("কপি করা যায়নি", "error");
    }
  };

  const setPercentPreset = (pct: number) => {
    const val = Math.round((livePlan.totalPartnerDue * pct) / 100);
    setAmountInput(String(val));
  };

  return (
    <PrintPortal>
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center p-2 sm:p-5 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="b2b-settlement-modal-title"
      id="b2b-settlement-modal"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-3xl my-auto overflow-hidden print:border-0 print:rounded-none print:max-w-none">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <Banknote className="w-4 h-4 text-[#0f766e] shrink-0" />
            <div className="min-w-0">
              <h2
                id="b2b-settlement-modal-title"
                className="text-sm font-bold text-[#111827] truncate"
              >
                B2B বাল্ক বকেয়া সমন্বয় (FIFO) — {partner.shopName}
              </h2>
              <p className="text-[11px] text-[#4b5563] num">
                ফোন: {partner.phone} · বকেয়া জব: {activePlan.dueJobCount}টি · মোট বাকি:{" "}
                <strong className="text-[#b45309]">
                  {formatBDT(activePlan.totalPartnerDue)}
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
            aria-label="বন্ধ করুন"
            id="b2b-settlement-close-btn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable / Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Print-only shop header */}
          <div className="hidden print:block border-b-2 border-[#111827] pb-2">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111827]">
                  {settings.shop_name}
                </h3>
                <p className="text-xs text-[#4b5563]">
                  {settings.shop_location}
                  {settings.shop_phone ? ` · ${settings.shop_phone}` : ""}
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold uppercase border border-[#111827] px-2 py-0.5 inline-block">
                  B2B বকেয়া জমা রশিদ
                </div>
                <div className="num text-[11px] text-[#4b5563] mt-0.5">
                  তারিখ: {todayDateKey()} · পার্টনার: {partner.shopName}
                </div>
              </div>
            </div>
          </div>

          {completedPlan ? (
            <div className="border border-[#bbf7d0] bg-[#f0fdf4] rounded-[4px] p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#15803d] font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  সফলভাবে {formatBDT(completedPlan.appliedAmount)} জমা নেওয়া হয়েছে (
                  {completedPlan.allocations.length}টি জবে FIFO সমন্বয় সম্পন্ন)
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs bg-white border border-[#dcfce7] rounded-[4px] p-2.5 num">
                <div>
                  <div className="text-[10px] text-[#4b5563]">পূর্বের বাকি</div>
                  <div className="font-bold text-[#111827]">
                    {formatBDT(completedPlan.totalPartnerDue)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#4b5563]">মোট জমা</div>
                  <div className="font-bold text-[#15803d]">
                    {formatBDT(completedPlan.appliedAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#4b5563]">অবশিষ্ট বাকি</div>
                  <div
                    className={`font-bold ${
                      completedPlan.remainingPartnerDue > 0
                        ? "text-[#b45309]"
                        : "text-[#15803d]"
                    }`}
                  >
                    {formatBDT(completedPlan.remainingPartnerDue)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 no-print">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ledger-btn-primary py-1.5 px-3 text-xs"
                  id="b2b-settlement-wa-btn"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp রশিদ পাঠান
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyReceipt()}
                  className="ledger-btn-secondary py-1.5 px-3 text-xs"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#15803d]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  টেক্সট কপি
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="ledger-btn-secondary py-1.5 px-3 text-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  রশিদ প্রিন্ট
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="ml-auto ledger-btn-secondary py-1.5 px-3 text-xs"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#f9fafb] border border-[#e5e7eb] rounded-[4px] p-3 text-xs no-print">
              <div className="sm:col-span-1 space-y-1.5">
                <label
                  htmlFor="b2b-lump-sum-input"
                  className="block text-[11px] font-semibold text-[#374151]"
                >
                  প্রাপ্ত এককালীন টাকা (৳)
                </label>
                <input
                  id="b2b-lump-sum-input"
                  type="number"
                  min={0}
                  step={50}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="যেমন: 5000"
                  className="ledger-input py-1.5 text-sm font-bold num"
                />
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setPercentPreset(25)}
                    className="px-1.5 py-0.5 text-[10px] font-semibold border border-[#d1d5db] rounded-[3px] bg-white hover:bg-[#f3f4f6] cursor-pointer num"
                  >
                    ২৫%
                  </button>
                  <button
                    type="button"
                    onClick={() => setPercentPreset(50)}
                    className="px-1.5 py-0.5 text-[10px] font-semibold border border-[#d1d5db] rounded-[3px] bg-white hover:bg-[#f3f4f6] cursor-pointer num"
                  >
                    ৫০%
                  </button>
                  <button
                    type="button"
                    onClick={() => setPercentPreset(100)}
                    className="px-1.5 py-0.5 text-[10px] font-semibold border border-[#0f766e] text-[#0f766e] rounded-[3px] bg-[#f0fdfa] hover:bg-[#ccfbf1] cursor-pointer num"
                  >
                    পূর্ণ ১০০%
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="b2b-payment-method-select"
                  className="block text-[11px] font-semibold text-[#374151]"
                >
                  পেমেন্ট মাধ্যম
                </label>
                <select
                  id="b2b-payment-method-select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="ledger-select py-1.5 text-xs w-full"
                >
                  {B2B_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="b2b-payment-note-input"
                  className="block text-[11px] font-semibold text-[#374151]"
                >
                  রেফারেন্স / নোট (ঐচ্ছিক)
                </label>
                <input
                  id="b2b-payment-note-input"
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="যেমন: TrxID বা সাপ্তাহিক কালেকশন"
                  className="ledger-input py-1.5 text-xs w-full"
                />
              </div>
            </div>
          )}

          {!completedPlan && livePlan.excessAmount > 0 && (
            <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] px-3 py-2 flex items-center gap-2 text-xs text-[#b45309] no-print">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="num">
                প্রদত্ত টাকা মোট বকেয়ার চেয়ে{" "}
                <strong>{formatBDT(livePlan.excessAmount)}</strong> বেশি। সর্বোচ্চ{" "}
                <strong>{formatBDT(livePlan.appliedAmount)}</strong> সমন্বয় করা হবে।
              </span>
            </div>
          )}

          {/* FIFO Allocation Preview Table */}
          <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
            <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#111827]">
                FIFO বকেয়া বণ্টন তালিকা (পুরাতন জব আগে পরিশোধ)
              </span>
              <span className="num text-[11px] text-[#4b5563]">
                পূর্ণ পরিশোধ: <strong>{activePlan.fullySettledCount}টি</strong> ·
                আংশিক: <strong>{activePlan.partiallySettledCount}টি</strong> ·
                অবশিষ্ট বাকি:{" "}
                <strong
                  className={
                    activePlan.remainingPartnerDue > 0
                      ? "text-[#b45309]"
                      : "text-[#15803d]"
                  }
                >
                  {formatBDT(activePlan.remainingPartnerDue)}
                </strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] text-[#4b5563] font-semibold">
                    <th className="py-2 px-3">Job ID ও তারিখ</th>
                    <th className="py-2 px-2">মডেল ও সমস্যা</th>
                    <th className="py-2 px-2 text-right">বর্তমান বাকি</th>
                    <th className="py-2 px-2 text-right">সমন্বয় (জমা)</th>
                    <th className="py-2 px-3 text-right">পরে বাকি</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {activePlan.allocations.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 text-center text-xs text-[#6b7280]"
                      >
                        সমন্বয় দেখার জন্য প্রাপ্ত টাকার পরিমাণ লিখুন।
                      </td>
                    </tr>
                  ) : (
                    activePlan.allocations.map((item) => (
                      <tr key={item.jobId} className="hover:bg-[#f9fafb]">
                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="font-mono font-semibold text-[#0f766e]">
                            {item.jobId}
                          </div>
                          <div className="num text-[10px] text-[#4b5563]">
                            {toShopDateKey(item.createdAt)}
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-medium text-[#111827]">
                            {item.deviceModel}
                          </div>
                          <div className="text-[10px] text-[#4b5563]">
                            {item.problem}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num text-[#4b5563] whitespace-nowrap">
                          {formatBDT(item.currentDue)}
                        </td>
                        <td className="py-2 px-2 text-right num font-bold text-[#15803d] whitespace-nowrap">
                          -{formatBDT(item.allocateAmount)}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {item.willBeFullyPaid ? (
                            <span className="inline-block px-1.5 py-0.5 rounded-[3px] bg-[#ecfdf5] border border-[#bbf7d0] text-[#15803d] text-[10px] font-bold">
                              পূর্ণ পরিশোধ
                            </span>
                          ) : (
                            <span className="num font-semibold text-[#b45309]">
                              {formatBDT(item.remainingDueAfter)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Footer Action Bar */}
          {!completedPlan && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 no-print">
              <div className="text-xs text-[#4b5563] num">
                মোট জমা হবে:{" "}
                <strong className="text-[#15803d] text-sm">
                  {formatBDT(livePlan.appliedAmount)}
                </strong>{" "}
                ({livePlan.allocations.length}টি জবে)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="ledger-btn-secondary py-1.5 px-3 text-xs"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={submitting || livePlan.allocations.length === 0}
                  onClick={() => void handleConfirmSettlement()}
                  className="ledger-btn-primary py-1.5 px-3.5 text-xs disabled:opacity-50"
                  id="b2b-settlement-confirm-btn"
                >
                  <Banknote className="w-3.5 h-3.5" />
                  {submitting ? "সমন্বয় হচ্ছে..." : "বাল্ক জমা নিশ্চিত করুন"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </PrintPortal>
  );
}

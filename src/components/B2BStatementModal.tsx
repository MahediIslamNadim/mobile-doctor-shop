"use client";

import React from "react";
import { MessageCircle, Printer, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { B2BPartnerSummary, buildB2BWhatsAppUrl } from "@/lib/b2b";
import { formatBDT, todayDateKey, toShopDateKey } from "@/lib/format";
import { JOB_STATUS_SHORT_LABELS } from "@/lib/types";

interface B2BStatementModalProps {
  partner: B2BPartnerSummary | null;
  monthLabel: string;
  onClose: () => void;
}

export function B2BStatementModal({
  partner,
  monthLabel,
  onClose,
}: B2BStatementModalProps) {
  const { settings } = useLedger();

  if (!partner) return null;

  const periodText =
    monthLabel && monthLabel !== "ALL"
      ? `মাস: ${monthLabel}`
      : "সময়কাল: সকল হিসাব";

  const whatsappUrl = buildB2BWhatsAppUrl(partner, settings, monthLabel);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-6 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="b2b-statement-title"
    >
      <div className="w-full max-w-3xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden print:border-0 print:rounded-none print:max-w-none print:w-full">
        {/* Modal Action Toolbar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 no-print">
          <div>
            <h2
              id="b2b-statement-title"
              className="text-sm font-bold text-[#111827]"
            >
              B2B পার্টনার স্টেটমেন্ট — {partner.shopName}
            </h2>
            <p className="text-[11px] text-[#4b5563]">
              {periodText} · {partner.totalJobs}টি জব
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ledger-btn-secondary text-xs py-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#15803d]" />
              WhatsApp রিমাইন্ডার
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="ledger-btn-primary text-xs py-1.5"
              id="b2b-statement-print-btn"
            >
              <Printer className="w-3.5 h-3.5" />
              স্টেটমেন্ট প্রিন্ট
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

        {/* Printable Statement Body */}
        <div className="p-5 sm:p-6 space-y-4 text-xs text-[#111827] print:p-2">
          {/* Header */}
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
                B2B পার্টনার মাসিক স্টেটমেন্ট
              </div>
              <div className="text-[11px] text-[#4b5563] num mt-0.5">
                {periodText}
              </div>
              <div className="text-[11px] text-[#4b5563] num">
                প্রিন্ট তারিখ: {todayDateKey()}
              </div>
            </div>
          </div>

          {/* Partner Info + Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 border border-[#d1d5db] rounded-[4px] bg-[#f9fafb] p-3">
            <div className="sm:col-span-5">
              <div className="text-[10px] font-semibold uppercase text-[#4b5563]">
                পার্টনার দোকান (B2B Account)
              </div>
              <div className="text-sm font-bold text-[#111827] mt-0.5">
                {partner.shopName}
              </div>
              <div className="num text-[11px] text-[#4b5563]">
                ফোন: {partner.phone || "নেই"}
              </div>
            </div>
            <div className="sm:col-span-7 grid grid-cols-3 gap-2 text-right num">
              <div className="border border-[#d1d5db] bg-white rounded-[4px] p-2">
                <div className="text-[10px] text-[#4b5563]">মোট বিল</div>
                <div className="text-sm font-bold text-[#111827]">
                  {formatBDT(partner.totalBilled)}
                </div>
              </div>
              <div className="border border-[#d1d5db] bg-white rounded-[4px] p-2">
                <div className="text-[10px] text-[#4b5563]">মোট জমা</div>
                <div className="text-sm font-bold text-[#15803d]">
                  {formatBDT(partner.totalPaid)}
                </div>
              </div>
              <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] p-2">
                <div className="text-[10px] text-[#b45309]">বর্তমান বাকি</div>
                <div className="text-sm font-bold text-[#b45309]">
                  {formatBDT(partner.totalDue)}
                </div>
              </div>
            </div>
          </div>

          {/* Itemized Job Table */}
          <div className="overflow-x-auto border border-[#d1d5db] rounded-[4px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] text-[#4b5563] font-semibold">
                  <th className="py-2 px-2.5">Job ID</th>
                  <th className="py-2 px-2.5">তারিখ</th>
                  <th className="py-2 px-2.5">মডেল ও কাজ</th>
                  <th className="py-2 px-2.5">স্ট্যাটাস</th>
                  <th className="py-2 px-2.5 text-right">বিল</th>
                  <th className="py-2 px-2.5 text-right">জমা</th>
                  <th className="py-2 px-2.5 text-right">বাকি</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {partner.jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="py-2 px-2.5 font-mono font-semibold text-[#0f766e] whitespace-nowrap">
                      {job.id}
                    </td>
                    <td className="py-2 px-2.5 num text-[#4b5563] whitespace-nowrap">
                      {toShopDateKey(job.created_at)}
                    </td>
                    <td className="py-2 px-2.5">
                      <span className="font-semibold text-[#111827]">
                        {job.device_model}
                      </span>{" "}
                      <span className="text-[#4b5563]">— {job.problem}</span>
                    </td>
                    <td className="py-2 px-2.5 text-[#4b5563] whitespace-nowrap">
                      {JOB_STATUS_SHORT_LABELS[job.status]}
                    </td>
                    <td className="py-2 px-2.5 text-right num font-medium whitespace-nowrap">
                      {formatBDT(job.service_charge)}
                    </td>
                    <td className="py-2 px-2.5 text-right num text-[#15803d] whitespace-nowrap">
                      {formatBDT(job.paid_amount)}
                    </td>
                    <td
                      className={`py-2 px-2.5 text-right num font-semibold whitespace-nowrap ${
                        job.due_amount > 0 ? "text-[#b45309]" : "text-[#15803d]"
                      }`}
                    >
                      {formatBDT(job.due_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#f9fafb] border-t border-[#d1d5db] font-bold num">
                  <td colSpan={4} className="py-2 px-2.5 text-right text-[#111827]">
                    সর্বমোট ({partner.totalJobs}টি জব):
                  </td>
                  <td className="py-2 px-2.5 text-right text-[#111827]">
                    {formatBDT(partner.totalBilled)}
                  </td>
                  <td className="py-2 px-2.5 text-right text-[#15803d]">
                    {formatBDT(partner.totalPaid)}
                  </td>
                  <td className="py-2 px-2.5 text-right text-[#b45309]">
                    {formatBDT(partner.totalDue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Signature Footer */}
          <div className="pt-6 flex items-end justify-between text-[11px] text-[#4b5563]">
            <div>
              <div className="border-t border-[#9ca3af] w-36 pt-1">
                পার্টনার স্বাক্ষর
              </div>
            </div>
            <div className="text-right">
              <div className="border-t border-[#9ca3af] w-36 pt-1 ml-auto">
                {settings.shop_name} (কর্তৃপক্ষ)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

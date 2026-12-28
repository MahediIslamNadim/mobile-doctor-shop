"use client";

import React, { useState } from "react";
import { Check, Copy, ExternalLink, MessageSquare, Printer, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT, toShopDateKey } from "@/lib/format";
import { RepairJob } from "@/lib/types";
import {
  buildReceiptText,
  buildSmsUrl,
  buildWhatsAppUrl,
  evaluateWarranty,
} from "@/lib/warranty";

interface ReceiptModalProps {
  job: RepairJob | null;
  onClose: () => void;
}

export function ReceiptModal({ job, onClose }: ReceiptModalProps) {
  const { settings, showToast } = useLedger();
  const [paperWidth, setPaperWidth] = useState<"58mm" | "80mm">("80mm");
  const [copied, setCopied] = useState(false);

  if (!job) return null;

  const warranty = evaluateWarranty(job);
  const receiptText = buildReceiptText(job, settings);
  const whatsappUrl = buildWhatsAppUrl(job, settings);
  const smsUrl = buildSmsUrl(job, settings);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText.replace(/\*/g, ""));
      setCopied(true);
      showToast("রিসিপ্ট টেক্সট কপি হয়েছে");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("কপি করা যায়নি", "error");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 no-print">
          <div className="flex items-center gap-2">
            <h2 id="receipt-modal-title" className="text-sm font-bold text-[#111827]">
              রিসিপ্ট প্রিভিউ ও প্রিন্ট
            </h2>
            <span className="font-mono text-xs border border-[#d1d5db] bg-white px-1.5 py-0.5 rounded-[4px] text-[#0f766e] font-semibold">
              {job.id}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex border border-[#d1d5db] rounded-[4px] overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setPaperWidth("58mm")}
                className={`px-2 py-1 font-mono font-medium cursor-pointer ${
                  paperWidth === "58mm"
                    ? "bg-[#0f766e] text-white"
                    : "bg-white text-[#4b5563] hover:bg-[#f9fafb]"
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth("80mm")}
                className={`px-2 py-1 font-mono font-medium border-l border-[#d1d5db] cursor-pointer ${
                  paperWidth === "80mm"
                    ? "bg-[#0f766e] text-white"
                    : "bg-white text-[#4b5563] hover:bg-[#f9fafb]"
                }`}
              >
                80mm
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#4b5563] hover:text-[#111827] rounded-[4px]"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thermal Receipt Paper Preview */}
        <div className="bg-[#f3f4f6] p-4 flex justify-center border-b border-[#d1d5db] overflow-x-auto">
          <div
            id="thermal-print-area"
            data-paper={paperWidth}
            className={`bg-white border border-[#9ca3af] text-[#111827] font-mono p-4 ${
              paperWidth === "58mm"
                ? "w-[220px] text-[10.5px] leading-snug"
                : "w-[302px] text-[11.5px] leading-relaxed"
            }`}
          >
            <div className="text-center border-b border-dashed border-[#4b5563] pb-2 mb-2">
              <div className="font-sans font-bold text-sm tracking-tight">
                {settings.shop_name}
              </div>
              <div className="font-sans text-[10px] text-[#4b5563]">
                {settings.shop_location}
              </div>
              {settings.shop_phone && (
                <div className="num text-[10px] mt-0.5">
                  Phone: {settings.shop_phone}
                </div>
              )}
            </div>

            <div className="border border-[#111827] px-2 py-1 mb-2 flex items-center justify-between gap-2">
              <div>
                <div className="text-[9px] uppercase text-[#4b5563]">Job ID</div>
                <div className="font-bold num">{job.id}</div>
              </div>
              <div className="text-right">
                <div className="text-[9px] uppercase text-[#4b5563]">Seal Code</div>
                <div className="font-bold num">{job.seal_code || job.id}</div>
              </div>
            </div>

            <div className="space-y-0.5 border-b border-dashed border-[#4b5563] pb-2 mb-2 font-sans">
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">কাস্টমার:</span>
                <span className="font-semibold text-right">
                  {job.customer_name} ({job.customer_type})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">ফোন:</span>
                <span className="num text-right">{job.customer_phone}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">মডেল:</span>
                <span className="font-medium text-right">{job.device_model}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">সমস্যা:</span>
                <span className="text-right">{job.problem}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">IMEI:</span>
                <span className="num text-right">
                  {job.imei || "N/A (Seal Verified)"}
                </span>
              </div>
              {job.device_color_mark && (
                <div className="text-[10px] pt-0.5 text-[#374151]">
                  মার্ক: {job.device_color_mark}
                </div>
              )}
            </div>

            <div className="space-y-0.5 border-b border-dashed border-[#4b5563] pb-2 mb-2 font-sans">
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">স্ট্যাটাস:</span>
                <span className="font-semibold">{job.status}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">জমা তারিখ:</span>
                <span className="num">{toShopDateKey(job.created_at)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">ডেলিভারি:</span>
                <span className="num">
                  {warranty.deliveredDate || "অপেক্ষমাণ"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#4b5563]">ওয়ারেন্টি:</span>
                <span className="font-semibold num">
                  {job.warranty_days > 0 ? `${job.warranty_days} দিন` : "নেই"}
                </span>
              </div>
              {warranty.expiryDate && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">মেয়াদ শেষ:</span>
                  <span className="font-bold num">{warranty.expiryDate}</span>
                </div>
              )}
            </div>

            <div className="space-y-0.5 border-b border-dashed border-[#4b5563] pb-2 mb-2">
              <div className="flex justify-between font-sans">
                <span>মোট বিল:</span>
                <span className="num font-semibold">
                  {formatBDT(job.service_charge)}
                </span>
              </div>
              <div className="flex justify-between font-sans">
                <span>জমা (Paid):</span>
                <span className="num">{formatBDT(job.paid_amount)}</span>
              </div>
              <div className="flex justify-between font-sans font-bold border-t border-[#d1d5db] pt-1 mt-1">
                <span>বাকি (Due):</span>
                <span className="num">{formatBDT(job.due_amount)}</span>
              </div>
            </div>

            <div className="font-sans text-[9.5px] text-[#374151] space-y-1 text-center">
              <p>{job.warranty_condition || settings.default_warranty_condition}</p>
              <p className="font-semibold">
                ভেতরের Seal Code / স্টিকার নষ্ট হলে ওয়ারেন্টি বাতিল।
              </p>
              <p className="pt-1 border-t border-dashed border-[#9ca3af] font-mono text-[9px]">
                THANK YOU — MOBILE DOCTOR
              </p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="ledger-btn-primary"
              id="receipt-print-btn"
            >
              <Printer className="w-4 h-4" />
              প্রিন্ট ({paperWidth})
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#15803d] bg-[#f0fdf4] px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#dcfce7]"
              id="receipt-whatsapp-btn"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              WhatsApp রিসিপ্ট
            </a>
            <a
              href={smsUrl}
              className="ledger-btn-secondary"
              id="receipt-sms-btn"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              SMS
            </a>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="ledger-btn-secondary"
            id="receipt-copy-btn"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803d]" />
                কপি হয়েছে
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                টেক্সট কপি
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

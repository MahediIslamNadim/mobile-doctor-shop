"use client";

import { PrintPortal } from "./PrintPortal";
import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Printer,
  Search,
  Store,
  Tag,
  User,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildRateCardCsv,
  buildRateCardShareText,
  computeServiceRateCard,
  RateCardAudience,
} from "@/lib/serviceRateCard";

interface ServiceRateCardModalProps {
  open: boolean;
  onClose: () => void;
}

const DISCOUNT_OPTIONS = [10, 15, 20, 25, 30];

export function ServiceRateCardModal({
  open,
  onClose,
}: ServiceRateCardModalProps) {
  const { jobs, settings, showToast } = useLedger();
  const [audience, setAudience] = useState<RateCardAudience>("retail");
  const [b2bDiscountPct, setB2bDiscountPct] = useState<number>(20);
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const report = useMemo(
    () => computeServiceRateCard(jobs, { audience, b2bDiscountPct }),
    [jobs, audience, b2bDiscountPct]
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return report.rows;
    return report.rows.filter(
      (row) =>
        row.serviceName.toLowerCase().includes(q) ||
        row.topModels.some((m) => m.toLowerCase().includes(q))
    );
  }, [report.rows, query]);

  if (!open) return null;

  const shareText = buildRateCardShareText(
    { ...report, rows: filteredRows },
    settings
  );
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      showToast("সার্ভিস রেট কার্ড টেক্সট কপি হয়েছে");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("কপি করা যায়নি", "error");
    }
  };

  const handleExportCsv = () => {
    const csv = buildRateCardCsv({ ...report, rows: filteredRows });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mobile-doctor-rate-card-${audience}-${todayDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PrintPortal>
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center p-2 sm:p-5 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rate-card-modal-title"
      id="service-rate-card-modal"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-4xl my-auto overflow-hidden print:border-0 print:rounded-none print:max-w-none">
        {/* Toolbar (hidden during print) */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] space-y-2.5 no-print">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Tag className="w-4 h-4 text-[#0f766e] shrink-0" />
              <div className="min-w-0">
                <h2
                  id="rate-card-modal-title"
                  className="text-sm font-bold text-[#111827] truncate"
                >
                  প্রিন্টেবল সার্ভিস রেট কার্ড ও B2B প্রাইস চার্ট
                </h2>
                <p className="text-[11px] text-[#4b5563]">
                  আপনার আগের {report.totalSourceJobs}টি সফল জবের বাস্তব ডেটা থেকে অটো-তৈরি কাউন্টার ও পার্টনার রেট লিস্ট
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
              aria-label="বন্ধ করুন"
              id="rate-card-close-btn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-[4px] border border-[#d1d5db] bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAudience("retail")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] font-semibold cursor-pointer ${
                    audience === "retail"
                      ? "bg-[#0f766e] text-white"
                      : "text-[#4b5563] hover:text-[#111827]"
                  }`}
                  id="rate-card-retail-btn"
                >
                  <User className="w-3.5 h-3.5" />
                  রিটেইল রেট
                </button>
                <button
                  type="button"
                  onClick={() => setAudience("b2b")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] font-semibold cursor-pointer ${
                    audience === "b2b"
                      ? "bg-[#0f766e] text-white"
                      : "text-[#4b5563] hover:text-[#111827]"
                  }`}
                  id="rate-card-b2b-btn"
                >
                  <Store className="w-3.5 h-3.5" />
                  B2B হোলসেল রেট
                </button>
              </div>

              {audience === "b2b" && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#4b5563] font-medium">B2B ছাড়:</span>
                  <select
                    value={b2bDiscountPct}
                    onChange={(e) => setB2bDiscountPct(Number(e.target.value))}
                    className="ledger-select py-1 text-xs num"
                    aria-label="B2B পার্টনার ছাড়ের হার"
                    id="rate-card-discount-select"
                  >
                    {DISCOUNT_OPTIONS.map((pct) => (
                      <option key={pct} value={pct}>
                        {pct}%
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="relative w-48 sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="সার্ভিস বা মডেল খুঁজুন..."
                  className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-[#d1d5db] rounded-[4px] text-[#111827] placeholder:text-[#9ca3af] focus:outline-none focus:border-[#0f766e]"
                  id="rate-card-search-input"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={filteredRows.length === 0}
                className="ledger-btn-secondary py-1 px-2.5 text-xs disabled:opacity-50"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#15803d]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                কপি
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ledger-btn-secondary py-1 px-2.5 text-xs"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#15803d]" />
                WhatsApp
              </a>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredRows.length === 0}
                className="ledger-btn-secondary py-1 px-2.5 text-xs disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={filteredRows.length === 0}
                className="ledger-btn-primary py-1 px-2.5 text-xs disabled:opacity-50"
                id="rate-card-print-btn"
              >
                <Printer className="w-3.5 h-3.5" />
                A4 প্রিন্ট
              </button>
            </div>
          </div>
        </div>

        {/* Printable A4 Rate Card Sheet */}
        <div
          id="printable-rate-card"
          className="p-5 sm:p-6 bg-white text-[#111827] space-y-4 print:p-2"
        >
          <div className="border-b-2 border-[#111827] pb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-lg font-extrabold tracking-tight text-[#111827]">
                {settings.shop_name}
              </h3>
              <p className="text-xs text-[#4b5563]">
                {settings.shop_location}
                {settings.shop_phone ? ` · ফোন: ${settings.shop_phone}` : ""}
              </p>
            </div>
            <div className="text-right">
              <div className="inline-block border border-[#111827] px-2 py-0.5 text-xs font-bold uppercase">
                {audience === "b2b"
                  ? `B2B পার্টনার রেট কার্ড (-${b2bDiscountPct}%)`
                  : "সার্ভিস প্রাইস চার্ট (RETAIL)"}
              </div>
              <div className="num text-[11px] text-[#4b5563] mt-1">
                হালনাগাদ: {todayDateKey()} · ভিত্তি: {report.totalSourceJobs}টি জব
              </div>
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6b7280] border border-[#e5e7eb] rounded-[4px]">
              রেট কার্ড তৈরির জন্য পর্যাপ্ত রিপেয়ার জব ডেটা পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f3f4f6] border-y border-[#111827] text-[11px] font-bold text-[#111827]">
                    <th className="py-2 px-3">সার্ভিসের ধরন (Service)</th>
                    <th className="py-2 px-2">সাধারণ মডেলসমূহ</th>
                    <th className="py-2 px-2 text-right">সম্পন্ন জব</th>
                    {audience === "retail" ? (
                      <>
                        <th className="py-2 px-2 text-right">রেঞ্জ (সর্বনিম্ন–সর্বোচ্চ)</th>
                        <th className="py-2 px-2 text-right">গড় / মিডিয়ান রেট</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2 px-2 text-right">রিটেইল গড়</th>
                        <th className="py-2 px-2 text-right">B2B হোলসেল রেট</th>
                      </>
                    )}
                    <th className="py-2 px-3 text-right">ওয়ারেন্টি</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#d1d5db]">
                  {filteredRows.map((row) => (
                    <tr key={row.serviceName} className="hover:bg-[#f9fafb]">
                      <td className="py-2 px-3 font-semibold text-[#111827]">
                        {row.serviceName}
                      </td>
                      <td className="py-2 px-2 text-[11px] text-[#4b5563]">
                        {row.topModels.length > 0
                          ? row.topModels.join(", ")
                          : "সকল মডেল"}
                      </td>
                      <td className="py-2 px-2 text-right num text-[#4b5563]">
                        {row.sampleCount}টি
                      </td>
                      {audience === "retail" ? (
                        <>
                          <td className="py-2 px-2 text-right num text-[#374151] whitespace-nowrap">
                            {row.minPrice === row.maxPrice
                              ? formatBDT(row.medianPrice)
                              : `${formatBDT(row.minPrice)} – ${formatBDT(row.maxPrice)}`}
                          </td>
                          <td className="py-2 px-2 text-right num font-bold text-[#0f766e] whitespace-nowrap">
                            {formatBDT(row.medianPrice)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2 px-2 text-right num text-[#6b7280] line-through whitespace-nowrap">
                            {formatBDT(row.medianPrice)}
                          </td>
                          <td className="py-2 px-2 text-right num font-bold text-[#0f766e] whitespace-nowrap">
                            {formatBDT(row.b2bPrice)}
                          </td>
                        </>
                      )}
                      <td className="py-2 px-3 text-right num text-[#374151] whitespace-nowrap">
                        {row.typicalWarrantyDays > 0
                          ? `${row.typicalWarrantyDays} দিন`
                          : "নেই"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-2 border-t border-dashed border-[#9ca3af] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#4b5563]">
            <span>
              * মডেল ও পার্টস কোয়ালিটি (Original / OLED / Incell) ভেদে চূড়ান্ত রেট পরিবর্তিত হতে পারে।
            </span>
            {settings.default_warranty_condition && (
              <span>ওয়ারেন্টি শর্ত: {settings.default_warranty_condition}</span>
            )}
          </div>
        </div>
      </div>
    </div>
    </PrintPortal>
  );
}

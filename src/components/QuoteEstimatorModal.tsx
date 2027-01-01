"use client";

import React, { useMemo, useState } from "react";
import {
  Calculator,
  Check,
  Copy,
  MessageCircle,
  Package,
  Plus,
  Printer,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildQuoteLineFromPart,
  buildQuotePlainText,
  buildQuoteWhatsAppUrl,
  computeQuoteTotals,
  QuoteDraftInput,
  QuoteLineItem,
} from "@/lib/quoteEstimator";
import { COMMON_PROBLEMS, WARRANTY_OPTIONS, WarrantyDays } from "@/lib/types";

interface QuoteEstimatorModalProps {
  open: boolean;
  onClose: () => void;
}

const DEFAULT_TIME_PRESETS = ["৩০ মিনিট", "২ ঘণ্টা", "আজকে সন্ধ্যা", "১–২ দিন"];

export function QuoteEstimatorModal({
  open,
  onClose,
}: QuoteEstimatorModalProps) {
  const { inventoryParts, settings } = useLedger();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deviceModel, setDeviceModel] = useState("");
  const [estimatedTime, setEstimatedTime] = useState("২ ঘণ্টা");
  const [warrantyDays, setWarrantyDays] = useState<WarrantyDays>(30);
  const [validDays, setValidDays] = useState(3);
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState("");
  const [selectedPartId, setSelectedPartId] = useState("");
  const [copied, setCopied] = useState(false);

  const [items, setItems] = useState<QuoteLineItem[]>([
    {
      id: "init-1",
      label: "Display Change",
      qty: 1,
      unitPrice: 1800,
      unitBuyCost: 1100,
    },
  ]);

  const draft: QuoteDraftInput = useMemo(
    () => ({
      customerName,
      customerPhone,
      deviceModel,
      estimatedTime,
      warrantyDays,
      validDays,
      discount,
      notes,
      items,
      quoteDateKey: todayDateKey(),
    }),
    [
      customerName,
      customerPhone,
      deviceModel,
      estimatedTime,
      warrantyDays,
      validDays,
      discount,
      notes,
      items,
    ]
  );

  const calc = useMemo(
    () => computeQuoteTotals(items, discount),
    [items, discount]
  );

  const waUrl = useMemo(
    () => buildQuoteWhatsAppUrl(draft, calc, settings),
    [draft, calc, settings]
  );

  if (!open) return null;

  const handleAddBlankLine = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: "",
        qty: 1,
        unitPrice: 0,
        unitBuyCost: 0,
      },
    ]);
  };

  const handleAddFromInventory = () => {
    if (!selectedPartId) return;
    const part = inventoryParts.find((p) => p.id === selectedPartId);
    if (!part) return;
    setItems((prev) => [...prev, buildQuoteLineFromPart(part, 500)]);
    if (!deviceModel && part.model_compatibility) {
      setDeviceModel(part.model_compatibility);
    }
    setSelectedPartId("");
  };

  const updateLine = (
    id: string,
    patch: Partial<Omit<QuoteLineItem, "id">>
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const removeLine = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCopyText = async () => {
    const text = buildQuotePlainText(draft, calc, settings);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-estimator-title"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden print:max-h-none print:max-w-none print:border-0 print:rounded-none print:overflow-visible">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2
                id="quote-estimator-title"
                className="text-sm font-bold text-[#111827]"
              >
                কাস্টমার প্রাইস কোটেশন ও লাভ ক্যালকুলেটর (Quote Estimator)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                স্টক থেকে পার্টস নিয়ে দ্রুত কাস্টমারকে দাম বলুন — কেনা দাম ও লাভ শুধু আপনার স্ক্রিনে দেখাবে
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ledger-btn-secondary p-1.5"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Customer-Only Header (Zero Cost/Profit Leak) */}
        <div className="hidden print:block px-5 py-4 border-b border-[#d1d5db]">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-lg font-bold text-[#111827]">
                {settings.shop_name}
              </h1>
              <p className="text-xs text-[#4b5563]">
                {settings.shop_location} · ফোন: {settings.shop_phone}
              </p>
            </div>
            <div className="text-right text-xs">
              <div className="font-bold text-[#111827]">
                রিপেয়ার প্রাইস কোটেশন (ESTIMATE)
              </div>
              <div className="num text-[#4b5563]">
                তারিখ: {draft.quoteDateKey} · মেয়াদ: {validDays} দিন
              </div>
            </div>
          </div>
          {(customerName || deviceModel || customerPhone) && (
            <div className="mt-2 pt-2 border-t border-[#e5e7eb] text-xs flex flex-wrap gap-4">
              {customerName && (
                <span>
                  <strong>কাস্টমার:</strong> {customerName}
                </span>
              )}
              {customerPhone && (
                <span className="num">
                  <strong>ফোন:</strong> {customerPhone}
                </span>
              )}
              {deviceModel && (
                <span>
                  <strong>মডেল:</strong> {deviceModel}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4 ledger-scroll">
          {/* Customer & Device Metadata (Screen Input) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 no-print">
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                কাস্টমারের নাম (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="যেমন: রফিকুল ইসলাম"
                className="ledger-input w-full text-xs py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                ফোন নম্বর (WhatsApp-এর জন্য)
              </label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="ledger-input w-full text-xs py-1.5 num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                ডিভাইস মডেল
              </label>
              <input
                type="text"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                placeholder="যেমন: Redmi Note 12 / iPhone 11"
                className="ledger-input w-full text-xs py-1.5"
              />
            </div>
          </div>

          {/* Inventory Quick-Pick Toolbar */}
          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2.5 flex flex-wrap items-center gap-2 no-print">
            <Package className="w-4 h-4 text-[#0f766e] shrink-0" />
            <select
              value={selectedPartId}
              onChange={(e) => setSelectedPartId(e.target.value)}
              className="ledger-input text-xs py-1.5 flex-1 min-w-[220px]"
            >
              <option value="">স্টক থেকে পার্টস সিলেক্ট করে যোগ করুন...</option>
              {inventoryParts.map((part) => (
                <option key={part.id} value={part.id}>
                  {part.part_name}
                  {part.model_compatibility ? ` (${part.model_compatibility})` : ""} — কেনা{" "}
                  {formatBDT(part.unit_buy_price)} · স্টক {part.qty_in_stock}টি
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddFromInventory}
              disabled={!selectedPartId}
              className="ledger-btn-primary py-1.5 px-3 text-xs disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              স্টক থেকে যোগ
            </button>
            <button
              type="button"
              onClick={handleAddBlankLine}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              ম্যানুয়াল লাইন
            </button>
          </div>

          {/* Line Items Table */}
          <div className="border border-[#d1d5db] rounded-[4px] overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[#4b5563]">
                  <th className="px-3 py-2 text-left font-semibold">কাজ / পার্টসের বিবরণ</th>
                  <th className="px-2 py-2 text-center font-semibold w-16">সংখ্যা</th>
                  <th className="px-2 py-2 text-right font-semibold w-28 no-print">
                    কেনা খরচ (নিজস্ব)
                  </th>
                  <th className="px-2 py-2 text-right font-semibold w-28">কাস্টমার রেট</th>
                  <th className="px-3 py-2 text-right font-semibold w-28">মোট বিল</th>
                  <th className="px-2 py-2 w-10 no-print" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {items.map((item) => {
                  const rowTotal = Math.max(0, item.qty) * Math.max(0, item.unitPrice);
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          list="quote-common-problems"
                          value={item.label}
                          onChange={(e) => updateLine(item.id, { label: e.target.value })}
                          placeholder="যেমন: Display Change / Charging IC"
                          className="ledger-input w-full text-xs py-1 no-print"
                        />
                        <span className="hidden print:inline font-medium text-[#111827]">
                          {item.label}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) =>
                            updateLine(item.id, {
                              qty: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="ledger-input w-14 text-center text-xs py-1 num no-print"
                        />
                        <span className="hidden print:inline num">{item.qty}</span>
                      </td>
                      <td className="px-2 py-2 text-right no-print">
                        <input
                          type="number"
                          min={0}
                          value={item.unitBuyCost}
                          onChange={(e) =>
                            updateLine(item.id, {
                              unitBuyCost: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="ledger-input w-24 text-right text-xs py-1 num bg-[#fffbeb] border-[#fde68a]"
                        />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateLine(item.id, {
                              unitPrice: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="ledger-input w-24 text-right text-xs py-1 num no-print"
                        />
                        <span className="hidden print:inline num">
                          {formatBDT(item.unitPrice)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right num font-bold text-[#111827]">
                        {formatBDT(rowTotal)}
                      </td>
                      <td className="px-2 py-2 text-center no-print">
                        <button
                          type="button"
                          onClick={() => removeLine(item.id)}
                          disabled={items.length <= 1}
                          className="p-1 text-[#b91c1c] hover:bg-[#fef2f2] rounded-[4px] disabled:opacity-30 cursor-pointer"
                          aria-label="লাইন মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <datalist id="quote-common-problems">
              {COMMON_PROBLEMS.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          {/* Terms & Discount */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 no-print">
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                সম্ভাব্য সময়
              </label>
              <input
                type="text"
                value={estimatedTime}
                onChange={(e) => setEstimatedTime(e.target.value)}
                list="quote-time-presets"
                className="ledger-input w-full text-xs py-1.5"
              />
              <datalist id="quote-time-presets">
                {DEFAULT_TIME_PRESETS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                ওয়ারেন্টি
              </label>
              <select
                value={warrantyDays}
                onChange={(e) =>
                  setWarrantyDays(Number(e.target.value) as WarrantyDays)
                }
                className="ledger-input w-full text-xs py-1.5"
              >
                {WARRANTY_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d === 0 ? "ওয়ারেন্টি নেই" : `${d} দিন`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                কোটেশন মেয়াদ (দিন)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={validDays}
                onChange={(e) =>
                  setValidDays(Math.max(1, Number(e.target.value) || 3))
                }
                className="ledger-input w-full text-xs py-1.5 num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                ডিসকাউন্ট (৳)
              </label>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) =>
                  setDiscount(Math.max(0, Number(e.target.value) || 0))
                }
                className="ledger-input w-full text-xs py-1.5 num"
              />
            </div>
          </div>

          <div className="no-print">
            <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
              অতিরিক্ত নোট (কাস্টমারের জন্য)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="যেমন: অরিজিনাল সার্ভিস প্যাক ডিসপ্লে / ডেড ফোনের ক্ষেত্রে চেক করে কনফার্ম করা হবে"
              className="ledger-input w-full text-xs py-1.5"
            />
          </div>

          {/* Summary Strip: Owner Margin Preview (no-print) + Customer Total */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] p-3 text-xs space-y-1 no-print">
              <div className="font-bold text-[#b45309] text-[11px]">
                মালিকের গোপন লাভের হিসাব (কাস্টমারকে দেখানো হবে না)
              </div>
              <div className="flex justify-between">
                <span className="text-[#4b5563]">মোট পার্টস কেনা খরচ:</span>
                <span className="num font-semibold text-[#111827]">
                  {formatBDT(calc.totalPartsCost)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4b5563]">সম্ভাব্য নিট লাভ:</span>
                <span
                  className={`num font-bold ${
                    calc.estimatedNetProfit >= 0
                      ? "text-[#15803d]"
                      : "text-[#b91c1c]"
                  }`}
                >
                  {formatBDT(calc.estimatedNetProfit)} ({calc.profitMarginPct}%)
                </span>
              </div>
            </div>

            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 text-xs space-y-1">
              <div className="flex justify-between text-[#4b5563]">
                <span>সাবটোটাল:</span>
                <span className="num font-medium">{formatBDT(calc.subtotal)}</span>
              </div>
              {calc.discount > 0 && (
                <div className="flex justify-between text-[#b91c1c]">
                  <span>ডিসকাউন্ট:</span>
                  <span className="num font-medium">
                    -{formatBDT(calc.discount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-[#d1d5db] text-sm font-bold text-[#0f766e]">
                <span>সর্বমোট সম্ভাব্য বিল:</span>
                <span className="num">{formatBDT(calc.grandTotal)}</span>
              </div>
              <div className="hidden print:block pt-2 text-[11px] text-[#4b5563]">
                সম্ভাব্য সময়: {estimatedTime || "আলোচনা সাপেক্ষে"} · ওয়ারেন্টি:{" "}
                {warrantyDays > 0 ? `${warrantyDays} দিন` : "নেই"}
                {notes ? ` · নোট: ${notes}` : ""}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2 no-print">
          <span className="text-[11px] text-[#6b7280]">
            কোটেশন প্রিন্ট বা WhatsApp করলে কেনা খরচ ও লাভের অংশ স্বয়ংক্রিয়ভাবে গোপন থাকবে।
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#15803d]" />
                  কপি হয়েছে
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  কপি টেক্সট
                </>
              )}
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#dcfce7]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp পাঠান
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="ledger-btn-primary py-1.5 px-3 text-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              প্রিন্ট কোটেশন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

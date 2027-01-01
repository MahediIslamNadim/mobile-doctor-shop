"use client";

import { PrintPortal } from "./PrintPortal";
import React, { useMemo, useState } from "react";
import {
  Check,
  ClipboardCopy,
  MessageCircle,
  Printer,
  ShoppingCart,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildRestockWhatsAppUrl,
  computeRestockOrder,
  formatRestockOrderMessage,
} from "@/lib/restockOrder";
import { PART_CATEGORY_LABELS } from "@/lib/types";

interface RestockOrderModalProps {
  open: boolean;
  onClose: () => void;
}

export function RestockOrderModal({ open, onClose }: RestockOrderModalProps) {
  const { inventoryParts, settings, showToast } = useLedger();
  const [customQty, setCustomQty] = useState<Record<string, number>>({});
  const [supplierName, setSupplierName] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [copied, setCopied] = useState(false);

  const dateKey = todayDateKey();

  const order = useMemo(
    () => computeRestockOrder(inventoryParts, customQty),
    [inventoryParts, customQty]
  );

  if (!open) return null;

  const waUrl = buildRestockWhatsAppUrl(
    order,
    settings.shop_name,
    dateKey,
    supplierPhone,
    supplierName
  );

  const handleCopyList = async () => {
    const text = formatRestockOrderMessage(
      order,
      settings.shop_name,
      dateKey,
      supplierName
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast("রিস্টক অর্ডার লিস্ট কপি হয়েছে।");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("কপি করা যায়নি — প্রিন্ট বা WhatsApp ব্যবহার করুন।", "error");
    }
  };

  const handleQtyChange = (partId: string, nextVal: number) => {
    setCustomQty((prev) => ({
      ...prev,
      [partId]: Math.max(0, Math.floor(nextVal)),
    }));
  };

  return (
    <PrintPortal>
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="পার্টস রিস্টক অর্ডার লিস্ট"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-4xl my-2 print:border-0 print:rounded-none print:max-w-none print:my-0">
        {/* Header (hidden on print) */}
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#0f766e]" />
            <h2 className="text-sm font-bold text-[#111827]">
              পার্টস রিস্টক অর্ডার লিস্ট (Wholesale Restock Sheet)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyList}
              disabled={order.totalItemsCount === 0}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs disabled:opacity-50"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#15803d]" />
              ) : (
                <ClipboardCopy className="w-3.5 h-3.5" />
              )}
              {copied ? "কপি হয়েছে" : "লিস্ট কপি"}
            </button>

            {order.totalItemsCount > 0 && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#dcfce7]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp অর্ডার
              </a>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              disabled={order.totalItemsCount === 0}
              className="ledger-btn-primary py-1.5 px-2.5 text-xs disabled:opacity-50"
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

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 text-xs text-[#111827]">
          {/* Print Header */}
          <div className="border-b border-[#d1d5db] pb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#111827]">
                {settings.shop_name} — পার্টস বাজার / রিস্টক অর্ডার
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                {settings.shop_location} · {settings.shop_phone}
                {supplierName.trim() ? ` · সাপ্লায়ার: ${supplierName.trim()}` : ""}
              </p>
            </div>
            <div className="text-right num">
              <div className="font-bold text-[#0f766e]">তারিখ: {dateKey}</div>
              <div className="text-[11px] text-[#4b5563]">
                আইটেম: {order.totalItemsCount}টি · মোট পিস: {order.totalUnitsToOrder}টি
              </div>
            </div>
          </div>

          {/* Optional Supplier Inputs (hidden on print) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#f9fafb] border border-[#d1d5db] rounded-[4px] p-3 no-print">
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                সাপ্লায়ার / মার্কেটের নাম (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="যেমন: মোতালেব প্লাজা / সিলেট হোলসেল"
                className="ledger-input text-xs py-1.5 bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4b5563] mb-1">
                সাপ্লায়ার WhatsApp নম্বর (ঐচ্ছিক)
              </label>
              <input
                type="tel"
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="যেমন: 017XXXXXXXX (ফাঁকা রাখলে WhatsApp থেকে বাছবেন)"
                className="ledger-input text-xs py-1.5 num bg-white"
              />
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-3 border border-[#d1d5db] rounded-[4px] overflow-hidden">
            <div className="p-3 border-r border-[#d1d5db]">
              <div className="text-[11px] text-[#4b5563]">অর্ডার আইটেম</div>
              <div className="num text-base font-bold text-[#111827] mt-0.5">
                {order.totalItemsCount}টি{" "}
                <span className="text-[11px] font-normal text-[#b91c1c]">
                  (শেষ {order.outOfStockCount})
                </span>
              </div>
            </div>
            <div className="p-3 border-r border-[#d1d5db]">
              <div className="text-[11px] text-[#4b5563]">মোট অর্ডার পরিমাণ</div>
              <div className="num text-base font-bold text-[#0f766e] mt-0.5">
                {order.totalUnitsToOrder} পিস
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[#4b5563]">আনুমানিক বাজার বাজেট</div>
              <div className="num text-base font-bold text-[#b45309] mt-0.5">
                {formatBDT(order.totalEstimatedBudget)}
              </div>
            </div>
          </div>

          {/* Restock Table */}
          {order.items.length === 0 ? (
            <div className="border border-[#bbf7d0] bg-[#f0fdf4] rounded-[4px] p-5 text-center text-[#15803d] font-medium">
              সব পার্টসের পর্যাপ্ত স্টক আছে — এখন কোনো লো-স্টক আইটেম নেই।
            </div>
          ) : (
            <div className="border border-[#d1d5db] rounded-[4px] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                    <th className="px-3 py-2 font-semibold">#</th>
                    <th className="px-3 py-2 font-semibold">পার্টস ও মডেল</th>
                    <th className="px-3 py-2 font-semibold text-center">বর্তমান স্টক</th>
                    <th className="px-3 py-2 font-semibold text-center">অর্ডার পিস</th>
                    <th className="px-3 py-2 font-semibold text-right">দর (পিস)</th>
                    <th className="px-3 py-2 font-semibold text-right">মোট আনুমানিক</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {order.items.map((item, idx) => (
                    <tr
                      key={item.part.id}
                      className={item.orderQty === 0 ? "opacity-45" : ""}
                    >
                      <td className="px-3 py-2 num text-[#4b5563]">{idx + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[#111827]">
                          {item.part.part_name}
                        </div>
                        <div className="text-[11px] text-[#4b5563]">
                          {item.part.model_compatibility} ·{" "}
                          {PART_CATEGORY_LABELS[item.part.category]}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center num">
                        <span
                          className={`inline-block rounded-[4px] border px-1.5 py-0.5 text-[11px] font-bold ${
                            item.isOut
                              ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                              : "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                          }`}
                        >
                          {item.part.qty_in_stock} / {item.part.low_stock_threshold}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <div className="inline-flex items-center gap-1 no-print">
                          <button
                            type="button"
                            onClick={() =>
                              handleQtyChange(item.part.id, item.orderQty - 1)
                            }
                            className="w-6 h-6 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] font-bold cursor-pointer"
                            aria-label="কমান"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={item.orderQty}
                            onChange={(e) =>
                              handleQtyChange(
                                item.part.id,
                                Number(e.target.value) || 0
                              )
                            }
                            className="ledger-input w-14 py-0.5 px-1.5 text-center num text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleQtyChange(item.part.id, item.orderQty + 1)
                            }
                            className="w-6 h-6 rounded-[4px] border border-[#d1d5db] bg-white hover:bg-[#f3f4f6] font-bold cursor-pointer"
                            aria-label="বাড়ান"
                          >
                            +
                          </button>
                        </div>
                        <span className="hidden print:inline num font-bold">
                          {item.orderQty} পিস
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right num text-[#4b5563]">
                        {formatBDT(item.part.unit_buy_price)}
                      </td>
                      <td className="px-3 py-2 text-right num font-bold text-[#111827]">
                        {formatBDT(item.estimatedLineCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#d1d5db] bg-[#f9fafb] font-bold">
                    <td colSpan={3} className="px-3 py-2 text-right">
                      সর্বমোট অর্ডার:
                    </td>
                    <td className="px-3 py-2 text-center num text-[#0f766e]">
                      {order.totalUnitsToOrder} পিস
                    </td>
                    <td className="px-3 py-2" />
                    <td className="px-3 py-2 text-right num text-[#b45309]">
                      {formatBDT(order.totalEstimatedBudget)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
    </PrintPortal>
  );
}

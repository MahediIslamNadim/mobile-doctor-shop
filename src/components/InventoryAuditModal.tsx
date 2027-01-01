"use client";

import { PrintPortal } from "./PrintPortal";
import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildStockTakeCsv,
  computeStockTakeReport,
} from "@/lib/inventoryAudit";
import {
  PART_CATEGORIES,
  PART_CATEGORY_LABELS,
  PartCategory,
} from "@/lib/types";

interface InventoryAuditModalProps {
  open: boolean;
  onClose: () => void;
}

export function InventoryAuditModal({
  open,
  onClose,
}: InventoryAuditModalProps) {
  const { inventoryParts, adjustInventoryStock, settings, showToast } =
    useLedger();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<PartCategory | "ALL">(
    "ALL"
  );
  const [onlyVariances, setOnlyVariances] = useState(false);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (open) {
      setQuery("");
      setCategoryFilter("ALL");
      setOnlyVariances(false);
      setCounts({});
      setApplying(false);
    }
  }, [open]);

  const parsedCounts = useMemo(() => {
    const map: Record<string, number | null> = {};
    for (const [id, raw] of Object.entries(counts)) {
      if (raw.trim() === "") {
        map[id] = null;
      } else {
        const n = Number(raw);
        map[id] = Number.isFinite(n) ? n : null;
      }
    }
    return map;
  }, [counts]);

  const report = useMemo(
    () => computeStockTakeReport(inventoryParts, parsedCounts),
    [inventoryParts, parsedCounts]
  );

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return report.rows.filter((row) => {
      if (categoryFilter !== "ALL" && row.part.category !== categoryFilter) {
        return false;
      }
      if (onlyVariances && row.delta === 0) {
        return false;
      }
      if (!q) return true;
      return (
        row.part.part_name.toLowerCase().includes(q) ||
        row.part.model_compatibility.toLowerCase().includes(q) ||
        row.part.id.toLowerCase().includes(q)
      );
    });
  }, [report.rows, query, categoryFilter, onlyVariances]);

  if (!open) return null;

  const handlePrefillSystemCounts = () => {
    const next: Record<string, string> = {};
    for (const part of inventoryParts) {
      next[part.id] = String(part.qty_in_stock);
    }
    setCounts(next);
    showToast("সকল পার্টস সিস্টেম স্টক অনুযায়ী পূরণ করা হয়েছে — এখন শুধু পার্থক্যগুলো বদলান");
  };

  const handleClearCounts = () => {
    setCounts({});
  };

  const handleExportCsv = () => {
    const csv = buildStockTakeCsv(report);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mobile-doctor-stock-take-${todayDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyAdjustments = async () => {
    if (applying || report.changedRows.length === 0) return;
    setApplying(true);
    try {
      for (const row of report.changedRows) {
        await adjustInventoryStock(row.part.id, row.delta, false);
      }
      showToast(
        `${report.changedRows.length}টি পার্টসের স্টক ফিজিক্যাল গণনা অনুযায়ী সমন্বয় হয়েছে`
      );
      setCounts({});
      onClose();
    } catch {
      showToast("স্টক সমন্বয় করা যায়নি", "error");
    } finally {
      setApplying(false);
    }
  };

  return (
    <PrintPortal>
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center p-2 sm:p-5 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inventory-audit-modal-title"
      id="inventory-audit-modal"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl my-auto overflow-hidden print:border-0 print:rounded-none print:max-w-none">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardCheck className="w-4 h-4 text-[#0f766e] shrink-0" />
            <div className="min-w-0">
              <h2
                id="inventory-audit-modal-title"
                className="text-sm font-bold text-[#111827] truncate"
              >
                ফিজিক্যাল স্টক-টেক ও ঘাটতি অডিট (Stock-Take Reconciliation)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                শেলফে বাস্তবে থাকা পার্টস গুনে ইনপুট দিন — ঘাটতি/উদ্বৃত্তের আর্থিক মূল্য দেখে ১-ক্লিকে স্টক মিলান
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
            aria-label="বন্ধ করুন"
            id="inventory-audit-close-btn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Print-only shop header */}
        <div className="hidden print:block px-4 pt-3 pb-2 border-b-2 border-[#111827]">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-base font-extrabold text-[#111827]">
                {settings.shop_name}
              </h3>
              <p className="text-xs text-[#4b5563]">{settings.shop_location}</p>
            </div>
            <div className="text-right">
              <div className="text-xs font-bold uppercase border border-[#111827] px-2 py-0.5 inline-block">
                ফিজিক্যাল স্টক-টেক অডিট শিট
              </div>
              <div className="num text-[11px] text-[#4b5563] mt-0.5">
                তারিখ: {todayDateKey()} · মোট আইটেম: {report.totalParts}টি
              </div>
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#d1d5db] bg-white text-xs">
          <div className="p-3 border-b sm:border-b-0 border-r border-[#e5e7eb]">
            <div className="text-[11px] text-[#4b5563]">গণনাকৃত আইটেম</div>
            <div className="num text-base font-bold text-[#111827] mt-0.5">
              {report.countedCount} / {report.totalParts}টি
            </div>
            <div className="num text-[10px] text-[#4b5563]">
              সঠিক: {report.matchedCount} · পার্থক্য: {report.changedCount}
            </div>
          </div>

          <div className="p-3 border-b sm:border-b-0 sm:border-r border-[#e5e7eb]">
            <div className="text-[11px] text-[#4b5563]">স্টক ঘাটতি (Shortage)</div>
            <div
              className={`num text-base font-bold mt-0.5 ${
                report.totalShortageValue > 0
                  ? "text-[#b91c1c]"
                  : "text-[#15803d]"
              }`}
            >
              -{formatBDT(report.totalShortageValue)}
            </div>
            <div className="num text-[10px] text-[#4b5563]">
              {report.shortageCount}টি পার্টস ({report.totalShortageUnits} পিস কম)
            </div>
          </div>

          <div className="p-3 border-r border-[#e5e7eb]">
            <div className="text-[11px] text-[#4b5563]">স্টক উদ্বৃত্ত (Surplus)</div>
            <div className="num text-base font-bold text-[#0f766e] mt-0.5">
              +{formatBDT(report.totalSurplusValue)}
            </div>
            <div className="num text-[10px] text-[#4b5563]">
              {report.surplusCount}টি পার্টস ({report.totalSurplusUnits} পিস বেশি)
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">নিট স্টক পার্থক্য</div>
            <div
              className={`num text-base font-bold mt-0.5 ${
                report.netVarianceValue < 0
                  ? "text-[#b91c1c]"
                  : report.netVarianceValue > 0
                  ? "text-[#15803d]"
                  : "text-[#111827]"
              }`}
            >
              {report.netVarianceValue > 0 ? "+" : ""}
              {formatBDT(report.netVarianceValue)}
            </div>
            <div className="text-[10px] text-[#4b5563]">
              ক্রয়মূল্যের ভিত্তিতে হিসাব
            </div>
          </div>
        </div>

        {/* Filter & Quick Tools Bar */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2 text-xs no-print">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="পার্টস বা মডেল খুঁজুন..."
                className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-[#d1d5db] rounded-[4px] text-[#111827] focus:outline-none focus:border-[#0f766e]"
                id="stock-take-search-input"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as PartCategory | "ALL")
              }
              className="ledger-select py-1 text-xs"
            >
              <option value="ALL">সব ক্যাটাগরি</option>
              {PART_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {PART_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 px-2 py-1 border border-[#d1d5db] rounded-[4px] bg-white cursor-pointer">
              <input
                type="checkbox"
                checked={onlyVariances}
                onChange={(e) => setOnlyVariances(e.target.checked)}
                className="accent-[#0f766e]"
              />
              <span className="font-medium text-[#111827]">শুধু পার্থক্য</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrefillSystemCounts}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px]"
              id="stock-take-prefill-btn"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e]" />
              সব সিস্টেম অনুযায়ী মিলান
            </button>
            <button
              type="button"
              onClick={handleClearCounts}
              className="ledger-btn-secondary py-1 px-2 text-[11px]"
              title="গণনা রিসেট করুন"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px]"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px]"
            >
              <Printer className="w-3.5 h-3.5" />
              প্রিন্ট শিট
            </button>
          </div>
        </div>

        {/* Stock-Take Table */}
        <div className="max-h-[55vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151] print:static">
              <tr>
                <th className="py-2 px-3">পার্টস ও মডেল</th>
                <th className="py-2 px-2 text-right">ক্রয়মূল্য</th>
                <th className="py-2 px-2 text-right">সিস্টেম স্টক</th>
                <th className="py-2 px-2 text-center w-28">বাস্তব গণনা</th>
                <th className="py-2 px-2 text-right">পার্থক্য (Qty)</th>
                <th className="py-2 px-3 text-right">আর্থিক প্রভাব</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-xs text-[#6b7280]"
                  >
                    কোনো পার্টস পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.part.id}
                    className={
                      row.status === "SHORTAGE"
                        ? "bg-[#fef2f2]/60"
                        : row.status === "SURPLUS"
                        ? "bg-[#f0fdfa]/60"
                        : "hover:bg-[#f9fafb]"
                    }
                  >
                    <td className="py-2 px-3">
                      <div className="font-semibold text-[#111827]">
                        {row.part.part_name}
                      </div>
                      <div className="text-[10px] text-[#4b5563]">
                        {PART_CATEGORY_LABELS[row.part.category]}
                        {row.part.model_compatibility
                          ? ` · ${row.part.model_compatibility}`
                          : ""}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right num text-[#4b5563] whitespace-nowrap">
                      {formatBDT(row.part.unit_buy_price)}
                    </td>
                    <td className="py-2 px-2 text-right num font-bold text-[#111827] whitespace-nowrap">
                      {row.systemQty}টি
                    </td>
                    <td className="py-2 px-2 text-center">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={counts[row.part.id] ?? ""}
                        onChange={(e) =>
                          setCounts((prev) => ({
                            ...prev,
                            [row.part.id]: e.target.value,
                          }))
                        }
                        placeholder="—"
                        className="w-20 text-center py-1 px-1.5 text-xs font-bold num bg-white border border-[#d1d5db] rounded-[4px] focus:outline-none focus:border-[#0f766e] print:border-b print:border-0 print:rounded-none"
                        aria-label={`${row.part.part_name} বাস্তব স্টক`}
                      />
                    </td>
                    <td className="py-2 px-2 text-right num font-bold whitespace-nowrap">
                      {row.status === "UNCOUNTED" ? (
                        <span className="text-[#9ca3af] font-normal">অগণিত</span>
                      ) : row.status === "MATCH" ? (
                        <span className="text-[#15803d]">সঠিক (0)</span>
                      ) : row.status === "SHORTAGE" ? (
                        <span className="text-[#b91c1c]">{row.delta}টি</span>
                      ) : (
                        <span className="text-[#0f766e]">+{row.delta}টি</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right num font-bold whitespace-nowrap">
                      {row.status === "UNCOUNTED" || row.status === "MATCH" ? (
                        <span className="text-[#6b7280] font-normal">৳0</span>
                      ) : row.varianceValue < 0 ? (
                        <span className="text-[#b91c1c]">
                          -{formatBDT(Math.abs(row.varianceValue))}
                        </span>
                      ) : (
                        <span className="text-[#0f766e]">
                          +{formatBDT(row.varianceValue)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Action Bar */}
        <div className="px-4 py-3 border-t border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2 text-xs no-print">
          <div className="text-[#4b5563]">
            স্টক সমন্বয়ে ক্যাশবুকে নতুন কোনো খরচ যোগ হবে না — শুধু ইনভেন্টরি সংখ্যা আপডেট হবে।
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
              disabled={applying || report.changedCount === 0}
              onClick={() => void handleApplyAdjustments()}
              className="ledger-btn-primary py-1.5 px-3.5 text-xs disabled:opacity-50"
              id="stock-take-apply-btn"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              {applying
                ? "সমন্বয় হচ্ছে..."
                : `পার্থক্য সমন্বয় করুন (${report.changedCount}টি)`}
            </button>
          </div>
        </div>
      </div>
    </div>
    </PrintPortal>
  );
}

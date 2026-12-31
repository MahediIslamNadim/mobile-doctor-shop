"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildPriceWatchCsv,
  computePriceWatchSummary,
  createPriceQuote,
  deletePriceQuote,
  filterPriceQuotes,
  getPriceDelta,
  loadPriceQuotes,
  PRICE_WATCH_CATEGORIES,
  PRICE_WATCH_GRADES,
  PriceQuoteEntry,
  PriceWatchCategory,
  PriceWatchGrade,
  savePriceQuotes,
  updateQuotePrice,
} from "@/lib/partsPriceWatch";

interface PartsPriceWatchModalProps {
  open: boolean;
  onClose: () => void;
}

export function PartsPriceWatchModal({
  open,
  onClose,
}: PartsPriceWatchModalProps) {
  const { showToast } = useLedger();

  const [quotes, setQuotes] = useState<PriceQuoteEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    PriceWatchCategory | "ALL"
  >("ALL");

  // Add form state
  const [partName, setPartName] = useState("");
  const [category, setCategory] = useState<PriceWatchCategory>("Display");
  const [modelCompatibility, setModelCompatibility] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [qualityGrade, setQualityGrade] =
    useState<PriceWatchGrade>("Original");
  const [notes, setNotes] = useState("");

  // Inline price update state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPrice, setEditingPrice] = useState("");

  useEffect(() => {
    if (open) {
      setQuotes(loadPriceQuotes());
    }
  }, [open]);

  const summary = useMemo(() => computePriceWatchSummary(quotes), [quotes]);

  const filteredQuotes = useMemo(
    () =>
      filterPriceQuotes(quotes, {
        query: searchQuery,
        category: categoryFilter,
      }),
    [quotes, searchQuery, categoryFilter]
  );

  if (!open) return null;

  const persist = (next: PriceQuoteEntry[]) => {
    setQuotes(next);
    savePriceQuotes(next);
  };

  const handleAddQuote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrice = Math.round(Number(unitPrice) || 0);
    if (!partName.trim() || !supplierName.trim() || cleanPrice <= 0) {
      showToast("পার্টসের নাম, সাপ্লায়ার ও সঠিক রেট (৳) লিখুন।");
      return;
    }

    const next = createPriceQuote(quotes, {
      partName,
      category,
      modelCompatibility: modelCompatibility || "Universal",
      supplierName,
      unitPrice: cleanPrice,
      qualityGrade,
      updatedDate: todayDateKey(),
      notes,
    });
    persist(next);
    setPartName("");
    setModelCompatibility("");
    setUnitPrice("");
    setNotes("");
    showToast(`নতুন হোলসেল রেট যুক্ত হয়েছে: ${supplierName.trim()}`);
  };

  const handleSaveInlinePrice = (id: string) => {
    const cleanPrice = Math.round(Number(editingPrice) || 0);
    if (cleanPrice <= 0) {
      showToast("সঠিক নতুন রেট (৳) লিখুন।");
      return;
    }
    const next = updateQuotePrice(quotes, id, cleanPrice, todayDateKey());
    persist(next);
    setEditingId(null);
    setEditingPrice("");
    showToast("পার্টস রেট আপডেট হয়েছে (আগের রেটের সাথে তুলনা সংরক্ষিত)।");
  };

  const handleDelete = (id: string) => {
    persist(deletePriceQuote(quotes, id));
    showToast("রেট এন্ট্রি মুছে ফেলা হয়েছে।");
  };

  const handleExportCsv = () => {
    const csv = buildPriceWatchCsv(filteredQuotes);
    const filename = `mobile-doctor-parts-rates-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`হোলসেল রেট শিট CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="হোলসেল পার্টস রেট ওয়াচ ও সাপ্লায়ার তুলনা"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-[#f9fafb] border-b border-[#d1d5db] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-sm font-bold text-[#111827]">
                হোলসেল পার্টস রেট ওয়াচ ও সাপ্লায়ার তুলনা (Parts Price Watch)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                গুলিস্তান/মোতালেব প্লাজা বা লোকাল সাপ্লায়ারদের বর্তমান রেট, দাম ওঠানামা ও সেরা রেট তুলনা
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredQuotes.length === 0}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px] disabled:opacity-50"
              id="export-price-watch-csv-btn"
            >
              <Download className="w-3.5 h-3.5 text-[#0f766e]" />
              CSV
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#e5e7eb] border-b border-[#d1d5db] bg-white">
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মোট সংরক্ষিত রেট</div>
            <div className="num text-base font-bold text-[#111827] mt-0.5">
              {summary.totalQuotes}টি
            </div>
            <div className="text-[10px] text-[#6b7280] num">
              {summary.uniquePartsCount}টি ভিন্ন পার্টস/মডেল
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">তুলনায় ইউনিট সাশ্রয়</div>
            <div className="num text-base font-bold text-[#0f766e] mt-0.5">
              {formatBDT(summary.totalPotentialUnitSavings)}
            </div>
            <div className="text-[10px] text-[#6b7280]">
              সেরা বনাম সর্বোচ্চ সাপ্লায়ার রেট
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">দাম কমেছে (Drops)</div>
            <div className="num text-base font-bold text-[#15803d] mt-0.5">
              {summary.priceDropCount}টি
            </div>
            <div className="text-[10px] text-[#6b7280]">
              আগের রেটের চেয়ে কম
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">দাম বেড়েছে (Hikes)</div>
            <div className="num text-base font-bold text-[#b91c1c] mt-0.5">
              {summary.priceHikeCount}টি
            </div>
            <div className="text-[10px] text-[#6b7280]">
              আগের রেটের চেয়ে বেশি
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Quick Add Form */}
          <form
            onSubmit={handleAddQuote}
            className="bg-[#f9fafb] border border-[#d1d5db] rounded-[6px] p-3 space-y-2.5"
          >
            <div className="text-xs font-bold text-[#111827]">
              নতুন সাপ্লায়ার রেট যুক্ত করুন
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="text"
                value={partName}
                onChange={(e) => setPartName(e.target.value)}
                placeholder="পার্টসের নাম (যেমন: OLED Display)"
                className="ledger-input text-xs py-1.5"
                required
              />
              <input
                type="text"
                value={modelCompatibility}
                onChange={(e) => setModelCompatibility(e.target.value)}
                placeholder="মডেল (যেমন: Redmi Note 11)"
                className="ledger-input text-xs py-1.5"
              />
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="সাপ্লায়ার / দোকান (যেমন: মোতালেব)"
                className="ledger-input text-xs py-1.5"
                required
              />
              <input
                type="number"
                min={1}
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="হোলসেল রেট (৳)"
                className="ledger-input text-xs py-1.5 num"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <select
                aria-label="ক্যাটাগরি"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as PriceWatchCategory)
                }
                className="ledger-input text-xs py-1.5 sm:col-span-3"
              >
                {PRICE_WATCH_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="কোয়ালিটি গ্রেড"
                value={qualityGrade}
                onChange={(e) =>
                  setQualityGrade(e.target.value as PriceWatchGrade)
                }
                className="ledger-input text-xs py-1.5 sm:col-span-3"
              >
                {PRICE_WATCH_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="নোট (ওয়ারেন্টি / ন্যূনতম পিস)"
                className="ledger-input text-xs py-1.5 sm:col-span-4"
              />
              <button
                type="submit"
                className="ledger-btn-primary py-1.5 px-3 text-xs sm:col-span-2 justify-center"
                id="add-price-watch-btn"
              >
                <Plus className="w-3.5 h-3.5" />
                যুক্ত করুন
              </button>
            </div>
          </form>

          {/* Search & Category Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="পার্টস, মডেল বা সাপ্লায়ার খুঁজুন..."
                className="ledger-input pl-8 py-1.5 text-xs w-full"
              />
            </div>
            <select
              aria-label="ক্যাটাগরি ফিল্টার"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(
                  e.target.value as PriceWatchCategory | "ALL"
                )
              }
              className="ledger-input py-1.5 text-xs min-w-[150px]"
            >
              <option value="ALL">সব ক্যাটাগরি</option>
              {PRICE_WATCH_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Quotes Table */}
          <div className="border border-[#d1d5db] rounded-[6px] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                  <th className="py-2 px-3">পার্টস ও মডেল</th>
                  <th className="py-2 px-2">সাপ্লায়ার ও গ্রেড</th>
                  <th className="py-2 px-2 text-right">বর্তমান রেট</th>
                  <th className="py-2 px-2 text-right">পরিবর্তন</th>
                  <th className="py-2 px-2">আপডেট</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filteredQuotes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-[#6b7280]"
                    >
                      এখনো কোনো হোলসেল রেট যুক্ত করা হয়নি। উপরের ফর্ম থেকে প্রথম রেট যোগ করুন।
                    </td>
                  </tr>
                ) : (
                  filteredQuotes.map((item) => {
                    const isBest = summary.bestQuoteIds.has(item.id);
                    const delta = getPriceDelta(item);
                    const isEditing = editingId === item.id;
                    return (
                      <tr
                        key={item.id}
                        className={
                          isBest ? "bg-[#f0fdfa]/60" : "hover:bg-[#f9fafb]"
                        }
                      >
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827] flex items-center gap-1.5 flex-wrap">
                            <span>{item.partName}</span>
                            {isBest && (
                              <span className="px-1.5 py-0.2 rounded-[3px] border border-[#bbf7d0] bg-[#ecfdf5] text-[#15803d] text-[10px] font-bold">
                                সেরা রেট
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#6b7280]">
                            {item.modelCompatibility} · {item.category}
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-medium text-[#111827]">
                            {item.supplierName}
                          </div>
                          <div className="text-[10px] text-[#6b7280]">
                            {item.qualityGrade}
                            {item.notes ? ` · ${item.notes}` : ""}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={editingPrice}
                                onChange={(e) =>
                                  setEditingPrice(e.target.value)
                                }
                                className="ledger-input py-0.5 px-1.5 text-xs w-20 text-right num"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInlinePrice(item.id)}
                                className="px-2 py-0.5 rounded-[3px] bg-[#0f766e] text-white text-[10px] font-semibold cursor-pointer"
                              >
                                সেভ
                              </button>
                            </div>
                          ) : (
                            <div>
                              <span className="font-bold text-[#111827]">
                                {formatBDT(item.unitPrice)}
                              </span>
                              {typeof item.previousPrice === "number" && (
                                <div className="text-[10px] text-[#6b7280] line-through">
                                  {formatBDT(item.previousPrice)}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right num whitespace-nowrap">
                          {delta ? (
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] border text-[10px] font-bold ${
                                delta.diff < 0
                                  ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                                  : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                              }`}
                            >
                              {delta.diff < 0 ? (
                                <ArrowDownRight className="w-3 h-3" />
                              ) : (
                                <ArrowUpRight className="w-3 h-3" />
                              )}
                              {delta.diff > 0 ? "+" : ""}
                              {formatBDT(delta.diff)} ({delta.pct > 0 ? "+" : ""}
                              {delta.pct}%)
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#9ca3af]">—</span>
                          )}
                        </td>
                        <td className="py-2 px-2 num text-[11px] text-[#4b5563] whitespace-nowrap">
                          {item.updatedDate}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingId(null);
                                  setEditingPrice("");
                                } else {
                                  setEditingId(item.id);
                                  setEditingPrice(String(item.unitPrice));
                                }
                              }}
                              className="px-2 py-0.5 rounded-[3px] border border-[#d1d5db] bg-white text-[10px] font-semibold text-[#374151] hover:bg-[#f3f4f6] cursor-pointer"
                            >
                              {isEditing ? "বাতিল" : "রেট আপডেট"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              className="p-1 rounded-[3px] border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer"
                              aria-label="মুছুন"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

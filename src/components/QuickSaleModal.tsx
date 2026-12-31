"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  History,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildQuickSaleCashbookDescription,
  buildQuickSaleReceiptText,
  buildQuickSalesCsv,
  buildQuickSaleWhatsAppUrl,
  computeQuickSaleCartTotals,
  createQuickSaleRecord,
  loadQuickSales,
  QUICK_SALE_PAYMENT_LABELS,
  QuickSaleCartItem,
  QuickSalePaymentMethod,
  QuickSaleRecord,
  saveQuickSales,
  suggestRetailPrice,
  summarizeQuickSales,
} from "@/lib/quickSale";
import {
  InventoryPart,
  PART_CATEGORIES,
  PART_CATEGORY_LABELS,
  PartCategory,
} from "@/lib/types";

interface QuickSaleModalProps {
  open: boolean;
  onClose: () => void;
}

export function QuickSaleModal({ open, onClose }: QuickSaleModalProps) {
  const {
    inventoryParts,
    settings,
    adjustInventoryStock,
    createTransaction,
    showToast,
  } = useLedger();

  const [activeTab, setActiveTab] = useState<"pos" | "history">("pos");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<PartCategory | "ALL">(
    "ALL"
  );
  const [cart, setCart] = useState<QuickSaleCartItem[]>([]);
  const [discountInput, setDiscountInput] = useState("0");
  const [paymentMethod, setPaymentMethod] =
    useState<QuickSalePaymentMethod>("cash");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [records, setRecords] = useState<QuickSaleRecord[]>([]);
  const [lastCompleted, setLastCompleted] = useState<QuickSaleRecord | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState("");

  useEffect(() => {
    if (open) {
      setRecords(loadQuickSales());
    }
  }, [open]);

  const today = todayDateKey();

  const summary = useMemo(
    () => summarizeQuickSales(records, today),
    [records, today]
  );

  const cartTotals = useMemo(
    () => computeQuickSaleCartTotals(cart, Number(discountInput) || 0),
    [cart, discountInput]
  );

  const inStockParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventoryParts
      .filter((p) => p.qty_in_stock > 0)
      .filter((p) =>
        categoryFilter === "ALL" ? true : p.category === categoryFilter
      )
      .filter((p) => {
        if (!q) return true;
        return (
          p.part_name.toLowerCase().includes(q) ||
          p.model_compatibility.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.category === "accessories" && b.category !== "accessories")
          return -1;
        if (b.category === "accessories" && a.category !== "accessories")
          return 1;
        return a.part_name.localeCompare(b.part_name);
      });
  }, [inventoryParts, search, categoryFilter]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.items.some((i) => i.partName.toLowerCase().includes(q))
    );
  }, [records, historySearch]);

  if (!open) return null;

  const handleAddToCart = (part: InventoryPart) => {
    setLastCompleted(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.partId === part.id);
      if (existing) {
        if (existing.qty >= part.qty_in_stock) {
          showToast(
            `${part.part_name} স্টকে সর্বোচ্চ ${part.qty_in_stock} পিস আছে।`,
            "info"
          );
          return prev;
        }
        return prev.map((i) =>
          i.partId === part.id
            ? { ...i, qty: i.qty + 1, maxStock: part.qty_in_stock }
            : i
        );
      }
      return [
        ...prev,
        {
          partId: part.id,
          partName: part.part_name,
          category: part.category,
          unitBuyPrice: part.unit_buy_price,
          unitSellPrice: suggestRetailPrice(part.unit_buy_price, part.category),
          qty: 1,
          maxStock: part.qty_in_stock,
        },
      ];
    });
  };

  const handleUpdateQty = (partId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.partId !== partId) return item;
          const nextQty = Math.min(item.maxStock, item.qty + delta);
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const handleUpdatePrice = (partId: string, raw: string) => {
    const num = Math.max(0, Number(raw) || 0);
    setCart((prev) =>
      prev.map((item) =>
        item.partId === partId ? { ...item, unitSellPrice: num } : item
      )
    );
  };

  const handleRemoveCartItem = (partId: string) => {
    setCart((prev) => prev.filter((item) => item.partId !== partId));
  };

  const handleCompleteSale = async () => {
    if (cart.length === 0 || submitting) return;
    if (cartTotals.netTotal <= 0) {
      showToast("বিক্রয়মূল্য ০ টাকার বেশি হতে হবে।", "error");
      return;
    }

    setSubmitting(true);
    try {
      const saleRecord = createQuickSaleRecord({
        date: today,
        customerName,
        customerPhone,
        paymentMethod,
        items: cart,
        discount: Number(discountInput) || 0,
        notes,
      });

      for (const item of saleRecord.items) {
        await adjustInventoryStock(item.partId, -item.qty, false);
      }

      await createTransaction({
        date: saleRecord.date,
        type: "income",
        category: "accessories",
        amount: saleRecord.netTotal,
        linked_job_id: null,
        description: buildQuickSaleCashbookDescription(saleRecord),
      });

      const updated = [saleRecord, ...records];
      setRecords(updated);
      saveQuickSales(updated);
      setLastCompleted(saleRecord);

      setCart([]);
      setDiscountInput("0");
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      showToast(
        `কাউন্টার সেল ${saleRecord.id} সম্পন্ন — স্টক কমানো ও ক্যাশবুকে ${formatBDT(
          saleRecord.netTotal
        )} যোগ হয়েছে।`
      );
    } catch {
      showToast("কাউন্টার সেল সম্পন্ন করা যায়নি।", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReceipt = async (rec: QuickSaleRecord) => {
    const text = buildQuickSaleReceiptText(
      rec,
      settings.shop_name,
      settings.shop_location,
      settings.shop_phone,
      settings.shop_map_url
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2000);
      showToast("ক্যাশ মেমো টেক্সট কপি হয়েছে।");
    } catch {
      showToast("ক্লিপবোর্ডে কপি করা যায়নি।", "error");
    }
  };

  const handleDeleteHistoryRecord = (id: string) => {
    if (
      !window.confirm(
        "হিস্ট্রি তালিকা থেকে এই মেমোটি মুছবেন? (ক্যাশবুক বা স্টক পরিবর্তন হবে না)"
      )
    ) {
      return;
    }
    const updated = records.filter((r) => r.id !== id);
    setRecords(updated);
    saveQuickSales(updated);
  };

  const handleExportCsv = () => {
    const csv = buildQuickSalesCsv(records);
    triggerFileDownload(
      csv,
      `mobile-doctor-quick-sales-${today}.csv`,
      "text/csv;charset=utf-8"
    );
    showToast("কাউন্টার সেল CSV ডাউনলোড হয়েছে।");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="কুইক অ্যাক্সেসরিজ ও কাউন্টার POS সেল"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShoppingBag className="w-4 h-4 text-[#0f766e] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#111827] truncate">
                কুইক অ্যাক্সেসরিজ ও কাউন্টার POS সেল
              </h2>
              <p className="text-[11px] text-[#4b5563] truncate">
                স্টক থেকে ১-ক্লিক বিক্রি — অটো স্টক কমাবে ও ক্যাশবুকে আয় যোগ করবে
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

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#d1d5db] bg-white text-xs">
          <div className="p-2.5 border-r border-b sm:border-b-0 border-[#e5e7eb]">
            <div className="text-[10px] text-[#4b5563]">আজকের কাউন্টার সেল</div>
            <div className="num text-sm font-bold text-[#111827] mt-0.5">
              {formatBDT(summary.todayRevenue)}{" "}
              <span className="text-[10px] font-normal text-[#4b5563]">
                ({summary.todaySalesCount}টি)
              </span>
            </div>
          </div>
          <div className="p-2.5 sm:border-r border-b sm:border-b-0 border-[#e5e7eb]">
            <div className="text-[10px] text-[#4b5563]">আজকের নিট লাভ</div>
            <div className="num text-sm font-bold text-[#15803d] mt-0.5">
              {formatBDT(summary.todayProfit)}
            </div>
          </div>
          <div className="p-2.5 border-r border-[#e5e7eb]">
            <div className="text-[10px] text-[#4b5563]">মোট কাউন্টার বিক্রি</div>
            <div className="num text-sm font-bold text-[#0f766e] mt-0.5">
              {formatBDT(summary.totalRevenue)}{" "}
              <span className="text-[10px] font-normal text-[#4b5563]">
                ({summary.totalUnitsSold} পিস)
              </span>
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] text-[#4b5563]">গড় প্রফিট মার্জিন</div>
            <div className="num text-sm font-bold text-[#111827] mt-0.5">
              {summary.averageMarginPct.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("pos")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
                activeTab === "pos"
                  ? "border-[#0f766e] text-[#0f766e]"
                  : "border-transparent text-[#4b5563] hover:text-[#111827]"
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              নতুন কাউন্টার সেল
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
                activeTab === "history"
                  ? "border-[#0f766e] text-[#0f766e]"
                  : "border-transparent text-[#4b5563] hover:text-[#111827]"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              বিক্রি হিস্ট্রি ({records.length})
            </button>
          </div>
          {activeTab === "history" && records.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="ledger-btn-secondary py-1 px-2 text-[11px]"
            >
              <Download className="w-3 h-3" />
              CSV এক্সপোর্ট
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === "pos" ? (
            <div className="space-y-3">
              {lastCompleted && (
                <div className="border border-[#bbf7d0] bg-[#f0fdf4] rounded-[4px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-[#15803d] font-semibold">
                    সর্বশেষ মেমো <span className="font-mono">{lastCompleted.id}</span>{" "}
                    সম্পন্ন — মোট {formatBDT(lastCompleted.netTotal)} (লাভ{" "}
                    {formatBDT(lastCompleted.netProfit)})
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyReceipt(lastCompleted)}
                      className="ledger-btn-secondary py-1 px-2 text-[11px]"
                    >
                      {copiedId === lastCompleted.id ? (
                        <Check className="w-3 h-3 text-[#15803d]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      মেমো কপি
                    </button>
                    <a
                      href={buildQuickSaleWhatsAppUrl(
                        lastCompleted,
                        settings.shop_name,
                        settings.shop_location,
                        settings.shop_phone,
                        settings.shop_map_url
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ledger-btn-primary py-1 px-2 text-[11px]"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp মেমো
                    </a>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: Stock Picker */}
                <div className="lg:col-span-6 border border-[#d1d5db] rounded-[4px] overflow-hidden flex flex-col">
                  <div className="border-b border-[#d1d5db] bg-[#f9fafb] p-2.5 space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        className="ledger-input pl-8 text-xs"
                        placeholder="স্টক আইটেম খুঁজুন (গ্লাস, চার্জার, ব্যাটারি, মডেল)..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setCategoryFilter("ALL")}
                        className={`px-2 py-0.5 rounded-[3px] border text-[10px] font-semibold cursor-pointer ${
                          categoryFilter === "ALL"
                            ? "bg-[#0f766e] text-white border-[#0f766e]"
                            : "bg-white text-[#4b5563] border-[#d1d5db]"
                        }`}
                      >
                        সব স্টক
                      </button>
                      {PART_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`px-2 py-0.5 rounded-[3px] border text-[10px] font-semibold cursor-pointer ${
                            categoryFilter === cat
                              ? "bg-[#0f766e] text-white border-[#0f766e]"
                              : "bg-white text-[#4b5563] border-[#d1d5db]"
                          }`}
                        >
                          {PART_CATEGORY_LABELS[cat].split(" ")[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="divide-y divide-[#e5e7eb] max-h-[360px] overflow-y-auto ledger-scroll">
                    {inStockParts.length === 0 ? (
                      <div className="p-4 text-xs text-[#4b5563] text-center">
                        বিক্রিযোগ্য কোনো স্টক পাওয়া যায়নি।
                      </div>
                    ) : (
                      inStockParts.map((part) => {
                        const suggested = suggestRetailPrice(
                          part.unit_buy_price,
                          part.category
                        );
                        const inCart = cart.find((c) => c.partId === part.id);
                        return (
                          <div
                            key={part.id}
                            className="p-2.5 flex items-center justify-between gap-2 hover:bg-[#f9fafb] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#111827] truncate">
                                {part.part_name}
                              </div>
                              <div className="text-[11px] text-[#4b5563] num truncate">
                                স্টক: <strong>{part.qty_in_stock}</strong> · কেনা:{" "}
                                {formatBDT(part.unit_buy_price)} · প্রস্তাবিত:{" "}
                                <span className="text-[#0f766e] font-semibold">
                                  {formatBDT(suggested)}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddToCart(part)}
                              className="ledger-btn-secondary py-1 px-2 text-[11px] shrink-0"
                            >
                              <Plus className="w-3 h-3 text-[#0f766e]" />
                              {inCart ? `যোগ (${inCart.qty})` : "যোগ"}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Right: Checkout Cart */}
                <div className="lg:col-span-6 border border-[#d1d5db] rounded-[4px] overflow-hidden flex flex-col">
                  <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-3 py-2 flex items-center justify-between text-xs">
                    <span className="font-bold text-[#111827]">
                      বিক্রি কার্ট ({cartTotals.totalUnits} পিস)
                    </span>
                    {cart.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCart([])}
                        className="text-[11px] text-[#b91c1c] hover:underline cursor-pointer"
                      >
                        কার্ট খালি করুন
                      </button>
                    )}
                  </div>

                  <div className="p-3 space-y-3 flex-1 text-xs">
                    {cart.length === 0 ? (
                      <div className="py-8 text-center text-[#4b5563] border border-dashed border-[#d1d5db] rounded-[4px]">
                        বাম পাশ থেকে যেকোনো পণ্য সিলেক্ট করে কাউন্টার বিল তৈরি করুন।
                      </div>
                    ) : (
                      <div className="divide-y divide-[#e5e7eb] border border-[#e5e7eb] rounded-[4px]">
                        {cart.map((item) => {
                          const lineTotal = item.qty * item.unitSellPrice;
                          const lineProfit =
                            lineTotal - item.qty * item.unitBuyPrice;
                          return (
                            <div
                              key={item.partId}
                              className="p-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-[#111827] truncate">
                                  {item.partName}
                                </div>
                                <div className="text-[10px] text-[#4b5563] num">
                                  কেনা {formatBDT(item.unitBuyPrice)} · লাভ{" "}
                                  <span
                                    className={
                                      lineProfit >= 0
                                        ? "text-[#15803d] font-semibold"
                                        : "text-[#b91c1c] font-semibold"
                                    }
                                  >
                                    {formatBDT(lineProfit)}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateQty(item.partId, -1)
                                  }
                                  className="p-1 border border-[#d1d5db] rounded-[3px] hover:bg-[#f3f4f6] cursor-pointer"
                                  aria-label="কমান"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="num font-bold w-6 text-center">
                                  {item.qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateQty(item.partId, 1)
                                  }
                                  className="p-1 border border-[#d1d5db] rounded-[3px] hover:bg-[#f3f4f6] cursor-pointer"
                                  aria-label="বাড়ান"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  value={item.unitSellPrice}
                                  onChange={(e) =>
                                    handleUpdatePrice(
                                      item.partId,
                                      e.target.value
                                    )
                                  }
                                  className="ledger-input num w-20 py-1 px-1.5 text-right text-xs"
                                  title="একক বিক্রয়মূল্য (৳)"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveCartItem(item.partId)
                                  }
                                  className="p-1 text-[#b91c1c] hover:bg-[#fef2f2] rounded-[3px] cursor-pointer"
                                  aria-label="মুছুন"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Payment & Customer Fields */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#111827] mb-1">
                          ডিসকাউন্ট (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          className="ledger-input num text-xs"
                          value={discountInput}
                          onChange={(e) => setDiscountInput(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#111827] mb-1">
                          পেমেন্ট মাধ্যম
                        </label>
                        <select
                          className="ledger-select w-full text-xs"
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(
                              e.target.value as QuickSalePaymentMethod
                            )
                          }
                        >
                          {(
                            Object.keys(
                              QUICK_SALE_PAYMENT_LABELS
                            ) as QuickSalePaymentMethod[]
                          ).map((key) => (
                            <option key={key} value={key}>
                              {QUICK_SALE_PAYMENT_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#111827] mb-1">
                          গ্রাহকের নাম (ঐচ্ছিক)
                        </label>
                        <input
                          type="text"
                          className="ledger-input text-xs"
                          placeholder="ওয়াক-ইন কাস্টমার"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#111827] mb-1">
                          ফোন নম্বর (ঐচ্ছিক)
                        </label>
                        <input
                          type="text"
                          className="ledger-input num text-xs"
                          placeholder="017..."
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#111827] mb-1">
                        নোট (ঐচ্ছিক)
                      </label>
                      <input
                        type="text"
                        className="ledger-input text-xs"
                        placeholder="যেমন: অরিজিনাল ক্যাবল, ১ সপ্তাহ চেক ওয়ারেন্টি"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>

                    {/* Totals Box */}
                    <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2.5 space-y-1 num">
                      <div className="flex justify-between text-[#4b5563]">
                        <span>সাবটোটাল:</span>
                        <span>{formatBDT(cartTotals.subtotal)}</span>
                      </div>
                      {cartTotals.discount > 0 && (
                        <div className="flex justify-between text-[#b45309]">
                          <span>ডিসকাউন্ট:</span>
                          <span>-{formatBDT(cartTotals.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-bold text-[#111827] border-t border-[#e5e7eb] pt-1">
                        <span>সর্বমোট বিল:</span>
                        <span>{formatBDT(cartTotals.netTotal)}</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#15803d] font-semibold">
                        <span>আনুমানিক নিট লাভ ({cartTotals.marginPct}%):</span>
                        <span>{formatBDT(cartTotals.netProfit)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={cart.length === 0 || submitting}
                      onClick={() => void handleCompleteSale()}
                      className="ledger-btn-primary w-full justify-center py-2 text-xs disabled:opacity-50"
                      id="complete-quick-sale-btn"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      {submitting
                        ? "সংরক্ষণ হচ্ছে..."
                        : `বিক্রি সম্পন্ন ও ক্যাশবুকে যোগ করুন (${formatBDT(
                            cartTotals.netTotal
                          )})`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="relative max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  className="ledger-input pl-8 text-xs"
                  placeholder="মেমো নং, গ্রাহক বা পণ্যের নাম দিয়ে খুঁজুন..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                />
              </div>

              {filteredHistory.length === 0 ? (
                <div className="p-6 text-center text-[#4b5563] border border-[#e5e7eb] rounded-[4px]">
                  এখনো কোনো কাউন্টার সেল রেকর্ড নেই।
                </div>
              ) : (
                <div className="overflow-x-auto ledger-scroll border border-[#d1d5db] rounded-[4px]">
                  <table className="w-full text-xs text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                        <th className="px-3 py-2 font-semibold">মেমো ও তারিখ</th>
                        <th className="px-3 py-2 font-semibold">গ্রাহক ও মাধ্যম</th>
                        <th className="px-3 py-2 font-semibold">পণ্য তালিকা</th>
                        <th className="px-3 py-2 font-semibold text-right">বিল</th>
                        <th className="px-3 py-2 font-semibold text-right">নিট লাভ</th>
                        <th className="px-3 py-2 font-semibold text-right">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e7eb]">
                      {filteredHistory.map((rec) => (
                        <tr key={rec.id} className="hover:bg-[#f9fafb]">
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="font-mono font-semibold text-[#0f766e]">
                              {rec.id}
                            </div>
                            <div className="text-[10px] text-[#4b5563] num">
                              {rec.date}
                            </div>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="font-semibold text-[#111827]">
                              {rec.customerName}
                            </div>
                            <div className="text-[10px] text-[#4b5563]">
                              {QUICK_SALE_PAYMENT_LABELS[rec.paymentMethod]}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-[#111827]">
                            {rec.items
                              .map((i) => `${i.partName} ×${i.qty}`)
                              .join(", ")}
                          </td>
                          <td className="px-3 py-2 text-right num font-bold text-[#111827] whitespace-nowrap">
                            {formatBDT(rec.netTotal)}
                          </td>
                          <td className="px-3 py-2 text-right num font-semibold text-[#15803d] whitespace-nowrap">
                            {formatBDT(rec.netProfit)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleCopyReceipt(rec)}
                                className="ledger-btn-secondary py-1 px-1.5 text-[10px]"
                                title="মেমো কপি"
                              >
                                {copiedId === rec.id ? (
                                  <Check className="w-3 h-3 text-[#15803d]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              <a
                                href={buildQuickSaleWhatsAppUrl(
                                  rec,
                                  settings.shop_name,
                                  settings.shop_location,
                                  settings.shop_phone,
                                  settings.shop_map_url
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ledger-btn-secondary py-1 px-1.5 text-[10px] text-[#0f766e]"
                                title="WhatsApp মেমো"
                              >
                                <MessageCircle className="w-3 h-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteHistoryRecord(rec.id)
                                }
                                className="ledger-btn-secondary py-1 px-1.5 text-[10px] text-[#b91c1c]"
                                title="হিস্ট্রি থেকে মুছুন"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Archive,
  Building2,
  ClipboardCheck,
  Download,
  Coins,
  Cpu,
  Edit3,
  Layers,
  Minus,
  Package,
  PackagePlus,
  PackageSearch,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { InventoryPartInput, useLedger } from "@/context/LedgerContext";
import { buildInventoryCsv, triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey, toShopDateKey } from "@/lib/format";
import {
  InventorySortKey,
  computeInventorySummary,
  filterAndSortInventoryParts,
  isLowStock,
  isOutOfStock,
} from "@/lib/inventory";
import {
  DEFAULT_PAGE_SIZE,
  PageSizeOption,
  paginateItems,
} from "@/lib/pagination";
import { LedgerPaginationBar } from "./LedgerPaginationBar";
import { computeInventoryValuation } from "@/lib/inventoryValuation";
import { computePartsVelocityReport } from "@/lib/partsVelocity";
import { RestockOrderModal } from "./RestockOrderModal";
import { InventoryAuditModal } from "./InventoryAuditModal";
import { SupplierDirectoryModal } from "./SupplierDirectoryModal";
import { StockInInvoiceModal } from "./StockInInvoiceModal";
import { SpecialOrdersModal } from "./SpecialOrdersModal";
import { DonorBoardModal } from "./DonorBoardModal";
import { computeDonorBoardSummary, loadDonorBoards } from "@/lib/donorBoards";
import { PartsRmaModal } from "./PartsRmaModal";
import { PartsPriceWatchModal } from "./PartsPriceWatchModal";
import { QuickSaleModal } from "./QuickSaleModal";
import { computePartsRmaSummary, loadPartsRma } from "@/lib/partsRma";
import { computeSpecialOrderSummary, loadSpecialOrders } from "@/lib/specialOrders";
import {
  InventoryPart,
  PART_CATEGORIES,
  PART_CATEGORY_LABELS,
  PartCategory,
} from "@/lib/types";

export function InventoryView() {
  const {
    jobs,
    inventoryParts,
    createInventoryPart,
    updateInventoryPart,
    adjustInventoryStock,
    deleteInventoryPart,
    showToast,
  } = useLedger();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<PartCategory | "ALL">("ALL");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [sortBy, setSortBy] = useState<InventorySortKey>("updated_desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [restockModalOpen, setRestockModalOpen] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [suppliersModalOpen, setSuppliersModalOpen] = useState(false);
  const [stockInModalOpen, setStockInModalOpen] = useState(false);
  const [specialOrdersModalOpen, setSpecialOrdersModalOpen] = useState(false);
  const [activeSpecialOrderCount, setActiveSpecialOrderCount] = useState(0);
  const [donorBoardModalOpen, setDonorBoardModalOpen] = useState(false);
  const [usableDonorBoardCount, setUsableDonorBoardCount] = useState(0);
  const [partsRmaModalOpen, setPartsRmaModalOpen] = useState(false);
  const [priceWatchModalOpen, setPriceWatchModalOpen] = useState(false);
  const [quickSaleModalOpen, setQuickSaleModalOpen] = useState(false);
  const [openRmaCount, setOpenRmaCount] = useState(0);
  const [expiringRmaCount, setExpiringRmaCount] = useState(0);

  useEffect(() => {
    const loaded = loadSpecialOrders();
    setActiveSpecialOrderCount(computeSpecialOrderSummary(loaded).activeCount);
    setUsableDonorBoardCount(computeDonorBoardSummary(loadDonorBoards()).usableBoards);
    const rmaSummary = computePartsRmaSummary(loadPartsRma());
    setOpenRmaCount(rmaSummary.openCount);
    setExpiringRmaCount(rmaSummary.expiringSoonCount);
  }, []);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<InventoryPart | null>(null);
  const [partName, setPartName] = useState("");
  const [category, setCategory] = useState<PartCategory>("display");
  const [modelCompatibility, setModelCompatibility] = useState("");
  const [qtyInStock, setQtyInStock] = useState("1");
  const [unitBuyPrice, setUnitBuyPrice] = useState("0");
  const [lowStockThreshold, setLowStockThreshold] = useState("2");
  const [notes, setNotes] = useState("");
  const [recordPurchaseExpense, setRecordPurchaseExpense] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(
    () => computeInventorySummary(inventoryParts),
    [inventoryParts]
  );
  const valuation = useMemo(
    () => computeInventoryValuation(inventoryParts, 6),
    [inventoryParts]
  );
  const velocity = useMemo(
    () => computePartsVelocityReport(inventoryParts, jobs, todayDateKey(), 6),
    [inventoryParts, jobs]
  );

  const filtered = useMemo(
    () =>
      filterAndSortInventoryParts(
        inventoryParts,
        query,
        categoryFilter,
        onlyLowStock,
        sortBy
      ),
    [inventoryParts, query, categoryFilter, onlyLowStock, sortBy]
  );

  useEffect(() => {
    setPage(1);
  }, [query, categoryFilter, onlyLowStock, sortBy]);

  const paginated = useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  const openNewModal = () => {
    setEditingPart(null);
    setPartName("");
    setCategory("display");
    setModelCompatibility("");
    setQtyInStock("1");
    setUnitBuyPrice("");
    setLowStockThreshold("2");
    setNotes("");
    setRecordPurchaseExpense(false);
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (part: InventoryPart) => {
    setEditingPart(part);
    setPartName(part.part_name);
    setCategory(part.category);
    setModelCompatibility(part.model_compatibility);
    setQtyInStock(String(part.qty_in_stock));
    setUnitBuyPrice(String(part.unit_buy_price));
    setLowStockThreshold(String(part.low_stock_threshold));
    setNotes(part.notes || "");
    setRecordPurchaseExpense(false);
    setError(null);
    setModalOpen(true);
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!partName.trim()) {
      setError("পার্টসের নাম লিখুন।");
      return;
    }
    if (!modelCompatibility.trim()) {
      setError("কোন কোন মডেলের সাথে ম্যাচ করে তা লিখুন।");
      return;
    }
    const input: InventoryPartInput = {
      part_name: partName,
      category,
      model_compatibility: modelCompatibility,
      qty_in_stock: Math.max(0, Number(qtyInStock) || 0),
      unit_buy_price: Math.max(0, Number(unitBuyPrice) || 0),
      low_stock_threshold: Math.max(0, Number(lowStockThreshold) || 0),
      notes,
      recordPurchaseExpense,
    };
    if (editingPart) {
      await updateInventoryPart(editingPart.id, input);
    } else {
      await createInventoryPart(input);
    }
    setModalOpen(false);
    setEditingPart(null);
  };

  const handleExportCsv = () => {
    const csv = buildInventoryCsv(inventoryParts);
    const filename = `mobile-doctor-inventory-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`পার্টস স্টক CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <div className="space-y-4">
      {/* Low Stock Banner */}
      {summary.lowStockCount > 0 && (
        <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b45309]">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              লো-স্টক সতর্কতা: {summary.lowStockCount}টি পার্টস কম আছে
              {summary.outOfStockCount > 0
                ? ` (${summary.outOfStockCount}টি একদম শেষ)`
                : ""}{" "}
              —{" "}
              {summary.lowStockParts
                .slice(0, 3)
                .map((p) => `${p.part_name} (${p.qty_in_stock}টি)`)
                .join(", ")}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setRestockModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#b45309] bg-white px-2 py-0.5 text-[11px] font-bold text-[#b45309] hover:bg-[#fef3c7] cursor-pointer"
            >
              <ShoppingCart className="w-3 h-3" />
              রিস্টক অর্ডার লিস্ট
            </button>
            <button
              type="button"
              onClick={() => setOnlyLowStock((prev) => !prev)}
              className="font-semibold underline hover:no-underline cursor-pointer"
            >
              {onlyLowStock ? "সব পার্টস দেখুন" : "শুধু লো-স্টক দেখুন"}
            </button>
          </div>
        </div>
      )}

      {/* Flat 4-Column KPI Strip */}
      <section
        aria-label="স্টক সারসংক্ষেপ"
        className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <div className="p-3.5 border-b border-r lg:border-b-0 border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট পার্টস আইটেম
            </div>
            <div className="num text-xl font-bold text-[#111827] mt-1">
              {summary.totalSkus}টি
            </div>
          </div>
          <div className="p-3.5 border-b lg:border-b-0 lg:border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট স্টক ইউনিট
            </div>
            <div className="num text-xl font-bold text-[#0f766e] mt-1">
              {summary.totalUnits}টি
            </div>
          </div>
          <div className="p-3.5 border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট স্টক মূল্য (ক্রয়মূল্য)
            </div>
            <div className="num text-xl font-bold text-[#15803d] mt-1">
              {formatBDT(summary.totalStockValue)}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11px] font-medium text-[#4b5563]">
              লো-স্টক / স্টক শেষ
            </div>
            <div
              className={`num text-xl font-bold mt-1 ${
                summary.lowStockCount > 0 ? "text-[#b91c1c]" : "text-[#15803d]"
              }`}
            >
              {summary.lowStockCount}টি{" "}
              <span className="text-xs font-medium text-[#4b5563]">
                (শেষ: {summary.outOfStockCount})
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Toolbar + Dense Inventory Ledger Table */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[#0f766e]" />
            <h2 className="text-xs font-bold text-[#111827]">
              পার্টস ইনভেন্টরি খাতা ({filtered.length}টি)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPartsRmaModalOpen(true)}
              className={`ledger-btn-secondary text-xs py-1.5 ${
                expiringRmaCount > 0
                  ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2]"
                  : ""
              }`}
              id="inventory-parts-rma-btn"
              title="ডিফেক্টিভ পার্টস রিটার্ন ও সাপ্লায়ার RMA ওয়ারেন্টি ট্র্যাকার"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              রিটার্ন / RMA
              {openRmaCount > 0 && (
                <span
                  className={`num rounded-[3px] px-1 text-[10px] font-bold ${
                    expiringRmaCount > 0
                      ? "bg-[#b91c1c] text-white"
                      : "bg-[#fffbeb] border border-[#fde68a] text-[#b45309]"
                  }`}
                >
                  {openRmaCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPriceWatchModalOpen(true)}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs"
              id="open-parts-price-watch-btn"
              title="হোলসেল পার্টস রেট ওয়াচ ও সাপ্লায়ার তুলনা"
            >
              <Tag className="w-3.5 h-3.5 text-[#0f766e]" />
              রেট ওয়াচ
            </button>
            <button
              type="button"
              onClick={() => setStockInModalOpen(true)}
              disabled={inventoryParts.length === 0}
              className="ledger-btn-secondary text-xs py-1.5 disabled:opacity-50"
              id="inventory-bulk-stock-in-btn"
              title="পাইকারি ক্রয় চালান ও বাল্ক স্টক-ইন এন্ট্রি"
            >
              <PackagePlus className="w-3.5 h-3.5 text-[#0f766e]" />
              বাল্ক স্টক-ইন
            </button>
            <button
              type="button"
              onClick={() => setSuppliersModalOpen(true)}
              className="ledger-btn-secondary text-xs py-1.5"
              id="inventory-suppliers-btn"
              title="হোলসেল পার্টস সাপ্লায়ার ডিরেক্টরি ও WhatsApp রিস্টক অর্ডার"
            >
              <Building2 className="w-3.5 h-3.5 text-[#0f766e]" />
              সাপ্লায়ার তালিকা
            </button>
            <button
              type="button"
              onClick={() => setAuditModalOpen(true)}
              disabled={inventoryParts.length === 0}
              className="ledger-btn-secondary text-xs py-1.5 disabled:opacity-50"
              id="inventory-stock-take-btn"
              title="ফিজিক্যাল স্টক-টেক ও ঘাটতি সমন্বয়"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              স্টক-টেক অডিট
            </button>
            <button
              type="button"
              onClick={() => setDonorBoardModalOpen(true)}
              className="ledger-btn-secondary text-xs py-1.5"
              id="inventory-donor-boards-btn"
              title="ডোনার মাদারবোর্ড ও স্যালভেজ আইসি রেজিস্টার"
            >
              <Cpu className="w-3.5 h-3.5 text-[#0f766e]" />
              ডোনার বোর্ড
              {usableDonorBoardCount > 0 && (
                <span className="num rounded-[3px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] px-1 text-[10px] font-bold">
                  {usableDonorBoardCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSpecialOrdersModalOpen(true)}
              className="ledger-btn-secondary text-xs py-1.5"
              id="inventory-special-orders-btn"
              title="কাস্টমার স্পেশাল পার্টস প্রি-অর্ডার ও অ্যাডভান্স বুকিং"
            >
              <PackageSearch className="w-3.5 h-3.5 text-[#0f766e]" />
              স্পেশাল অর্ডার
              {activeSpecialOrderCount > 0 && (
                <span className="num rounded-[3px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] px-1 text-[10px] font-bold">
                  {activeSpecialOrderCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setRestockModalOpen(true)}
              className="ledger-btn-secondary text-xs py-1.5"
              id="open-restock-order-btn"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-[#0f766e]" />
              রিস্টক অর্ডার
              {summary.lowStockCount > 0 && (
                <span className="num rounded-[3px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] px-1 text-[10px] font-bold">
                  {summary.lowStockCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="ledger-btn-secondary text-xs py-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setQuickSaleModalOpen(true)}
              disabled={inventoryParts.length === 0}
              className="ledger-btn-secondary text-xs py-1.5 border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] disabled:opacity-50"
              id="inventory-quick-sale-btn"
              title="ওয়াক-ইন অ্যাক্সেসরিজ ও কাউন্টার POS সেল (অটো স্টক ও ক্যাশবুক)"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#0f766e]" />
              কুইক সেল (POS)
            </button>
            <button
              type="button"
              onClick={openNewModal}
              className="ledger-btn-primary text-xs py-1.5"
              id="add-inventory-part-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              নতুন পার্টস যোগ করুন
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="p-3 border-b border-[#e5e7eb] flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 text-xs"
              placeholder="পার্টস নাম, মডেল (Redmi, A12, PMI632) বা ID দিয়ে খুঁজুন..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="ledger-select text-xs"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as PartCategory | "ALL")
            }
          >
            <option value="ALL">সব ক্যাটাগরি</option>
            {PART_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {PART_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <div className="inline-flex items-center gap-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#4b5563]" />
            <select
              id="inventory-sort-select"
              aria-label="পার্টস সাজানোর ক্রম"
              className="ledger-select text-xs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as InventorySortKey)}
            >
              <option value="updated_desc">সর্বশেষ আপডেট</option>
              <option value="stock_asc">কম স্টক আগে</option>
              <option value="stock_desc">বেশি স্টক আগে</option>
              <option value="value_desc">সর্বোচ্চ স্টক মূল্য</option>
              <option value="price_desc">সর্বোচ্চ ক্রয়মূল্য</option>
              <option value="name_asc">নাম (A–Z)</option>
            </select>
          </div>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#d1d5db] rounded-[4px] bg-[#f9fafb] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyLowStock}
              onChange={(e) => setOnlyLowStock(e.target.checked)}
              className="accent-[#0f766e]"
            />
            <span className="font-medium text-[#111827]">শুধু লো-স্টক</span>
          </label>
        </div>

        {/* Table */}
        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] text-[#4b5563] font-semibold">
                <th className="py-2 px-3">ID</th>
                <th className="py-2 px-3">পার্টস ও মডেল</th>
                <th className="py-2 px-3">ক্যাটাগরি</th>
                <th className="py-2 px-3 text-right">ক্রয়মূল্য (৳)</th>
                <th className="py-2 px-3 text-center">স্টক / সীমা</th>
                <th className="py-2 px-3 text-right">মোট মূল্য</th>
                <th className="py-2 px-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-[#4b5563] text-xs"
                  >
                    কোনো পার্টস পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                paginated.items.map((part) => {
                  const out = isOutOfStock(part);
                  const low = isLowStock(part);
                  return (
                    <tr
                      key={part.id}
                      className={
                        out
                          ? "bg-[#fef2f2]/60"
                          : low
                          ? "bg-[#fffbeb]/60"
                          : "hover:bg-[#f9fafb]"
                      }
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0f766e] whitespace-nowrap">
                        {part.id}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#111827]">
                          {part.part_name}
                        </div>
                        <div className="text-[11px] text-[#4b5563]">
                          {part.model_compatibility}
                          {part.notes ? ` · ${part.notes}` : ""}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[#4b5563]">
                        {PART_CATEGORY_LABELS[part.category]}
                      </td>
                      <td className="py-2.5 px-3 text-right num font-medium text-[#111827] whitespace-nowrap">
                        {formatBDT(part.unit_buy_price)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustInventoryStock(part.id, -1)}
                            disabled={part.qty_in_stock <= 0}
                            className="w-6 h-6 inline-flex items-center justify-center border border-[#d1d5db] rounded-[4px] bg-white hover:bg-[#f3f4f6] disabled:opacity-40 cursor-pointer"
                            title="স্টক ১ কমান"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span
                            className={`num min-w-[42px] text-center font-bold px-1.5 py-0.5 rounded-[4px] border ${
                              out
                                ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                                : low
                                ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                                : "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
                            }`}
                          >
                            {part.qty_in_stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustInventoryStock(part.id, 1)}
                            className="w-6 h-6 inline-flex items-center justify-center border border-[#d1d5db] rounded-[4px] bg-white hover:bg-[#f3f4f6] cursor-pointer"
                            title="স্টক ১ বাড়ান"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="text-[10px] text-[#4b5563] num mt-0.5">
                          সীমা: ≤{part.low_stock_threshold} ·{" "}
                          {toShopDateKey(part.updated_at)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right num font-semibold text-[#111827] whitespace-nowrap">
                        {formatBDT(part.qty_in_stock * part.unit_buy_price)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(part)}
                            className="p-1.5 border border-[#d1d5db] rounded-[4px] bg-white hover:bg-[#f3f4f6] text-[#4b5563] cursor-pointer"
                            title="এডিট"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `${part.part_name} (${part.id}) স্টক থেকে মুছে ফেলতে চান?`
                                )
                              ) {
                                deleteInventoryPart(part.id);
                              }
                            }}
                            className="p-1.5 border border-[#fecaca] rounded-[4px] bg-[#fef2f2] hover:bg-[#fee2e2] text-[#b91c1c] cursor-pointer"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      </section>

      <LedgerPaginationBar
        page={paginated.page}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        pageSize={pageSize}
        itemLabel="পার্টস"
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPage(1);
        }}
      />

      {/* Add / Edit Part Modal */}
      {/* Category Stock Valuation & Top Capital-Tied Parts */}
      {inventoryParts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
            <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#0f766e]" />
                ক্যাটাগরি অনুযায়ী স্টক মূলধন (Category Capital)
              </h3>
              <span className="text-[11px] text-[#4b5563] num">
                গড় ইউনিট মূল্য: {formatBDT(valuation.avgUnitCost)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                    <th className="py-2 px-3">ক্যাটাগরি (ফিল্টার করতে ক্লিক)</th>
                    <th className="py-2 px-2 text-right">SKU</th>
                    <th className="py-2 px-2 text-right">ইউনিট</th>
                    <th className="py-2 px-2 text-right">মোট মূল্য</th>
                    <th className="py-2 px-3 text-right">অংশ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {valuation.categories.map((row) => {
                    const active = categoryFilter === row.category;
                    return (
                      <tr
                        key={row.category}
                        onClick={() =>
                          setCategoryFilter(active ? "ALL" : row.category)
                        }
                        className={`cursor-pointer ${
                          active ? "bg-[#f0fdfa]" : "hover:bg-[#f9fafb]"
                        }`}
                      >
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                            <span>{row.label}</span>
                            {row.lowStockCount > 0 && (
                              <span className="text-[10px] font-bold text-[#b45309] bg-[#fffbeb] border border-[#fde68a] px-1 rounded-[3px] num">
                                লো {row.lowStockCount}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 h-1.5 w-full bg-[#e5e7eb] rounded-[2px] overflow-hidden">
                            <div
                              className="h-full bg-[#0f766e]"
                              style={{
                                width: `${Math.max(row.sharePct > 0 ? 3 : 0, Math.round(row.sharePct))}%`,
                              }}
                            />
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num text-[#4b5563]">
                          {row.skuCount}
                        </td>
                        <td className="py-2 px-2 text-right num text-[#374151]">
                          {row.totalUnits}
                        </td>
                        <td className="py-2 px-2 text-right num font-semibold text-[#111827]">
                          {formatBDT(row.totalValue)}
                        </td>
                        <td className="py-2 px-3 text-right num font-semibold text-[#0f766e]">
                          {row.sharePct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
            <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#0f766e]" />
                সর্বোচ্চ মূলধন আটকে থাকা পার্টস (Top Capital Parts)
              </h3>
              <span className="text-[11px] text-[#4b5563] num">
                শীর্ষ {valuation.topCapitalParts.length}টি আইটেম
              </span>
            </div>
            {valuation.topCapitalParts.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#6b7280]">
                স্টকে কোনো মূলধনযুক্ত পার্টস নেই।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                      <th className="py-2 px-3">পার্টস ও মডেল</th>
                      <th className="py-2 px-2 text-right">স্টক × দর</th>
                      <th className="py-2 px-2 text-right">মোট মূল্য</th>
                      <th className="py-2 px-3 text-right">অংশ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {valuation.topCapitalParts.map((item) => (
                      <tr key={item.part.id} className="hover:bg-[#f9fafb]">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827] truncate max-w-[200px]">
                            {item.part.part_name}
                          </div>
                          <div className="text-[10px] text-[#6b7280] truncate max-w-[200px]">
                            {item.part.model_compatibility || PART_CATEGORY_LABELS[item.part.category]}
                            {item.isLow && (
                              <span className="ml-1.5 text-[#b45309] font-semibold">
                                • লো স্টক
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num text-[#4b5563] whitespace-nowrap">
                          {item.part.qty_in_stock} × {formatBDT(item.part.unit_buy_price)}
                        </td>
                        <td className="py-2 px-2 text-right num font-bold text-[#15803d]">
                          {formatBDT(item.stockValue)}
                        </td>
                        <td className="py-2 px-3 text-right num text-[#4b5563]">
                          {item.sharePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Parts Usage Velocity & Dead-Stock Capital Panel */}
      {inventoryParts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
            <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#0f766e]" />
                দ্রুত-চলা পার্টস ও স্টক পূর্বাভাস (Fast-Moving Velocity)
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] num">
                <span className="text-[#4b5563]">
                  ৩০ দিনে ব্যবহৃত: {velocity.totalUsedUnits30d}টি
                </span>
                {velocity.urgentReorderCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] font-semibold">
                    জরুরি রিস্টক: {velocity.urgentReorderCount}টি
                  </span>
                )}
              </div>
            </div>
            {velocity.fastMovingParts.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#6b7280]">
                গত ৯০ দিনে জবে ব্যবহৃত কোনো স্টক পার্টস রেকর্ড নেই।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                      <th className="py-2 px-3">পার্টস</th>
                      <th className="py-2 px-2 text-right">৩০/৯০ দিনে ব্যবহার</th>
                      <th className="py-2 px-2 text-right">বর্তমান স্টক</th>
                      <th className="py-2 px-3 text-right">আর চলবে</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {velocity.fastMovingParts.map((item) => (
                      <tr key={item.part.id} className="hover:bg-[#f9fafb]">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827] truncate max-w-[180px]">
                            {item.part.part_name}
                          </div>
                          <div className="text-[10px] text-[#6b7280] truncate max-w-[180px]">
                            {item.part.model_compatibility || PART_CATEGORY_LABELS[item.part.category]}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num text-[#374151]">
                          <strong className="text-[#111827]">{item.used30d}</strong> / {item.used90d}
                        </td>
                        <td className="py-2 px-2 text-right num font-semibold text-[#111827]">
                          {item.part.qty_in_stock}টি
                        </td>
                        <td className="py-2 px-3 text-right num">
                          {item.daysOfStockLeft === null ? (
                            "—"
                          ) : (
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded-[4px] text-[11px] font-semibold border ${
                                item.daysOfStockLeft <= 14
                                  ? "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                                  : item.daysOfStockLeft <= 30
                                  ? "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
                                  : "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                              }`}
                            >
                              ~{item.daysOfStockLeft} দিন
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="lg:col-span-6 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
            <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                <Archive className="w-3.5 h-3.5 text-[#b45309]" />
                ডেড-স্টক ও অচল পুঁজি (৯০ দিনে অব্যবহৃত)
              </h3>
              <span className="text-[11px] font-semibold text-[#b45309] num">
                {velocity.deadStockCount}টি আইটেম • {formatBDT(velocity.deadStockValue)}
              </span>
            </div>
            {velocity.deadStockParts.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#15803d] font-medium">
                দারুণ! স্টকে কোনো ৯০+ দিনের অব্যবহৃত ডেড-স্টক নেই।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                      <th className="py-2 px-3">পার্টস ও মডেল</th>
                      <th className="py-2 px-2 text-right">স্টক</th>
                      <th className="py-2 px-3 text-right">আটকে থাকা পুঁজি</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {velocity.deadStockParts.map((item) => (
                      <tr key={item.part.id} className="hover:bg-[#f9fafb]">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#111827] truncate max-w-[200px]">
                            {item.part.part_name}
                          </div>
                          <div className="text-[10px] text-[#6b7280] truncate max-w-[200px]">
                            {item.part.model_compatibility || PART_CATEGORY_LABELS[item.part.category]}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right num text-[#4b5563]">
                          {item.part.qty_in_stock}টি
                        </td>
                        <td className="py-2 px-3 text-right num font-bold text-[#b45309]">
                          {formatBDT(item.stockValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
              <h3 className="text-sm font-bold text-[#111827]">
                {editingPart
                  ? `পার্টস এডিট — ${editingPart.id}`
                  : "নতুন পার্টস স্টকে যোগ করুন"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#4b5563] hover:text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePart} className="p-4 space-y-3 text-xs">
              {error && (
                <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block font-semibold text-[#111827] mb-1">
                    পার্টসের নাম <span className="text-[#b91c1c]">*</span>
                  </label>
                  <input
                    type="text"
                    className="ledger-input"
                    placeholder="যেমন: Display Combo (OG) / Charging IC PMI632"
                    value={partName}
                    onChange={(e) => setPartName(e.target.value)}
                    required
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block font-semibold text-[#111827] mb-1">
                    ক্যাটাগরি
                  </label>
                  <select
                    className="ledger-select w-full"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PartCategory)}
                  >
                    {PART_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {PART_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  মডেল কম্প্যাটিবিলিটি <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input"
                  placeholder="যেমন: Redmi Note 11 / 11S / Poco M4 Pro"
                  value={modelCompatibility}
                  onChange={(e) => setModelCompatibility(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    স্টক সংখ্যা (Qty)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="ledger-input num font-semibold"
                    value={qtyInStock}
                    onChange={(e) => setQtyInStock(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    প্রতি পিস ক্রয়মূল্য (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="ledger-input num"
                    value={unitBuyPrice}
                    onChange={(e) => setUnitBuyPrice(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    লো-স্টক সীমা
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="ledger-input num"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  নোট (সাপ্লায়ার / কোয়ালিটি)
                </label>
                <input
                  type="text"
                  className="ledger-input"
                  placeholder="যেমন: জিন্দাবাজার সাপ্লায়ার, অরিজিনাল কোয়ালিটি"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {!editingPart && (
                <label className="inline-flex items-center gap-2 text-[#111827] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={recordPurchaseExpense}
                    onChange={(e) => setRecordPurchaseExpense(e.target.checked)}
                    className="accent-[#0f766e]"
                  />
                  <span>
                    মোট ক্রয়মূল্য (
                    {formatBDT(
                      (Number(qtyInStock) || 0) * (Number(unitBuyPrice) || 0)
                    )}
                    ) ক্যাশবুকে পার্টস খরচ হিসেবে যোগ করুন
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-[#e5e7eb] pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ledger-btn-secondary"
                >
                  বাতিল
                </button>
                <button type="submit" className="ledger-btn-primary">
                  {editingPart ? "আপডেট করুন" : "স্টকে সেভ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <RestockOrderModal
        open={restockModalOpen}
        onClose={() => setRestockModalOpen(false)}
      />
      <InventoryAuditModal
        open={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
      />
      <SupplierDirectoryModal
        open={suppliersModalOpen}
        onClose={() => setSuppliersModalOpen(false)}
      />
      <StockInInvoiceModal
        open={stockInModalOpen}
        onClose={() => setStockInModalOpen(false)}
      />
      <SpecialOrdersModal
        open={specialOrdersModalOpen}
        onClose={() => setSpecialOrdersModalOpen(false)}
        onActiveCountChange={setActiveSpecialOrderCount}
      />
      <DonorBoardModal
        open={donorBoardModalOpen}
        onClose={() => setDonorBoardModalOpen(false)}
        onUsableCountChange={setUsableDonorBoardCount}
      />
      <PartsRmaModal
        open={partsRmaModalOpen}
        onClose={() => setPartsRmaModalOpen(false)}
        onOpenCountChange={(openCount, expiringSoon) => {
          setOpenRmaCount(openCount);
          setExpiringRmaCount(expiringSoon);
        }}
      />
      <PartsPriceWatchModal
        open={priceWatchModalOpen}
        onClose={() => setPriceWatchModalOpen(false)}
      />
      <QuickSaleModal
        open={quickSaleModalOpen}
        onClose={() => setQuickSaleModalOpen(false)}
      />
    </div>
  );
}

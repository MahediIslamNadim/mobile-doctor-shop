"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  ASSET_CATEGORIES,
  ASSET_CATEGORY_LABELS,
  ASSET_STATUS_LABELS,
  AssetCategory,
  AssetStatus,
  STARTER_WORKSHOP_ASSETS,
  WorkshopAsset,
  buildWorkshopAssetsCsv,
  computeNextServiceDate,
  computeWarrantyRemainingDays,
  computeWorkshopAssetsSummary,
  generateNextAssetId,
  isServiceDue,
  loadWorkshopAssets,
  saveWorkshopAssets,
} from "@/lib/workshopAssets";

export function WorkshopAssetsPanel() {
  const { createTransaction, showToast } = useLedger();

  const [assets, setAssets] = useState<WorkshopAsset[]>([]);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<AssetCategory | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<AssetStatus | "ALL">("ALL");

  // Form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<AssetCategory>("rework_soldering");
  const [brandModel, setBrandModel] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(todayDateKey());
  const [purchaseCost, setPurchaseCost] = useState("");
  const [warrantyMonths, setWarrantyMonths] = useState("6");
  const [status, setStatus] = useState<AssetStatus>("active");
  const [serviceIntervalDays, setServiceIntervalDays] = useState("90");
  const [lastServicedDate, setLastServicedDate] = useState(todayDateKey());
  const [notes, setNotes] = useState("");
  const [logExpenseToCashbook, setLogExpenseToCashbook] = useState(false);

  const today = todayDateKey();

  useEffect(() => {
    setAssets(loadWorkshopAssets());
  }, []);

  const persist = (next: WorkshopAsset[]) => {
    setAssets(next);
    saveWorkshopAssets(next);
  };

  const summary = useMemo(
    () => computeWorkshopAssetsSummary(assets, today),
    [assets, today]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (categoryFilter !== "ALL" && a.category !== categoryFilter) return false;
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.brandModel.toLowerCase().includes(q) ||
        a.notes.toLowerCase().includes(q)
      );
    });
  }, [assets, query, categoryFilter, statusFilter]);

  const openNewForm = () => {
    setEditingId(null);
    setName("");
    setCategory("rework_soldering");
    setBrandModel("");
    setPurchaseDate(today);
    setPurchaseCost("");
    setWarrantyMonths("6");
    setStatus("active");
    setServiceIntervalDays("90");
    setLastServicedDate(today);
    setNotes("");
    setLogExpenseToCashbook(false);
    setFormOpen(true);
  };

  const openEditForm = (asset: WorkshopAsset) => {
    setEditingId(asset.id);
    setName(asset.name);
    setCategory(asset.category);
    setBrandModel(asset.brandModel);
    setPurchaseDate(asset.purchaseDate);
    setPurchaseCost(String(asset.purchaseCost));
    setWarrantyMonths(String(asset.warrantyMonths));
    setStatus(asset.status);
    setServiceIntervalDays(String(asset.serviceIntervalDays));
    setLastServicedDate(asset.lastServicedDate || asset.purchaseDate);
    setNotes(asset.notes);
    setLogExpenseToCashbook(false);
    setFormOpen(true);
  };

  const handleLoadStarter = () => {
    const next = [...assets];
    for (const tpl of STARTER_WORKSHOP_ASSETS) {
      const id = generateNextAssetId(next);
      next.push({ ...tpl, id });
    }
    persist(next);
    showToast(`${STARTER_WORKSHOP_ASSETS.length}টি স্টার্টার ওয়ার্কশপ টুলস যোগ হয়েছে।`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      showToast("টুলস বা মেশিনের নাম লিখুন।", "error");
      return;
    }
    const costNum = Math.max(0, Number(purchaseCost) || 0);
    const warrantyNum = Math.max(0, Math.round(Number(warrantyMonths) || 0));
    const intervalNum = Math.max(0, Math.round(Number(serviceIntervalDays) || 0));

    if (editingId) {
      const updated = assets.map((a) =>
        a.id === editingId
          ? {
              ...a,
              name: trimmedName,
              category,
              brandModel: brandModel.trim(),
              purchaseDate: purchaseDate || today,
              purchaseCost: costNum,
              warrantyMonths: warrantyNum,
              status,
              serviceIntervalDays: intervalNum,
              lastServicedDate: lastServicedDate || purchaseDate || today,
              notes: notes.trim(),
            }
          : a
      );
      persist(updated);
      showToast(`টুলস আপডেট হয়েছে: ${trimmedName}`);
    } else {
      const newAsset: WorkshopAsset = {
        id: generateNextAssetId(assets),
        name: trimmedName,
        category,
        brandModel: brandModel.trim(),
        purchaseDate: purchaseDate || today,
        purchaseCost: costNum,
        warrantyMonths: warrantyNum,
        status,
        serviceIntervalDays: intervalNum,
        lastServicedDate: lastServicedDate || purchaseDate || today,
        notes: notes.trim(),
      };
      persist([newAsset, ...assets]);
      if (logExpenseToCashbook && costNum > 0) {
        await createTransaction({
          date: newAsset.purchaseDate,
          type: "expense",
          category: "tools",
          amount: costNum,
          description: `টুলস ক্রয়: ${newAsset.name}${
            newAsset.brandModel ? ` (${newAsset.brandModel})` : ""
          } [${newAsset.id}]`,
        });
      }
      showToast(`নতুন টুলস যুক্ত হয়েছে: ${newAsset.id}`);
    }

    setFormOpen(false);
    setEditingId(null);
  };

  const handleMarkServicedToday = (asset: WorkshopAsset) => {
    const updated = assets.map((a) =>
      a.id === asset.id
        ? { ...a, status: "active" as AssetStatus, lastServicedDate: today }
        : a
    );
    persist(updated);
    showToast(`${asset.name} — আজকের মেনটেন্যান্স সম্পন্ন হিসেবে আপডেট হয়েছে।`);
  };

  const handleDelete = (asset: WorkshopAsset) => {
    if (!window.confirm(`${asset.name} (${asset.id}) রেজিস্টার থেকে মুছে ফেলতে চান?`)) {
      return;
    }
    persist(assets.filter((a) => a.id !== asset.id));
    showToast(`টুলস মুছে ফেলা হয়েছে: ${asset.id}`);
  };

  const handleExportCsv = () => {
    const csv = buildWorkshopAssetsCsv(assets, today);
    const filename = `mobile-doctor-workshop-assets-${today}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`টুলস অ্যাসেট CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <section
      aria-label="ওয়ার্কশপ টুলস ও IC-ল্যাব অ্যাসেট রেজিস্টার"
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
    >
      {/* Header */}
      <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-[#0f766e]" />
          <div>
            <h3 className="text-xs font-bold text-[#111827]">
              ওয়ার্কশপ টুলস ও IC-ল্যাব ইকুইপমেন্ট অ্যাসেট রেজিস্টার
            </h3>
            <p className="text-[11px] text-[#4b5563]">
              মাইক্রোস্কোপ, হট এয়ার, ডিসি সাপ্লাই ও মেশিন ইনভেস্টমেন্ট, ওয়ারেন্টি ও মেনটেন্যান্স ট্র্যাকার
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {assets.length === 0 && (
            <button
              type="button"
              onClick={handleLoadStarter}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs text-[#0f766e] border-[#99f6e4] bg-[#f0fdfa]"
              id="assets-load-starter-btn"
            >
              <Sparkles className="w-3.5 h-3.5" />
              স্টার্টার ল্যাব টুলস লোড
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={assets.length === 0}
            className="ledger-btn-secondary py-1.5 px-2.5 text-xs disabled:opacity-50"
            id="assets-export-csv-btn"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="ledger-btn-primary py-1.5 px-2.5 text-xs"
            id="assets-add-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            নতুন টুলস যোগ
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#e5e7eb]">
        <div className="p-3 border-b border-r lg:border-b-0 border-[#e5e7eb]">
          <div className="text-[11px] text-[#4b5563]">সক্রিয় টুলস / মেশিন</div>
          <div className="num text-lg font-bold text-[#111827] mt-0.5">
            {summary.activeAssets + summary.needsServiceCount}টি{" "}
            <span className="text-[11px] font-normal text-[#6b7280]">
              (মোট {summary.totalAssets})
            </span>
          </div>
        </div>
        <div className="p-3 border-b lg:border-b-0 lg:border-r border-[#e5e7eb]">
          <div className="text-[11px] text-[#4b5563]">মোট ইকুইপমেন্ট মূলধন</div>
          <div className="num text-lg font-bold text-[#0f766e] mt-0.5">
            {formatBDT(summary.totalCapitalInvested)}
          </div>
        </div>
        <div className="p-3 border-r border-[#e5e7eb]">
          <div className="text-[11px] text-[#4b5563]">ওয়ারেন্টি সক্রিয়</div>
          <div className="num text-lg font-bold text-[#15803d] mt-0.5">
            {summary.underWarrantyCount}টি
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#4b5563]">মেনটেন্যান্স / সার্ভিস বাকি</div>
          <div
            className={`num text-lg font-bold mt-0.5 ${
              summary.serviceDueCount > 0 ? "text-[#b91c1c]" : "text-[#15803d]"
            }`}
          >
            {summary.serviceDueCount}টি
          </div>
        </div>
      </div>

      {/* Collapsible Add / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-4 border-b border-[#d1d5db] bg-[#f9fafb] space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-[#111827]">
              {editingId ? `টুলস এডিট — ${editingId}` : "নতুন ওয়ার্কশপ টুলস / মেশিন যোগ করুন"}
            </h4>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1 text-[#4b5563] hover:text-[#111827] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-5">
              <label className="block font-semibold text-[#374151] mb-1">
                টুলস / মেশিনের নাম *
              </label>
              <input
                type="text"
                className="ledger-input bg-white"
                placeholder="যেমন: হট এয়ার স্টেশন / মাইক্রোস্কোপ"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block font-semibold text-[#374151] mb-1">
                ক্যাটাগরি
              </label>
              <select
                className="ledger-select w-full bg-white"
                value={category}
                onChange={(e) => setCategory(e.target.value as AssetCategory)}
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {ASSET_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block font-semibold text-[#374151] mb-1">
                ব্র্যান্ড ও মডেল
              </label>
              <input
                type="text"
                className="ledger-input bg-white"
                placeholder="Quick 861DW / Relife M-11"
                value={brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="block font-semibold text-[#374151] mb-1">
                ক্রয়মূল্য (৳)
              </label>
              <input
                type="number"
                min="0"
                className="ledger-input bg-white num"
                value={purchaseCost}
                onChange={(e) => setPurchaseCost(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-[#374151] mb-1">
                ক্রয়ের তারিখ
              </label>
              <input
                type="date"
                className="ledger-input bg-white num"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-[#374151] mb-1">
                ওয়ারেন্টি (মাস)
              </label>
              <input
                type="number"
                min="0"
                className="ledger-input bg-white num"
                value={warrantyMonths}
                onChange={(e) => setWarrantyMonths(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-[#374151] mb-1">
                সার্ভিস বিরতি (দিন)
              </label>
              <input
                type="number"
                min="0"
                className="ledger-input bg-white num"
                value={serviceIntervalDays}
                onChange={(e) => setServiceIntervalDays(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-[#374151] mb-1">
                অবস্থা (Status)
              </label>
              <select
                className="ledger-select w-full bg-white"
                value={status}
                onChange={(e) => setStatus(e.target.value as AssetStatus)}
              >
                <option value="active">সচল</option>
                <option value="needs_service">সার্ভিস দরকার</option>
                <option value="retired">অব্যবহৃত / বাতিল</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="block font-semibold text-[#374151] mb-1">
                সর্বশেষ সার্ভিস তারিখ
              </label>
              <input
                type="date"
                className="ledger-input bg-white num"
                value={lastServicedDate}
                onChange={(e) => setLastServicedDate(e.target.value)}
              />
            </div>
            <div className="sm:col-span-9">
              <label className="block font-semibold text-[#374151] mb-1">
                মেনটেন্যান্স / সাপ্লায়ার নোট
              </label>
              <input
                type="text"
                className="ledger-input bg-white"
                placeholder="যেমন: মোতালেব প্লাজা থেকে কেনা, নজল ক্যালিব্রেশন"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {!editingId ? (
              <label className="inline-flex items-center gap-2 text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={logExpenseToCashbook}
                  onChange={(e) => setLogExpenseToCashbook(e.target.checked)}
                  className="accent-[#0f766e]"
                />
                <span>
                  ক্রয়মূল্য ({formatBDT(Number(purchaseCost) || 0)}) ক্যাশবুকে টুলস খরচ হিসেবে যোগ করুন
                </span>
              </label>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="ledger-btn-secondary py-1.5"
              >
                বাতিল
              </button>
              <button type="submit" className="ledger-btn-primary py-1.5">
                {editingId ? "আপডেট করুন" : "রেজিস্টারে সেভ করুন"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      {assets.length > 0 && (
        <div className="p-3 border-b border-[#e5e7eb] flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 text-xs"
              placeholder="টুলস নাম, ব্র্যান্ড বা ID খুঁজুন..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="ledger-select text-xs"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as AssetCategory | "ALL")
            }
          >
            <option value="ALL">সব ক্যাটাগরি</option>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {ASSET_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <select
            className="ledger-select text-xs"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as AssetStatus | "ALL")
            }
          >
            <option value="ALL">সব স্ট্যাটাস</option>
            <option value="active">সচল</option>
            <option value="needs_service">সার্ভিস দরকার</option>
            <option value="retired">অব্যবহৃত / বাতিল</option>
          </select>
        </div>
      )}

      {/* Dense Assets Table */}
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[#6b7280]">
            {assets.length === 0
              ? 'এখনো কোনো ওয়ার্কশপ টুলস যোগ করা হয়নি — উপরে "স্টার্টার ল্যাব টুলস লোড" বা "নতুন টুলস যোগ" বাটনে ক্লিক করুন।'
              : "ফিল্টারের সাথে মিলে এমন কোনো টুলস পাওয়া যায়নি।"}
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] font-semibold text-[#4b5563]">
                <th className="py-2 px-3">ID</th>
                <th className="py-2 px-3">টুলস ও ব্র্যান্ড</th>
                <th className="py-2 px-2">ক্যাটাগরি</th>
                <th className="py-2 px-2 text-right">ক্রয়মূল্য</th>
                <th className="py-2 px-2 text-center">ওয়ারেন্টি</th>
                <th className="py-2 px-2 text-center">পরবর্তী সার্ভিস</th>
                <th className="py-2 px-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {filtered.map((asset) => {
                const due = isServiceDue(asset, today);
                const nextSvc = computeNextServiceDate(asset);
                const warrantyLeft = computeWarrantyRemainingDays(asset, today);
                return (
                  <tr
                    key={asset.id}
                    className={
                      asset.status === "retired"
                        ? "bg-[#f9fafb] text-[#6b7280]"
                        : due
                        ? "bg-[#fffbeb]/60"
                        : "hover:bg-[#f9fafb]"
                    }
                  >
                    <td className="py-2 px-3 font-mono font-semibold text-[#0f766e] whitespace-nowrap">
                      {asset.id}
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-[#111827]">
                        {asset.name}
                      </div>
                      <div className="text-[11px] text-[#4b5563]">
                        {asset.brandModel || "—"}
                        {asset.notes ? ` · ${asset.notes}` : ""}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-[#4b5563] whitespace-nowrap">
                      {ASSET_CATEGORY_LABELS[asset.category]}
                    </td>
                    <td className="py-2 px-2 text-right num font-semibold text-[#111827] whitespace-nowrap">
                      {formatBDT(asset.purchaseCost)}
                      <div className="text-[10px] font-normal text-[#6b7280]">
                        {asset.purchaseDate}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-center num whitespace-nowrap">
                      {warrantyLeft > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-[3px] border border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] text-[10px] font-semibold">
                          {warrantyLeft} দিন বাকি
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#6b7280]">শেষ / নেই</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center num whitespace-nowrap">
                      {asset.status === "retired" ? (
                        <span className="text-[10px] text-[#6b7280]">
                          {ASSET_STATUS_LABELS.retired}
                        </span>
                      ) : due ? (
                        <span className="px-1.5 py-0.5 rounded-[3px] border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] text-[10px] font-bold">
                          সার্ভিস বাকি {nextSvc ? `(${nextSvc})` : ""}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#374151]">
                          {nextSvc || "—"}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {asset.status !== "retired" && (
                          <button
                            type="button"
                            onClick={() => handleMarkServicedToday(asset)}
                            className="p-1.5 border border-[#bbf7d0] rounded-[4px] bg-[#f0fdf4] hover:bg-[#dcfce7] text-[#15803d] cursor-pointer"
                            title="আজ সার্ভিস/ক্যালিব্রেশন সম্পন্ন হিসেবে চিহ্নিত করুন"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditForm(asset)}
                          className="p-1.5 border border-[#d1d5db] rounded-[4px] bg-white hover:bg-[#f3f4f6] text-[#4b5563] cursor-pointer"
                          title="এডিট"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(asset)}
                          className="p-1.5 border border-[#fecaca] rounded-[4px] bg-[#fef2f2] hover:bg-[#fee2e2] text-[#b91c1c] cursor-pointer"
                          title="মুছে ফেলুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

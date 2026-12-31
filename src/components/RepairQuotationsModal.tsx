"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  QUOTE_STATUSES,
  QUOTE_STATUS_LABELS,
  QuoteChannel,
  QuoteStatus,
  RepairQuotation,
  buildQuotationWhatsAppUrl,
  buildQuotationsCsv,
  computeQuotationSummary,
  createRepairQuotation,
  filterRepairQuotations,
  getQuoteDaysLeft,
  getQuoteEstimatedProfit,
  getQuoteMarginPct,
  loadRepairQuotations,
  resolveEffectiveQuoteStatus,
  saveRepairQuotations,
} from "@/lib/repairQuotations";

interface RepairQuotationsModalProps {
  open: boolean;
  onClose: () => void;
  onPendingCountChange?: (pendingCount: number) => void;
}

const STATUS_BADGE_CLASS: Record<QuoteStatus, string> = {
  draft: "bg-[#f3f4f6] text-[#374151] border-[#d1d5db]",
  sent: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  approved: "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]",
  declined: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
  expired: "bg-[#f3f4f6] text-[#6b7280] border-[#d1d5db]",
};

export function RepairQuotationsModal({
  open,
  onClose,
  onPendingCountChange,
}: RepairQuotationsModalProps) {
  const { settings, showToast } = useLedger();

  const [entries, setEntries] = useState<RepairQuotation[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    QuoteStatus | "ALL" | "PENDING"
  >("ALL");
  const [channelFilter, setChannelFilter] = useState<QuoteChannel | "ALL">(
    "ALL"
  );

  // Add/Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<RepairQuotation | null>(
    null
  );
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [channel, setChannel] = useState<QuoteChannel>("b2b");
  const [deviceModel, setDeviceModel] = useState("");
  const [problemSummary, setProblemSummary] = useState("");
  const [estimatedPartsCost, setEstimatedPartsCost] = useState("0");
  const [quotedCharge, setQuotedCharge] = useState("");
  const [warrantyDays, setWarrantyDays] = useState("7");
  const [validDays, setValidDays] = useState("7");
  const [status, setStatus] = useState<QuoteStatus>("sent");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const today = todayDateKey();

  useEffect(() => {
    if (!open) return;
    const loaded = loadRepairQuotations();
    setEntries(loaded);
    onPendingCountChange?.(computeQuotationSummary(loaded, today).pendingCount);
  }, [open, today, onPendingCountChange]);

  const persistEntries = (next: RepairQuotation[]) => {
    setEntries(next);
    saveRepairQuotations(next);
    onPendingCountChange?.(computeQuotationSummary(next, today).pendingCount);
  };

  const summary = useMemo(
    () => computeQuotationSummary(entries, today),
    [entries, today]
  );
  const filtered = useMemo(
    () =>
      filterRepairQuotations(
        entries,
        query,
        statusFilter,
        channelFilter,
        today
      ),
    [entries, query, statusFilter, channelFilter, today]
  );

  const resetForm = () => {
    setEditingEntry(null);
    setCustomerName("");
    setCustomerPhone("");
    setChannel("b2b");
    setDeviceModel("");
    setProblemSummary("");
    setEstimatedPartsCost("0");
    setQuotedCharge("");
    setWarrantyDays("7");
    setValidDays("7");
    setStatus("sent");
    setNotes("");
    setFormError(null);
  };

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (entry: RepairQuotation) => {
    setEditingEntry(entry);
    setCustomerName(entry.customer_name);
    setCustomerPhone(entry.customer_phone);
    setChannel(entry.channel);
    setDeviceModel(entry.device_model);
    setProblemSummary(entry.problem_summary);
    setEstimatedPartsCost(String(entry.estimated_parts_cost));
    setQuotedCharge(String(entry.quoted_charge));
    setWarrantyDays(String(entry.warranty_days));
    setValidDays(String(entry.valid_days));
    setStatus(entry.status);
    setNotes(entry.notes);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!customerName.trim() || !deviceModel.trim() || !problemSummary.trim()) {
      setFormError("কাস্টমার/পার্টনারের নাম, ডিভাইস মডেল এবং কাজের বিবরণ লিখুন।");
      return;
    }
    const charge = Math.max(0, Math.round(Number(quotedCharge) || 0));
    if (charge <= 0) {
      setFormError("কোটেশন বিল ০ টাকার বেশি হতে হবে।");
      return;
    }
    const partsCost = Math.max(0, Math.round(Number(estimatedPartsCost) || 0));
    const wDays = Math.max(0, Math.round(Number(warrantyDays) || 0));
    const vDays = Math.max(1, Math.round(Number(validDays) || 7));

    if (editingEntry) {
      const updated = entries.map((item) =>
        item.id === editingEntry.id
          ? {
              ...item,
              customer_name: customerName.trim(),
              customer_phone: customerPhone.trim(),
              channel,
              device_model: deviceModel.trim(),
              problem_summary: problemSummary.trim(),
              estimated_parts_cost: partsCost,
              quoted_charge: charge,
              warranty_days: wDays,
              valid_days: vDays,
              status,
              notes: notes.trim(),
              updated_at: new Date().toISOString(),
            }
          : item
      );
      persistEntries(updated);
      showToast(`কোটেশন আপডেট হয়েছে: ${editingEntry.id}`);
    } else {
      const created = createRepairQuotation(
        {
          customer_name: customerName,
          customer_phone: customerPhone,
          channel,
          device_model: deviceModel,
          problem_summary: problemSummary,
          estimated_parts_cost: partsCost,
          quoted_charge: charge,
          warranty_days: wDays,
          valid_days: vDays,
          status,
          notes,
        },
        entries,
        today
      );
      persistEntries([created, ...entries]);
      showToast(`নতুন রিপেয়ার কোটেশন তৈরি হয়েছে: ${created.id}`);
    }

    setFormOpen(false);
    resetForm();
  };

  const handleStatusChange = (
    entry: RepairQuotation,
    nextStatus: QuoteStatus
  ) => {
    const updated = entries.map((item) =>
      item.id === entry.id
        ? { ...item, status: nextStatus, updated_at: new Date().toISOString() }
        : item
    );
    persistEntries(updated);
    showToast(`${entry.id} স্ট্যাটাস: ${QUOTE_STATUS_LABELS[nextStatus]}`);
  };

  const handleDeleteEntry = (entry: RepairQuotation) => {
    const updated = entries.filter((item) => item.id !== entry.id);
    persistEntries(updated);
    showToast(`কোটেশন মুছে ফেলা হয়েছে: ${entry.id}`);
  };

  const handleExportCsv = () => {
    const csv = buildQuotationsCsv(entries, today);
    const filename = `mobile-doctor-quotations-${today}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`কোটেশন তালিকা CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="রিপেয়ার কোটেশন ও এস্টিমেট রেজিস্টার"
    >
      <div className="w-full max-w-5xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-sm font-bold text-[#111827]">
                কাস্টমার ও B2B রিপেয়ার কোটেশন ও এস্টিমেট খাতা
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                কাজের আগে সম্ভাব্য বিল ও ওয়ারেন্টি WhatsApp-এ পাঠানো এবং অনুমোদন (Approval) ট্র্যাকিং
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={entries.length === 0}
              className="ledger-btn-secondary text-xs py-1 px-2.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : openNewForm())}
              className="ledger-btn-primary text-xs py-1 px-2.5"
              id="add-quotation-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              {formOpen ? "ফর্ম বন্ধ করুন" : "নতুন কোটেশন"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#4b5563] hover:text-[#111827] ml-1"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#e5e7eb] border-b border-[#d1d5db] bg-white">
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">অনুমোদনের অপেক্ষায় (Pending)</div>
            <div className="num text-lg font-bold text-[#b45309] mt-0.5">
              {summary.pendingCount}টি ({formatBDT(summary.pendingValue)})
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              মোট কোটেশন: {summary.totalQuotes}টি
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">অনুমোদিত কোটেশন (Approved)</div>
            <div className="num text-lg font-bold text-[#15803d] mt-0.5">
              {formatBDT(summary.approvedValue)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              {summary.approvedCount}টি কাজ কনফার্ম হয়েছে
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">কনভার্সন রেট (Approval %)</div>
            <div className="num text-lg font-bold text-[#0f766e] mt-0.5">
              {summary.conversionRatePct}%
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              সিদ্ধান্ত হওয়া কোটেশনের অনুমোদন হার
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">গড় প্রফিট মার্জিন</div>
            <div className="num text-lg font-bold text-[#111827] mt-0.5">
              {summary.avgMarginPct}%
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              বিল − আনুমানিক পার্টস খরচ
            </div>
          </div>
        </div>

        {/* Inline Add/Edit Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveEntry}
            className="border-b border-[#d1d5db] bg-[#f9fafb] p-4 space-y-3 text-xs"
          >
            <h4 className="font-bold text-[#111827]">
              {editingEntry
                ? `কোটেশন এডিট — ${editingEntry.id}`
                : "নতুন রিপেয়ার এস্টিমেট / কোটেশন তৈরি করুন"}
            </h4>

            {formError && (
              <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  চ্যানেল
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as QuoteChannel)}
                >
                  <option value="b2b">B2B পার্টনার দোকান</option>
                  <option value="retail">রিটেইল কাস্টমার</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  কাস্টমার / দোকানের নাম <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: রহমান টেলিকম"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ফোন নম্বর (WhatsApp)
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white num"
                  placeholder="017XXXXXXXX"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ডিভাইস মডেল <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: Poco X3 Pro"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  সমস্যা ও প্রস্তাবিত কাজ <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: CPU + RAM Reball / OLED Display Change"
                  value={problemSummary}
                  onChange={(e) => setProblemSummary(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  নোট / শর্তাবলী
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: ডেড রিস্ক কাস্টমারের, ১ দিন সময় লাগবে"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  আনুমানিক পার্টস খরচ (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num"
                  value={estimatedPartsCost}
                  onChange={(e) => setEstimatedPartsCost(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  কোটেশন বিল (৳) <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  className="ledger-input bg-white num font-semibold"
                  placeholder="2500"
                  value={quotedCharge}
                  onChange={(e) => setQuotedCharge(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ওয়ারেন্টি (দিন)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num"
                  value={warrantyDays}
                  onChange={(e) => setWarrantyDays(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  কোটেশন মেয়াদ (দিন)
                </label>
                <input
                  type="number"
                  min="1"
                  className="ledger-input bg-white num"
                  value={validDays}
                  onChange={(e) => setValidDays(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  স্ট্যাটাস
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as QuoteStatus)}
                >
                  {QUOTE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {QUOTE_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="text-[11px] text-[#4b5563] num">
                আনুমানিক লাভ:{" "}
                <strong className="text-[#15803d]">
                  {formatBDT(
                    (Number(quotedCharge) || 0) - (Number(estimatedPartsCost) || 0)
                  )}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    resetForm();
                  }}
                  className="ledger-btn-secondary py-1.5"
                >
                  বাতিল
                </button>
                <button type="submit" className="ledger-btn-primary py-1.5">
                  {editingEntry ? "আপডেট করুন" : "কোটেশন সেভ করুন"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter & Search Bar */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: "সব" },
                { id: "PENDING", label: `অপেক্ষমান (${summary.pendingCount})` },
                { id: "approved", label: "অনুমোদিত" },
                { id: "declined", label: "বাতিল" },
                { id: "expired", label: "মেয়াদোত্তীর্ণ" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2 py-1 rounded-[4px] text-[11px] font-semibold border cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-[#0f766e] text-white border-[#0f766e]"
                    : "bg-white text-[#374151] border-[#d1d5db] hover:bg-[#f9fafb]"
                }`}
              >
                {tab.label}
              </button>
            ))}
            <select
              className="ledger-select text-xs py-1 ml-1"
              value={channelFilter}
              onChange={(e) =>
                setChannelFilter(e.target.value as QuoteChannel | "ALL")
              }
            >
              <option value="ALL">সব চ্যানেল</option>
              <option value="b2b">শুধু B2B পার্টনার</option>
              <option value="retail">শুধু রিটেইল</option>
            </select>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 py-1 text-xs"
              placeholder="QT আইডি, নাম, মডেল বা সমস্যা..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto max-h-[55vh] ledger-scroll">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#6b7280]">
              কোনো কোটেশন পাওয়া যায়নি। নতুন এস্টিমেট পাঠাতে{" "}
              <strong className="text-[#111827]">“নতুন কোটেশন”</strong> বাটনে ক্লিক করুন।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs min-w-[840px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151] sticky top-0">
                  <th className="py-2 px-3">আইডি ও কাস্টমার</th>
                  <th className="py-2 px-2">ডিভাইস ও কাজ</th>
                  <th className="py-2 px-2 text-right">বিল / মার্জিন</th>
                  <th className="py-2 px-2">স্ট্যাটাস ও মেয়াদ</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filtered.map((entry) => {
                  const effective = resolveEffectiveQuoteStatus(entry, today);
                  const daysLeft = getQuoteDaysLeft(entry, today);
                  const profit = getQuoteEstimatedProfit(entry);
                  const margin = getQuoteMarginPct(entry);
                  const waUrl = buildQuotationWhatsAppUrl(
                    entry,
                    settings.shop_name
                  );

                  return (
                    <tr key={entry.id} className="hover:bg-[#f9fafb] align-top">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#0f766e]">
                            {entry.id}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded-[3px] border text-[10px] font-bold ${
                              entry.channel === "b2b"
                                ? "bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]"
                                : "bg-[#f3f4f6] text-[#374151] border-[#d1d5db]"
                            }`}
                          >
                            {entry.channel === "b2b" ? "B2B" : "রিটেইল"}
                          </span>
                        </div>
                        <div className="font-semibold text-[#111827] mt-0.5">
                          {entry.customer_name}
                        </div>
                        <div className="text-[10px] text-[#4b5563] num">
                          {entry.customer_phone || "ফোন নেই"} · {entry.created_date}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 max-w-[260px]">
                        <div className="font-semibold text-[#111827]">
                          {entry.device_model}
                        </div>
                        <div className="text-[#374151]">
                          {entry.problem_summary}
                        </div>
                        {entry.notes && (
                          <div className="text-[10px] text-[#6b7280] mt-0.5">
                            {entry.notes}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2 text-right num whitespace-nowrap">
                        <div className="font-bold text-[#111827]">
                          {formatBDT(entry.quoted_charge)}
                        </div>
                        <div className="text-[10px] text-[#15803d] font-semibold">
                          লাভ: {formatBDT(profit)} ({margin}%)
                        </div>
                        <div className="text-[10px] text-[#4b5563]">
                          ওয়ারেন্টি: {entry.warranty_days} দিন
                        </div>
                      </td>

                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[4px] border text-[10px] font-bold ${STATUS_BADGE_CLASS[effective]}`}
                        >
                          {QUOTE_STATUS_LABELS[effective]}
                        </span>
                        {(effective === "draft" || effective === "sent") &&
                          daysLeft !== null && (
                            <div className="text-[10px] text-[#4b5563] num mt-1">
                              মেয়াদ বাকি: {daysLeft} দিন
                            </div>
                          )}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(effective === "draft" || effective === "sent") && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStatusChange(entry, "approved")
                                }
                                className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[4px] border border-[#bbf7d0] bg-[#ecfdf5] text-[#15803d] hover:bg-[#dcfce7] text-[10px] font-bold cursor-pointer"
                                title="অনুমোদিত হিসেবে চিহ্নিত করুন"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                অনুমোদিত
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStatusChange(entry, "declined")
                                }
                                className="p-1 rounded-[4px] border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer"
                                title="বাতিল / কাস্টমার না করেছে"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] hover:bg-[#dcfce7]"
                              title="WhatsApp-এ কোটেশন পাঠান"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditForm(entry)}
                            className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f3f4f6] cursor-pointer"
                            title="এডিট"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry)}
                            className="p-1 rounded-[4px] border border-[#fecaca] bg-white text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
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
      </div>
    </div>
  );
}

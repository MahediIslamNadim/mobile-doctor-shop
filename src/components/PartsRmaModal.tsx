"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  PartsRmaEntry,
  RMA_DEFECT_REASONS,
  RMA_DEFECT_REASON_LABELS,
  RMA_STATUSES,
  RMA_STATUS_LABELS,
  RmaDefectReason,
  RmaStatus,
  buildPartsRmaCsv,
  buildSupplierRmaWhatsAppUrl,
  computePartsRmaSummary,
  createPartsRmaEntry,
  filterPartsRma,
  getRmaClaimAmount,
  getWarrantyDaysLeft,
  isRmaOpen,
  loadPartsRma,
  savePartsRma,
} from "@/lib/partsRma";

interface PartsRmaModalProps {
  open: boolean;
  onClose: () => void;
  onOpenCountChange?: (openCount: number, expiringSoonCount: number) => void;
}

const STATUS_BADGE_CLASS: Record<RmaStatus, string> = {
  pending_send: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  sent_to_supplier: "bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]",
  replaced: "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]",
  refunded: "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]",
  rejected: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
};

export function PartsRmaModal({
  open,
  onClose,
  onOpenCountChange,
}: PartsRmaModalProps) {
  const { settings, showToast } = useLedger();

  const [entries, setEntries] = useState<PartsRmaEntry[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<RmaStatus | "ALL" | "OPEN">(
    "ALL"
  );

  // Add/Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<PartsRmaEntry | null>(null);
  const [partName, setPartName] = useState("");
  const [deviceModel, setDeviceModel] = useState("");
  const [defectReason, setDefectReason] =
    useState<RmaDefectReason>("touch_dead");
  const [supplierName, setSupplierName] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [invoiceRef, setInvoiceRef] = useState("");
  const [qty, setQty] = useState("1");
  const [unitCost, setUnitCost] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(todayDateKey());
  const [warrantyDays, setWarrantyDays] = useState("7");
  const [status, setStatus] = useState<RmaStatus>("pending_send");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const today = todayDateKey();

  useEffect(() => {
    if (!open) return;
    const loaded = loadPartsRma();
    setEntries(loaded);
    const s = computePartsRmaSummary(loaded, today);
    onOpenCountChange?.(s.openCount, s.expiringSoonCount);
  }, [open, today, onOpenCountChange]);

  const persistEntries = (next: PartsRmaEntry[]) => {
    setEntries(next);
    savePartsRma(next);
    const s = computePartsRmaSummary(next, today);
    onOpenCountChange?.(s.openCount, s.expiringSoonCount);
  };

  const summary = useMemo(
    () => computePartsRmaSummary(entries, today),
    [entries, today]
  );
  const filtered = useMemo(
    () => filterPartsRma(entries, query, statusFilter),
    [entries, query, statusFilter]
  );

  const resetForm = () => {
    setEditingEntry(null);
    setPartName("");
    setDeviceModel("");
    setDefectReason("touch_dead");
    setSupplierName("");
    setSupplierPhone("");
    setInvoiceRef("");
    setQty("1");
    setUnitCost("");
    setPurchaseDate(today);
    setWarrantyDays("7");
    setStatus("pending_send");
    setNotes("");
    setFormError(null);
  };

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (entry: PartsRmaEntry) => {
    setEditingEntry(entry);
    setPartName(entry.part_name);
    setDeviceModel(entry.device_model);
    setDefectReason(entry.defect_reason);
    setSupplierName(entry.supplier_name);
    setSupplierPhone(entry.supplier_phone);
    setInvoiceRef(entry.invoice_ref);
    setQty(String(entry.qty));
    setUnitCost(String(entry.unit_cost));
    setPurchaseDate(entry.purchase_date);
    setWarrantyDays(String(entry.warranty_days));
    setStatus(entry.status);
    setNotes(entry.notes);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!partName.trim() || !supplierName.trim()) {
      setFormError("পার্টসের নাম এবং সাপ্লায়ারের নাম অবশ্যই লিখুন।");
      return;
    }

    const parsedQty = Math.max(1, Math.round(Number(qty) || 1));
    const parsedCost = Math.max(0, Math.round(Number(unitCost) || 0));
    const parsedWarranty = Math.max(0, Math.round(Number(warrantyDays) || 0));

    if (editingEntry) {
      const updated = entries.map((item) =>
        item.id === editingEntry.id
          ? {
              ...item,
              part_name: partName.trim(),
              device_model: deviceModel.trim(),
              defect_reason: defectReason,
              supplier_name: supplierName.trim(),
              supplier_phone: supplierPhone.trim(),
              invoice_ref: invoiceRef.trim(),
              qty: parsedQty,
              unit_cost: parsedCost,
              purchase_date: purchaseDate || today,
              warranty_days: parsedWarranty,
              status,
              notes: notes.trim(),
              updated_at: new Date().toISOString(),
            }
          : item
      );
      persistEntries(updated);
      showToast(`RMA রেকর্ড আপডেট হয়েছে: ${editingEntry.id}`);
    } else {
      const created = createPartsRmaEntry(
        {
          part_name: partName,
          device_model: deviceModel,
          defect_reason: defectReason,
          supplier_name: supplierName,
          supplier_phone: supplierPhone,
          invoice_ref: invoiceRef,
          qty: parsedQty,
          unit_cost: parsedCost,
          purchase_date: purchaseDate || today,
          warranty_days: parsedWarranty,
          status,
          notes,
        },
        entries,
        today
      );
      persistEntries([created, ...entries]);
      showToast(`নতুন পার্টস রিটার্ন (RMA) যুক্ত হয়েছে: ${created.id}`);
    }

    setFormOpen(false);
    resetForm();
  };

  const handleStatusChange = (entry: PartsRmaEntry, nextStatus: RmaStatus) => {
    const updated = entries.map((item) =>
      item.id === entry.id
        ? { ...item, status: nextStatus, updated_at: new Date().toISOString() }
        : item
    );
    persistEntries(updated);
    showToast(`${entry.id} স্ট্যাটাস: ${RMA_STATUS_LABELS[nextStatus]}`);
  };

  const handleDeleteEntry = (entry: PartsRmaEntry) => {
    const updated = entries.filter((item) => item.id !== entry.id);
    persistEntries(updated);
    showToast(`RMA রেকর্ড মুছে ফেলা হয়েছে: ${entry.id}`);
  };

  const handleExportCsv = () => {
    const csv = buildPartsRmaCsv(entries);
    const filename = `mobile-doctor-parts-rma-${today}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`পার্টস RMA তালিকা CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="ডিফেক্টিভ পার্টস রিটার্ন ও সাপ্লায়ার RMA ট্র্যাকার"
    >
      <div className="w-full max-w-5xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-sm font-bold text-[#111827]">
                ডিফেক্টিভ পার্টস রিটার্ন ও সাপ্লায়ার RMA ট্র্যাকার
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                ত্রুটিযুক্ত ডিসপ্লে, ব্যাটারি ও পার্টসের সাপ্লায়ার রিপ্লেসমেন্ট ওয়ারেন্টি ও ক্লেইম খাতা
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
              id="add-parts-rma-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              {formOpen ? "ফর্ম বন্ধ করুন" : "নতুন RMA রিটার্ন"}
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
            <div className="text-[11px] text-[#4b5563]">চলমান RMA ক্লেইম</div>
            <div className="num text-lg font-bold text-[#111827] mt-0.5">
              {summary.openCount}টি
            </div>
            <div
              className={`text-[10px] mt-0.5 font-medium ${
                summary.expiringSoonCount > 0
                  ? "text-[#b91c1c]"
                  : "text-[#6b7280]"
              }`}
            >
              {summary.expiringSoonCount > 0
                ? `সতর্কতা: ${summary.expiringSoonCount}টির ওয়ারেন্টি শেষের পথে`
                : `মোট নথিভুক্ত: ${summary.totalClaims}টি`}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">আটকে থাকা মূলধন (Open)</div>
            <div className="num text-lg font-bold text-[#b45309] mt-0.5">
              {formatBDT(summary.openClaimValue)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              সাপ্লায়ার থেকে প্রাপ্য মূল্য
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">উদ্ধারকৃত (Replaced/Refund)</div>
            <div className="num text-lg font-bold text-[#15803d] mt-0.5">
              {formatBDT(summary.recoveredValue)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              সফল রিপ্লেসমেন্ট বা ক্যাশ ফেরত
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">বাতিল / লোকসান (Rejected)</div>
            <div className="num text-lg font-bold text-[#b91c1c] mt-0.5">
              {formatBDT(summary.rejectedLoss)}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              রিপ্লেস না পাওয়া ডিফেক্টিভ পার্টস
            </div>
          </div>
        </div>

        {/* Add / Edit Inline Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveEntry}
            className="border-b border-[#d1d5db] bg-[#f9fafb] p-4 space-y-3 text-xs"
          >
            <h4 className="font-bold text-[#111827]">
              {editingEntry
                ? `RMA এডিট — ${editingEntry.id}`
                : "নতুন ডিফেক্টিভ পার্টস রিটার্ন (RMA) এন্ট্রি"}
            </h4>

            {formError && (
              <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  পার্টসের নাম <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: Redmi Note 11 OLED Display"
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ডিভাইস মডেল
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: Redmi Note 11"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ত্রুটির ধরন (Defect)
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={defectReason}
                  onChange={(e) =>
                    setDefectReason(e.target.value as RmaDefectReason)
                  }
                >
                  {RMA_DEFECT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {RMA_DEFECT_REASON_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  সাপ্লায়ার / পাইকারি দোকান <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: মোতালেব পার্টস হাউস"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  সাপ্লায়ার ফোন (WhatsApp)
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white num"
                  placeholder="017XXXXXXXX"
                  value={supplierPhone}
                  onChange={(e) => setSupplierPhone(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  মেমো / ইনভয়েস নম্বর
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white font-mono"
                  placeholder="যেমন: INV-881"
                  value={invoiceRef}
                  onChange={(e) => setInvoiceRef(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  সংখ্যা (Qty)
                </label>
                <input
                  type="number"
                  min="1"
                  className="ledger-input bg-white num"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  প্রতি পিস ক্রয়মূল্য (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num"
                  placeholder="2200"
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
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
                <label className="block font-semibold text-[#111827] mb-1">
                  রিপ্লেস ওয়ারেন্টি (দিন)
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
                  স্ট্যাটাস
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as RmaStatus)}
                >
                  {RMA_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {RMA_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex-1 min-w-[220px]">
                <label className="block font-semibold text-[#111827] mb-1">
                  অতিরিক্ত নোট (কুরিয়ার / সিল / মন্তব্য)
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: স্টিকার অক্ষত আছে, সুন্দরবন কুরিয়ারে পাঠানো হয়েছে..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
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
                  {editingEntry ? "আপডেট করুন" : "RMA সংরক্ষণ করুন"}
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
                { id: "OPEN", label: `চলমান (${summary.openCount})` },
                { id: "pending_send", label: "পাঠানো বাকি" },
                { id: "sent_to_supplier", label: "সাপ্লায়ারে" },
                { id: "replaced", label: "রিপ্লেসড" },
                { id: "refunded", label: "টাকা ফেরত" },
                { id: "rejected", label: "রিজেক্ট" },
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
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 py-1 text-xs"
              placeholder="RMA আইডি, পার্টস, সাপ্লায়ার বা মেমো..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto max-h-[55vh] ledger-scroll">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#6b7280]">
              কোনো ডিফেক্টিভ পার্টস রিটার্ন (RMA) পাওয়া যায়নি। ত্রুটিযুক্ত পার্টস এলে{" "}
              <strong className="text-[#111827]">“নতুন RMA রিটার্ন”</strong> বাটনে ক্লিক করে নথিভুক্ত করুন।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs min-w-[840px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151] sticky top-0">
                  <th className="py-2 px-3">RMA ও পার্টস</th>
                  <th className="py-2 px-2">সাপ্লায়ার ও মেমো</th>
                  <th className="py-2 px-2">ত্রুটি ও ওয়ারেন্টি</th>
                  <th className="py-2 px-2 text-right">ক্লেইম মূল্য</th>
                  <th className="py-2 px-2">স্ট্যাটাস</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filtered.map((entry) => {
                  const claimAmount = getRmaClaimAmount(entry);
                  const daysLeft = getWarrantyDaysLeft(entry, today);
                  const openState = isRmaOpen(entry.status);
                  const waUrl = buildSupplierRmaWhatsAppUrl(
                    entry,
                    settings.shop_name
                  );

                  return (
                    <tr key={entry.id} className="hover:bg-[#f9fafb] align-top">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-[#0f766e]">
                          {entry.id}
                        </div>
                        <div className="font-semibold text-[#111827] mt-0.5">
                          {entry.part_name}
                        </div>
                        {entry.device_model && (
                          <div className="text-[10px] text-[#4b5563]">
                            মডেল: {entry.device_model}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-[#111827]">
                          {entry.supplier_name}
                        </div>
                        <div className="text-[10px] text-[#4b5563] num">
                          {entry.supplier_phone || "ফোন নেই"}
                          {entry.invoice_ref ? ` · #${entry.invoice_ref}` : ""}
                        </div>
                        <div className="text-[10px] text-[#6b7280] num">
                          ক্রয়: {entry.purchase_date}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 max-w-[210px]">
                        <div className="text-[#111827] font-medium">
                          {RMA_DEFECT_REASON_LABELS[entry.defect_reason]}
                        </div>
                        {openState && daysLeft !== null && (
                          <div
                            className={`inline-flex items-center gap-1 mt-1 text-[10px] font-bold num ${
                              daysLeft < 0
                                ? "text-[#b91c1c]"
                                : daysLeft <= 2
                                ? "text-[#b45309]"
                                : "text-[#15803d]"
                            }`}
                          >
                            {daysLeft <= 2 && (
                              <AlertTriangle className="w-3 h-3" />
                            )}
                            {daysLeft < 0
                              ? `মেয়াদ শেষ (${Math.abs(daysLeft)} দিন আগে)`
                              : daysLeft === 0
                              ? "আজই শেষ দিন!"
                              : `বাকি ${daysLeft} দিন`}
                          </div>
                        )}
                        {entry.notes && (
                          <div className="text-[10px] text-[#4b5563] mt-0.5">
                            {entry.notes}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2 text-right num whitespace-nowrap">
                        <div className="font-bold text-[#111827]">
                          {formatBDT(claimAmount)}
                        </div>
                        <div className="text-[10px] text-[#4b5563]">
                          {entry.qty} × {formatBDT(entry.unit_cost)}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[4px] border text-[10px] font-bold ${STATUS_BADGE_CLASS[entry.status]}`}
                        >
                          {RMA_STATUS_LABELS[entry.status]}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {entry.status === "pending_send" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(entry, "sent_to_supplier")
                              }
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] text-[10px] font-bold cursor-pointer"
                              title="সাপ্লায়ারে পাঠানো হয়েছে চিহ্নিত করুন"
                            >
                              <Send className="w-3 h-3" />
                              পাঠানো হলো
                            </button>
                          )}
                          {entry.status === "sent_to_supplier" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(entry, "replaced")
                              }
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[4px] border border-[#bbf7d0] bg-[#ecfdf5] text-[#15803d] hover:bg-[#dcfce7] text-[10px] font-bold cursor-pointer"
                              title="রিপ্লেস পার্টস বুঝে পাওয়া গেছে"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              রিপ্লেসড
                            </button>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] hover:bg-[#dcfce7]"
                              title="WhatsApp-এ সাপ্লায়ারকে RMA মেসেজ পাঠান"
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

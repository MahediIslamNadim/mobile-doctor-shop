"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardCopy,
  Download,
  Edit3,
  MessageCircle,
  PackageSearch,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  SPECIAL_ORDER_NEXT_STATUS,
  SPECIAL_ORDER_STATUSES,
  SPECIAL_ORDER_STATUS_LABELS,
  SpecialOrderStatus,
  SpecialPartOrder,
  buildCustomerArrivalWhatsAppUrl,
  buildSpecialOrdersCsv,
  buildSupplierPreOrderListText,
  computeSpecialOrderSummary,
  createSpecialOrder,
  filterSpecialOrders,
  isSpecialOrderOverdue,
  loadSpecialOrders,
  saveSpecialOrders,
} from "@/lib/specialOrders";

interface SpecialOrdersModalProps {
  open: boolean;
  onClose: () => void;
  onActiveCountChange?: (count: number) => void;
}

const STATUS_BADGE_CLASS: Record<SpecialOrderStatus, string> = {
  requested: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  ordered: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
  arrived: "bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]",
  notified: "bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]",
  installed: "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]",
  cancelled: "bg-[#f3f4f6] text-[#4b5563] border-[#d1d5db]",
};

export function SpecialOrdersModal({
  open,
  onClose,
  onActiveCountChange,
}: SpecialOrdersModalProps) {
  const { settings, createTransaction, showToast } = useLedger();

  const [orders, setOrders] = useState<SpecialPartOrder[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    SpecialOrderStatus | "ACTIVE" | "ALL"
  >("ACTIVE");

  // Add / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<SpecialPartOrder | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deviceModel, setDeviceModel] = useState("");
  const [partDescription, setPartDescription] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [quotedPrice, setQuotedPrice] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [advancePaid, setAdvancePaid] = useState("");
  const [status, setStatus] = useState<SpecialOrderStatus>("requested");
  const [notes, setNotes] = useState("");
  const [recordAdvanceIncome, setRecordAdvanceIncome] = useState(true);
  const [copiedSupplierList, setCopiedSupplierList] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const today = todayDateKey();

  useEffect(() => {
    if (!open) return;
    const loaded = loadSpecialOrders();
    setOrders(loaded);
    onActiveCountChange?.(computeSpecialOrderSummary(loaded, today).activeCount);
  }, [open, today, onActiveCountChange]);

  const persistOrders = (nextOrders: SpecialPartOrder[]) => {
    setOrders(nextOrders);
    saveSpecialOrders(nextOrders);
    onActiveCountChange?.(
      computeSpecialOrderSummary(nextOrders, today).activeCount
    );
  };

  const summary = useMemo(
    () => computeSpecialOrderSummary(orders, today),
    [orders, today]
  );

  const filtered = useMemo(
    () => filterSpecialOrders(orders, query, statusFilter),
    [orders, query, statusFilter]
  );

  const resetForm = () => {
    setEditingOrder(null);
    setCustomerName("");
    setCustomerPhone("");
    setDeviceModel("");
    setPartDescription("");
    setSupplierName("");
    setExpectedDate("");
    setQuotedPrice("");
    setEstimatedCost("");
    setAdvancePaid("");
    setStatus("requested");
    setNotes("");
    setRecordAdvanceIncome(true);
    setFormError(null);
  };

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (order: SpecialPartOrder) => {
    setEditingOrder(order);
    setCustomerName(order.customer_name);
    setCustomerPhone(order.customer_phone);
    setDeviceModel(order.device_model);
    setPartDescription(order.part_description);
    setSupplierName(order.supplier_name);
    setExpectedDate(order.expected_date);
    setQuotedPrice(String(order.quoted_price));
    setEstimatedCost(String(order.estimated_cost));
    setAdvancePaid(String(order.advance_paid));
    setStatus(order.status);
    setNotes(order.notes);
    setRecordAdvanceIncome(false);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!customerName.trim()) {
      setFormError("কাস্টমারের নাম লিখুন।");
      return;
    }
    if (!deviceModel.trim() || !partDescription.trim()) {
      setFormError("ডিভাইস মডেল ও প্রয়োজনীয় পার্টসের বিবরণ লিখুন।");
      return;
    }

    const quoted = Math.max(0, Math.round(Number(quotedPrice) || 0));
    const cost = Math.max(0, Math.round(Number(estimatedCost) || 0));
    const advance = Math.max(0, Math.round(Number(advancePaid) || 0));

    if (editingOrder) {
      const updated = orders.map((item) =>
        item.id === editingOrder.id
          ? {
              ...item,
              customer_name: customerName.trim(),
              customer_phone: customerPhone.trim(),
              device_model: deviceModel.trim(),
              part_description: partDescription.trim(),
              supplier_name: supplierName.trim(),
              expected_date: expectedDate.trim(),
              quoted_price: quoted,
              estimated_cost: cost,
              advance_paid: advance,
              status,
              notes: notes.trim(),
              updated_at: new Date().toISOString(),
            }
          : item
      );
      persistOrders(updated);
      showToast(`প্রি-অর্ডার আপডেট হয়েছে: ${editingOrder.id}`);
    } else {
      const created = createSpecialOrder(
        {
          customer_name: customerName,
          customer_phone: customerPhone,
          device_model: deviceModel,
          part_description: partDescription,
          supplier_name: supplierName,
          expected_date: expectedDate,
          quoted_price: quoted,
          estimated_cost: cost,
          advance_paid: advance,
          status,
          notes,
        },
        orders,
        today
      );
      persistOrders([created, ...orders]);

      if (recordAdvanceIncome && advance > 0) {
        try {
          await createTransaction({
            date: today,
            type: "income",
            category: "repair",
            amount: advance,
            description: `স্পেশাল পার্টস অ্যাডভান্স (${created.id}) — ${created.customer_name} (${created.device_model}: ${created.part_description})`,
          });
          showToast(
            `প্রি-অর্ডার সেভ ও ${formatBDT(advance)} অ্যাডভান্স ক্যাশবুকে যোগ হয়েছে`
          );
        } catch {
          showToast(`প্রি-অর্ডার সেভ হয়েছে (${created.id})`);
        }
      } else {
        showToast(`নতুন প্রি-অর্ডার সেভ হয়েছে: ${created.id}`);
      }
    }

    setFormOpen(false);
    resetForm();
  };

  const handleAdvanceStatus = (order: SpecialPartOrder) => {
    const nextStatus = SPECIAL_ORDER_NEXT_STATUS[order.status];
    if (!nextStatus) return;
    const updated = orders.map((item) =>
      item.id === order.id
        ? { ...item, status: nextStatus, updated_at: new Date().toISOString() }
        : item
    );
    persistOrders(updated);
    showToast(
      `${order.device_model} — স্ট্যাটাস: ${SPECIAL_ORDER_STATUS_LABELS[nextStatus]}`
    );
  };

  const handleDeleteOrder = (order: SpecialPartOrder) => {
    const updated = orders.filter((item) => item.id !== order.id);
    persistOrders(updated);
    showToast(`প্রি-অর্ডার মুছে ফেলা হয়েছে: ${order.id}`);
  };

  const handleCopySupplierList = async () => {
    const text = buildSupplierPreOrderListText(
      orders,
      settings.shop_name || "মোবাইল ডক্টর"
    );
    if (!text) {
      showToast("অর্ডার বাকি (Requested) অবস্থায় কোনো পার্টস নেই।");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSupplierList(true);
      setTimeout(() => setCopiedSupplierList(false), 2000);
      showToast("সাপ্লায়ার প্রি-অর্ডার লিস্ট ক্লিপবোর্ডে কপি হয়েছে");
    } catch {
      showToast("কপি করতে সমস্যা হয়েছে, অনুগ্রহ করে ম্যানুয়ালি কপি করুন।");
    }
  };

  const handleExportCsv = () => {
    const csv = buildSpecialOrdersCsv(orders);
    const filename = `mobile-doctor-special-orders-${today}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`স্পেশাল অর্ডার CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  if (!open) return null;

  const previewQuoted = Math.max(0, Number(quotedPrice) || 0);
  const previewCost = Math.max(0, Number(estimatedCost) || 0);
  const previewAdvance = Math.max(0, Number(advancePaid) || 0);
  const previewProfit = previewQuoted - previewCost;
  const previewRemaining = Math.max(0, previewQuoted - previewAdvance);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="কাস্টমার স্পেশাল পার্টস প্রি-অর্ডার ও অ্যাডভান্স বুকিং"
    >
      <div className="w-full max-w-5xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2">
            <PackageSearch className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-sm font-bold text-[#111827]">
                স্পেশাল পার্টস প্রি-অর্ডার ও অ্যাডভান্স বুকিং (Special Parts Pre-Order)
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                দোকানে স্টক না থাকা OLED/IC/Flex অর্ডার, কাস্টমার অ্যাডভান্স জমা ও পার্টস আসার WhatsApp অ্যালার্ট
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopySupplierList}
              disabled={summary.requestedCount === 0}
              className="ledger-btn-secondary text-xs py-1 px-2.5 disabled:opacity-50"
              title="অর্ডার বাকি থাকা পার্টসগুলো সাপ্লায়ারের জন্য কপি করুন"
            >
              {copiedSupplierList ? (
                <Check className="w-3.5 h-3.5 text-[#15803d]" />
              ) : (
                <ClipboardCopy className="w-3.5 h-3.5 text-[#0f766e]" />
              )}
              সাপ্লায়ার লিস্ট ({summary.requestedCount})
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={orders.length === 0}
              className="ledger-btn-secondary text-xs py-1 px-2.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : openNewForm())}
              className="ledger-btn-primary text-xs py-1 px-2.5"
              id="add-special-order-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              {formOpen ? "ফর্ম বন্ধ করুন" : "নতুন প্রি-অর্ডার"}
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
            <div className="text-[11px] text-[#4b5563]">সক্রিয় প্রি-অর্ডার</div>
            <div className="num text-lg font-bold text-[#111827] mt-0.5">
              {summary.activeCount}টি
              {summary.arrivedCount > 0 && (
                <span className="ml-1.5 text-[11px] font-semibold text-[#0f766e]">
                  ({summary.arrivedCount}টি এসেছে)
                </span>
              )}
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              অর্ডার বাকি {summary.requestedCount} • অর্ডারকৃত {summary.orderedCount}
              {summary.overdueCount > 0 && (
                <span className="text-[#b91c1c] font-semibold">
                  {" "}
                  • বিলম্বিত {summary.overdueCount}
                </span>
              )}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">
              কাস্টমার অ্যাডভান্স জমা (Held)
            </div>
            <div className="num text-lg font-bold text-[#0f766e] mt-0.5">
              {formatBDT(summary.totalAdvanceHeld)}
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              চলমান {summary.activeCount}টি অর্ডারের অগ্রিম
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">সম্ভাব্য নিট লাভ</div>
            <div
              className={`num text-lg font-bold mt-0.5 ${
                summary.totalExpectedProfit >= 0
                  ? "text-[#15803d]"
                  : "text-[#b91c1c]"
              }`}
            >
              {formatBDT(summary.totalExpectedProfit)}
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              বিল {formatBDT(summary.totalExpectedRevenue)} − খরচ{" "}
              {formatBDT(summary.totalEstimatedCost)}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">বাকি আদায়যোগ্য</div>
            <div className="num text-lg font-bold text-[#b45309] mt-0.5">
              {formatBDT(summary.totalRemainingCollectible)}
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              সম্পন্ন অর্ডার: {summary.installedCount}টি
            </div>
          </div>
        </div>

        {/* Inline Add/Edit Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveOrder}
            className="border-b border-[#d1d5db] bg-[#f9fafb] p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#111827]">
                {editingOrder
                  ? `প্রি-অর্ডার এডিট — ${editingOrder.id}`
                  : "নতুন স্পেশাল পার্টস প্রি-অর্ডার ফর্ম"}
              </h4>
              <div className="num text-[11px] text-[#4b5563]">
                সম্ভাব্য লাভ:{" "}
                <strong
                  className={
                    previewProfit >= 0 ? "text-[#15803d]" : "text-[#b91c1c]"
                  }
                >
                  {formatBDT(previewProfit)}
                </strong>{" "}
                · বাকি আদায়যোগ্য:{" "}
                <strong className="text-[#b45309]">
                  {formatBDT(previewRemaining)}
                </strong>
              </div>
            </div>

            {formError && (
              <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  কাস্টমারের নাম <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: রাসেল আহমেদ"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  মোবাইল নম্বর (WhatsApp)
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white num"
                  placeholder="01XXXXXXXXX"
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
                  placeholder="যেমন: Samsung A54 / iPhone 12"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  প্রয়োজনীয় পার্টস <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: Original OLED / PM7150 IC"
                  value={partDescription}
                  onChange={(e) => setPartDescription(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div className="col-span-2 sm:col-span-2">
                <label className="block font-semibold text-[#111827] mb-1">
                  সাপ্লায়ার / মার্কেট
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: জিন্দাবাজার / মোতালেব প্লাজা"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  সম্ভাব্য আসার তারিখ
                </label>
                <input
                  type="date"
                  className="ledger-input bg-white num"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  কাস্টমার বিল (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num"
                  placeholder="0"
                  value={quotedPrice}
                  onChange={(e) => setQuotedPrice(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  পাইকারি খরচ (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num"
                  placeholder="0"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  অ্যাডভান্স জমা (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num font-semibold"
                  placeholder="0"
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block font-semibold text-[#111827] mb-1">
                  স্ট্যাটাস
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as SpecialOrderStatus)
                  }
                >
                  {SPECIAL_ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {SPECIAL_ORDER_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-6">
                <label className="block font-semibold text-[#111827] mb-1">
                  নোট (রঙ / গ্রেড / ফ্রেম)
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: ফ্রেমসহ অরিজিনাল, গ্রাহক শুক্রবারে নেবেন"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3 flex justify-end gap-2">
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
                  {editingOrder ? "আপডেট" : "সেভ করুন"}
                </button>
              </div>
            </div>

            {!editingOrder && previewAdvance > 0 && (
              <label className="inline-flex items-center gap-2 text-[#111827] cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={recordAdvanceIncome}
                  onChange={(e) => setRecordAdvanceIncome(e.target.checked)}
                  className="accent-[#0f766e]"
                />
                <span>
                  অ্যাডভান্স জমা ({formatBDT(previewAdvance)}) আজকের ক্যাশবুকে আয় হিসেবে রেকর্ড করুন
                </span>
              </label>
            )}
          </form>
        )}

        {/* Filter & Search Bar */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ["ACTIVE", `সক্রিয় (${summary.activeCount})`],
                ["ALL", `সব (${summary.totalCount})`],
                ["requested", `অর্ডার বাকি (${summary.requestedCount})`],
                ["ordered", `অর্ডারকৃত (${summary.orderedCount})`],
                ["arrived", `এসেছে (${summary.arrivedCount})`],
                ["installed", `সম্পন্ন (${summary.installedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2 py-1 rounded-[4px] text-[11px] font-semibold border cursor-pointer ${
                  statusFilter === key
                    ? "bg-[#0f766e] text-white border-[#0f766e]"
                    : "bg-[#f9fafb] text-[#374151] border-[#d1d5db] hover:bg-[#f3f4f6]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 py-1 text-xs"
              placeholder="কাস্টমার, ফোন, মডেল বা পার্টস..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Dense Ledger Table */}
        <div className="overflow-x-auto max-h-[55vh] ledger-scroll">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#6b7280]">
              এই ফিল্টারে কোনো স্পেশাল পার্টস প্রি-অর্ডার নেই। উপরে{" "}
              <strong className="text-[#111827]">“নতুন প্রি-অর্ডার”</strong> বাটনে ক্লিক করে যোগ করুন।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs min-w-[820px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151] sticky top-0">
                  <th className="py-2 px-3">আইডি ও তারিখ</th>
                  <th className="py-2 px-2">কাস্টমার</th>
                  <th className="py-2 px-2">ডিভাইস ও পার্টস</th>
                  <th className="py-2 px-2">সাপ্লায়ার / তারিখ</th>
                  <th className="py-2 px-2 text-right">বিল / অ্যাডভান্স</th>
                  <th className="py-2 px-2 text-right">বাকি</th>
                  <th className="py-2 px-2">স্ট্যাটাস</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filtered.map((order) => {
                  const remaining = Math.max(
                    0,
                    order.quoted_price - order.advance_paid
                  );
                  const overdue = isSpecialOrderOverdue(order, today);
                  const nextStatus = SPECIAL_ORDER_NEXT_STATUS[order.status];
                  const waUrl = buildCustomerArrivalWhatsAppUrl(
                    order,
                    settings.shop_name || "মোবাইল ডক্টর",
                    settings.shop_phone || ""
                  );

                  return (
                    <tr
                      key={order.id}
                      className={
                        overdue
                          ? "bg-[#fef2f2]/60 hover:bg-[#fef2f2]"
                          : "hover:bg-[#f9fafb]"
                      }
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-[#111827] text-[11px]">
                          {order.id}
                        </div>
                        <div className="text-[10px] text-[#6b7280] num">
                          {order.created_date}
                        </div>
                      </td>

                      <td className="py-2 px-2">
                        <div className="font-semibold text-[#111827]">
                          {order.customer_name}
                        </div>
                        <div className="text-[11px] text-[#4b5563] num">
                          {order.customer_phone || "—"}
                        </div>
                      </td>

                      <td className="py-2 px-2">
                        <div className="font-semibold text-[#111827]">
                          {order.device_model}
                        </div>
                        <div className="text-[11px] text-[#374151]">
                          {order.part_description}
                        </div>
                        {order.notes && (
                          <div className="text-[10px] text-[#6b7280] truncate max-w-[200px]">
                            {order.notes}
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2 whitespace-nowrap">
                        <div className="text-[#374151]">
                          {order.supplier_name || "—"}
                        </div>
                        {order.expected_date && (
                          <div
                            className={`text-[10px] num flex items-center gap-1 ${
                              overdue
                                ? "text-[#b91c1c] font-bold"
                                : "text-[#6b7280]"
                            }`}
                          >
                            {overdue && (
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                            )}
                            সম্ভাব্য: {order.expected_date}
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2 text-right num whitespace-nowrap">
                        <div className="font-semibold text-[#111827]">
                          {formatBDT(order.quoted_price)}
                        </div>
                        <div className="text-[10px] text-[#0f766e]">
                          জমা: {formatBDT(order.advance_paid)}
                        </div>
                      </td>

                      <td className="py-2 px-2 text-right num font-bold whitespace-nowrap">
                        <span
                          className={
                            remaining > 0 ? "text-[#b45309]" : "text-[#15803d]"
                          }
                        >
                          {formatBDT(remaining)}
                        </span>
                      </td>

                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded-[4px] border text-[10px] font-bold ${STATUS_BADGE_CLASS[order.status]}`}
                        >
                          {SPECIAL_ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </td>

                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {nextStatus && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceStatus(order)}
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] text-[10px] font-bold cursor-pointer"
                              title={`পরবর্তী ধাপ: ${SPECIAL_ORDER_STATUS_LABELS[nextStatus]}`}
                            >
                              <ArrowRight className="w-3 h-3" />
                              {SPECIAL_ORDER_STATUS_LABELS[nextStatus]}
                            </button>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded-[4px] border border-[#bbf7d0] bg-[#ecfdf5] text-[#15803d] hover:bg-[#dcfce7]"
                              title="কাস্টমারকে WhatsApp-এ পার্টস আসার মেসেজ পাঠান"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditForm(order)}
                            className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f3f4f6] cursor-pointer"
                            title="এডিট"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(order)}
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

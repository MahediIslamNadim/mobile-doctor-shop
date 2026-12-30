"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  History,
  PackagePlus,
  Plus,
  Printer,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import { isLowStock } from "@/lib/inventory";
import { loadWholesaleSuppliers } from "@/lib/suppliers";
import {
  buildPurchaseInvoicesCsv,
  buildStockInLineItem,
  computePurchaseHistorySummary,
  computePurchaseInvoiceTotals,
  COST_UPDATE_MODE_LABELS,
  CostUpdateMode,
  generateNextInvoiceNo,
  loadPurchaseInvoices,
  PurchaseInvoiceRecord,
  savePurchaseInvoices,
} from "@/lib/stockInInvoice";

interface StockInInvoiceModalProps {
  open: boolean;
  onClose: () => void;
}

interface DraftLine {
  partId: string;
  receivedQty: string;
  unitBuyPrice: string;
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function StockInInvoiceModal({
  open,
  onClose,
}: StockInInvoiceModalProps) {
  const {
    inventoryParts,
    settings,
    updateInventoryPart,
    createTransaction,
    showToast,
  } = useLedger();

  const [activeView, setActiveView] = useState<"new" | "history">("new");
  const [invoices, setInvoices] = useState<PurchaseInvoiceRecord[]>([]);
  const [supplierOptions, setSupplierOptions] = useState<string[]>([]);

  // New invoice form state
  const [invoiceDate, setInvoiceDate] = useState(todayDateKey());
  const [invoiceNo, setInvoiceNo] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState("");
  const [customSupplier, setCustomSupplier] = useState("");
  const [courierFee, setCourierFee] = useState("0");
  const [costMode, setCostMode] = useState<CostUpdateMode>("weighted_avg");
  const [notes, setNotes] = useState("");
  const [logCashbook, setLogCashbook] = useState(true);
  const [pickerPartId, setPickerPartId] = useState("");
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    const loadedInvoices = loadPurchaseInvoices();
    setInvoices(loadedInvoices);

    const suppliers = loadWholesaleSuppliers();
    const names = suppliers.map((s) => s.name).filter(Boolean);
    setSupplierOptions(names);

    const today = todayDateKey();
    setInvoiceDate(today);
    setInvoiceNo(generateNextInvoiceNo(loadedInvoices, today));
    setSelectedSupplier(names[0] || "__custom__");
    setCustomSupplier("");
    setCourierFee("0");
    setCostMode("weighted_avg");
    setNotes("");
    setLogCashbook(true);
    setDraftLines([]);
    setPickerPartId(inventoryParts[0]?.id || "");
    setError(null);
    setActiveView("new");
  }, [open, inventoryParts]);

  const partMap = useMemo(() => {
    const map = new Map(inventoryParts.map((p) => [p.id, p]));
    return map;
  }, [inventoryParts]);

  const computedLines = useMemo(() => {
    return draftLines
      .map((line) => {
        const part = partMap.get(line.partId);
        if (!part) return null;
        const qty = Math.max(1, Math.floor(Number(line.receivedQty) || 0));
        const price = Math.max(0, Math.round(Number(line.unitBuyPrice) || 0));
        return buildStockInLineItem(part, qty, price, costMode);
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [draftLines, partMap, costMode]);

  const totals = useMemo(
    () => computePurchaseInvoiceTotals(computedLines, Number(courierFee) || 0),
    [computedLines, courierFee]
  );

  const historySummary = useMemo(
    () => computePurchaseHistorySummary(invoices),
    [invoices]
  );

  const lowStockParts = useMemo(
    () => inventoryParts.filter((p) => isLowStock(p)),
    [inventoryParts]
  );

  if (!open) return null;

  const handleAddPartRow = (partIdToAdd: string) => {
    if (!partIdToAdd) return;
    const part = partMap.get(partIdToAdd);
    if (!part) return;
    setError(null);

    setDraftLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.partId === part.id);
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx
            ? {
                ...l,
                receivedQty: String((Number(l.receivedQty) || 0) + 1),
              }
            : l
        );
      }
      return [
        ...prev,
        {
          partId: part.id,
          receivedQty: "1",
          unitBuyPrice: String(part.unit_buy_price),
        },
      ];
    });
  };

  const handleLoadLowStockParts = () => {
    if (lowStockParts.length === 0) {
      showToast("এই মুহূর্তে কোনো লো-স্টক পার্টস নেই।");
      return;
    }
    setError(null);
    setDraftLines((prev) => {
      const existingIds = new Set(prev.map((l) => l.partId));
      const additions: DraftLine[] = [];
      for (const p of lowStockParts) {
        if (existingIds.has(p.id)) continue;
        const target = Math.max(p.low_stock_threshold * 2, 3);
        const suggested = Math.max(1, target - p.qty_in_stock);
        additions.push({
          partId: p.id,
          receivedQty: String(suggested),
          unitBuyPrice: String(p.unit_buy_price),
        });
      }
      return [...prev, ...additions];
    });
  };

  const handleUpdateLine = (
    partId: string,
    field: "receivedQty" | "unitBuyPrice",
    value: string
  ) => {
    setDraftLines((prev) =>
      prev.map((l) => (l.partId === partId ? { ...l, [field]: value } : l))
    );
  };

  const handleRemoveLine = (partId: string) => {
    setDraftLines((prev) => prev.filter((l) => l.partId !== partId));
  };

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const resolvedSupplier =
      selectedSupplier === "__custom__"
        ? customSupplier.trim()
        : selectedSupplier.trim();

    if (!resolvedSupplier) {
      setError("সাপ্লায়ার বা মার্কেটের নাম নির্বাচন বা টাইপ করুন।");
      return;
    }
    if (computedLines.length === 0) {
      setError("চালানে কমপক্ষে ১টি পার্টস যোগ করুন।");
      return;
    }

    setSaving(true);
    try {
      for (const item of computedLines) {
        const part = partMap.get(item.partId);
        if (!part) continue;
        await updateInventoryPart(part.id, {
          part_name: part.part_name,
          category: part.category,
          model_compatibility: part.model_compatibility,
          qty_in_stock: part.qty_in_stock + item.receivedQty,
          unit_buy_price: item.newUnitPrice,
          low_stock_threshold: part.low_stock_threshold,
          notes: part.notes,
          recordPurchaseExpense: false,
        });
      }

      const finalInvoiceNo =
        invoiceNo.trim() || generateNextInvoiceNo(invoices, invoiceDate);

      if (logCashbook && totals.grandTotal > 0) {
        await createTransaction({
          date: invoiceDate || todayDateKey(),
          type: "expense",
          category: "parts",
          amount: totals.grandTotal,
          description: `পাইকারি ক্রয় চালান ${finalInvoiceNo} — ${resolvedSupplier} (${computedLines.length} আইটেম, ${totals.totalUnits} পিস${
            totals.courierFee > 0
              ? `, কুরিয়ার ${formatBDT(totals.courierFee)}`
              : ""
          })`,
        });
      }

      const record: PurchaseInvoiceRecord = {
        id: `pinv-${Date.now()}`,
        invoiceNo: finalInvoiceNo,
        date: invoiceDate || todayDateKey(),
        supplierName: resolvedSupplier,
        courierFee: totals.courierFee,
        costMode,
        partsSubtotal: totals.partsSubtotal,
        grandTotal: totals.grandTotal,
        totalUnits: totals.totalUnits,
        loggedCashbookExpense: logCashbook && totals.grandTotal > 0,
        notes: notes.trim() || undefined,
        items: computedLines,
        createdAt: new Date().toISOString(),
      };

      const nextInvoices = [record, ...invoices];
      setInvoices(nextInvoices);
      savePurchaseInvoices(nextInvoices);

      showToast(
        `চালান ${finalInvoiceNo} সংরক্ষিত হয়েছে — ${totals.totalUnits} পিস স্টক আপডেট হয়েছে।`
      );
      setDraftLines([]);
      setInvoiceNo(generateNextInvoiceNo(nextInvoices, invoiceDate));
      setCourierFee("0");
      setNotes("");
      setActiveView("history");
      setExpandedInvoiceId(record.id);
    } catch {
      setError("স্টক আপডেট করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHistory = (id: string, invNo: string) => {
    if (
      !window.confirm(
        `চালান হিস্ট্রি "${invNo}" মুছতে চান? (এটি শুধু ক্রয় হিস্ট্রি লগ মুছবে, ইনভেন্টরি স্টক বা ক্যাশবুক পরিবর্তন করবে না)`
      )
    ) {
      return;
    }
    const updated = invoices.filter((inv) => inv.id !== id);
    setInvoices(updated);
    savePurchaseInvoices(updated);
    showToast(`চালান হিস্ট্রি ${invNo} মুছে ফেলা হয়েছে।`);
  };

  const handleExportCsv = () => {
    if (invoices.length === 0) {
      showToast("এক্সপোর্ট করার মতো কোনো ক্রয় চালান নেই।", "error");
      return;
    }
    const csv = buildPurchaseInvoicesCsv(invoices);
    const filename = `mobile-doctor-purchase-invoices-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`ক্রয় চালান CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  const handlePrintVoucher = (inv: PurchaseInvoiceRecord) => {
    const win = window.open("", "_blank", "width=760,height=900");
    if (!win) {
      showToast("প্রিন্ট পপ-আপ ব্লক করা হয়েছে। পপ-আপ অনুমতি দিন।", "error");
      return;
    }

    const rowsHtml = inv.items
      .map(
        (item, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(item.partName)}</strong><br/><span style="color:#4b5563;font-size:11px;">${escapeHtml(item.partId)} · ${escapeHtml(item.modelCompatibility)}</span></td>
          <td style="text-align:right;">${item.receivedQty}</td>
          <td style="text-align:right;">৳${item.unitBuyPrice.toLocaleString("en-US")}</td>
          <td style="text-align:right;">৳${item.newUnitPrice.toLocaleString("en-US")}</td>
          <td style="text-align:right;"><strong>৳${item.lineTotal.toLocaleString("en-US")}</strong></td>
        </tr>`
      )
      .join("");

    win.document.write(`<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <title>Purchase Voucher - ${escapeHtml(inv.invoiceNo)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; margin: 24px; font-size: 12px; }
    .hdr { border-bottom: 2px solid #111827; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; }
    .title { font-size: 16px; font-weight: 700; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; border: 1px solid #d1d5db; padding: 10px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: 700; }
    .totals { width: 260px; margin-left: auto; border: 1px solid #d1d5db; }
    .totals td { border: none; border-bottom: 1px solid #e5e7eb; }
    .totals tr:last-child td { border-bottom: none; font-weight: 700; font-size: 13px; background: #f9fafb; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div class="title">${escapeHtml(settings.shop_name)}</div>
      <div>${escapeHtml(settings.shop_location)} · ${escapeHtml(settings.shop_phone)}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-weight:700;">পাইকারি পার্টস ক্রয় ভাউচার (Stock-In)</div>
      <div style="font-family:monospace;">${escapeHtml(inv.invoiceNo)}</div>
    </div>
  </div>
  <div class="meta">
    <div><strong>সাপ্লায়ার:</strong> ${escapeHtml(inv.supplierName)}</div>
    <div><strong>তারিখ:</strong> ${escapeHtml(inv.date)}</div>
    <div><strong>মূল্য আপডেট নিয়ম:</strong> ${escapeHtml(COST_UPDATE_MODE_LABELS[inv.costMode])}</div>
    <div><strong>ক্যাশবুক এন্ট্রি:</strong> ${inv.loggedCashbookExpense ? "হ্যাঁ (পার্টস খরচ)" : "না"}</div>
    ${inv.notes ? `<div style="grid-column:1/-1;"><strong>নোট:</strong> ${escapeHtml(inv.notes)}</div>` : ""}
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;">#</th>
        <th>পার্টস ও মডেল</th>
        <th style="text-align:right;">পরিমাণ</th>
        <th style="text-align:right;">ক্রয়মূল্য</th>
        <th style="text-align:right;">নতুন গড় মূল্য</th>
        <th style="text-align:right;">মোট</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <table class="totals">
    <tr><td>পার্টস সাবটোটাল (${inv.totalUnits} পিস)</td><td style="text-align:right;">৳${inv.partsSubtotal.toLocaleString("en-US")}</td></tr>
    <tr><td>কুরিয়ার / পরিবহন খরচ</td><td style="text-align:right;">৳${inv.courierFee.toLocaleString("en-US")}</td></tr>
    <tr><td>সর্বমোট চালান</td><td style="text-align:right;">৳${inv.grandTotal.toLocaleString("en-US")}</td></tr>
  </table>
  <script>window.print();</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="পাইকারি পার্টস ক্রয় চালান ও বাল্ক স্টক-ইন"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-xs font-bold text-[#111827]">
                পাইকারি পার্টস ক্রয় চালান ও বাল্ক স্টক-ইন (Purchase Invoice)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                কুরিয়ার পার্সেল বা পাইকারি চালানের সব পার্টস একসাথে স্টক-ইন করুন, গড় ক্রয়মূল্য আপডেট ও ক্যাশবুকে খরচ এন্ট্রি দিন
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveView("new")}
              className={`px-2.5 py-1 rounded-[4px] border text-xs font-semibold cursor-pointer ${
                activeView === "new"
                  ? "bg-[#0f766e] text-white border-[#0f766e]"
                  : "bg-white text-[#374151] border-[#d1d5db] hover:bg-[#f3f4f6]"
              }`}
            >
              নতুন চালান এন্ট্রি
            </button>
            <button
              type="button"
              onClick={() => setActiveView("history")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border text-xs font-semibold cursor-pointer num ${
                activeView === "history"
                  ? "bg-[#0f766e] text-white border-[#0f766e]"
                  : "bg-white text-[#374151] border-[#d1d5db] hover:bg-[#f3f4f6]"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              চালান হিস্ট্রি ({invoices.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:bg-[#f3f4f6] cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto ledger-scroll p-4 text-xs">
          {activeView === "new" ? (
            <form onSubmit={handleSubmitInvoice} className="space-y-4">
              {error && (
                <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Invoice Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] p-3">
                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    সাপ্লায়ার / মার্কেট
                  </label>
                  <select
                    className="ledger-select w-full bg-white"
                    value={selectedSupplier}
                    onChange={(e) => setSelectedSupplier(e.target.value)}
                  >
                    {supplierOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                    <option value="__custom__">+ অন্য সাপ্লায়ার লিখুন</option>
                  </select>
                  {selectedSupplier === "__custom__" && (
                    <input
                      type="text"
                      className="ledger-input bg-white mt-1.5"
                      placeholder="সাপ্লায়ারের নাম লিখুন..."
                      value={customSupplier}
                      onChange={(e) => setCustomSupplier(e.target.value)}
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    চালান নম্বর (Invoice No)
                  </label>
                  <input
                    type="text"
                    className="ledger-input bg-white font-mono"
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    তারিখ
                  </label>
                  <input
                    type="date"
                    className="ledger-input bg-white num"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    কুরিয়ার / পরিবহন খরচ (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    className="ledger-input bg-white num"
                    value={courierFee}
                    onChange={(e) => setCourierFee(e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#111827] mb-1">
                    ক্রয়মূল্য আপডেট নিয়ম (Costing Strategy)
                  </label>
                  <select
                    className="ledger-select w-full bg-white"
                    value={costMode}
                    onChange={(e) =>
                      setCostMode(e.target.value as CostUpdateMode)
                    }
                  >
                    {(Object.keys(COST_UPDATE_MODE_LABELS) as CostUpdateMode[]).map(
                      (mode) => (
                        <option key={mode} value={mode}>
                          {COST_UPDATE_MODE_LABELS[mode]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#111827] mb-1">
                    কুরিয়ার / মেমো নোট (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    className="ledger-input bg-white"
                    placeholder="যেমন: সুন্দরবন কুরিয়ার স্লিপ #4512, ক্যাশ পেইড"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              {/* Part Picker Strip */}
              <div className="flex flex-wrap items-center gap-2 border border-[#d1d5db] rounded-[4px] p-2.5 bg-white">
                <select
                  className="ledger-select flex-1 min-w-[240px]"
                  value={pickerPartId}
                  onChange={(e) => setPickerPartId(e.target.value)}
                >
                  {inventoryParts.length === 0 ? (
                    <option value="">ইনভেন্টরিতে কোনো পার্টস নেই</option>
                  ) : (
                    inventoryParts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} — {p.part_name} ({p.model_compatibility}) · স্টক:{" "}
                        {p.qty_in_stock} · ক্রয়: {formatBDT(p.unit_buy_price)}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => handleAddPartRow(pickerPartId)}
                  disabled={!pickerPartId}
                  className="ledger-btn-primary text-xs py-1.5 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  চালানে যোগ করুন
                </button>
                <button
                  type="button"
                  onClick={handleLoadLowStockParts}
                  disabled={lowStockParts.length === 0}
                  className="ledger-btn-secondary text-xs py-1.5 disabled:opacity-50"
                >
                  সব লো-স্টক যোগ করুন ({lowStockParts.length})
                </button>
              </div>

              {/* Line Items Table */}
              <div className="border border-[#d1d5db] rounded-[4px] overflow-x-auto ledger-scroll">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] text-[#4b5563]">
                      <th className="py-2 px-3">পার্টস ও মডেল</th>
                      <th className="py-2 px-3 text-right">বর্তমান স্টক / মূল্য</th>
                      <th className="py-2 px-3 text-right w-24">রিসিভড পিস</th>
                      <th className="py-2 px-3 text-right w-32">নতুন ক্রয়মূল্য (৳)</th>
                      <th className="py-2 px-3 text-right">আপডেটেড গড় মূল্য</th>
                      <th className="py-2 px-3 text-right">লাইন মোট</th>
                      <th className="py-2 px-2 text-center w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb]">
                    {draftLines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-8 text-center text-[#4b5563]"
                        >
                          উপরের ড্রপডাউন থেকে পার্টস নির্বাচন করে চালানে যোগ করুন অথবা{" "}
                          <strong>&ldquo;সব লো-স্টক যোগ করুন&rdquo;</strong> ক্লিক করুন।
                        </td>
                      </tr>
                    ) : (
                      draftLines.map((line) => {
                        const part = partMap.get(line.partId);
                        if (!part) return null;
                        const computed = buildStockInLineItem(
                          part,
                          Number(line.receivedQty) || 0,
                          Number(line.unitBuyPrice) || 0,
                          costMode
                        );
                        const diff =
                          computed.newUnitPrice - computed.previousUnitPrice;

                        return (
                          <tr key={line.partId} className="hover:bg-[#f9fafb]">
                            <td className="py-2 px-3">
                              <div className="font-semibold text-[#111827]">
                                {part.part_name}
                              </div>
                              <div className="text-[10px] text-[#4b5563] font-mono">
                                {part.id} · {part.model_compatibility}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right num text-[#4b5563]">
                              <div>{part.qty_in_stock} পিস</div>
                              <div className="text-[10px]">
                                {formatBDT(part.unit_buy_price)}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                min={1}
                                className="ledger-input num text-right py-1 px-2"
                                value={line.receivedQty}
                                onChange={(e) =>
                                  handleUpdateLine(
                                    line.partId,
                                    "receivedQty",
                                    e.target.value
                                  )
                                }
                                required
                              />
                            </td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                min={0}
                                className="ledger-input num text-right py-1 px-2"
                                value={line.unitBuyPrice}
                                onChange={(e) =>
                                  handleUpdateLine(
                                    line.partId,
                                    "unitBuyPrice",
                                    e.target.value
                                  )
                                }
                                required
                              />
                            </td>
                            <td className="py-2 px-3 text-right num">
                              <div className="font-semibold text-[#0f766e]">
                                {formatBDT(computed.newUnitPrice)}
                              </div>
                              {diff !== 0 && (
                                <div
                                  className={`text-[10px] ${
                                    diff > 0
                                      ? "text-[#b91c1c]"
                                      : "text-[#15803d]"
                                  }`}
                                >
                                  {diff > 0 ? `+${diff}` : diff} ৳
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right num font-bold text-[#111827]">
                              {formatBDT(computed.lineTotal)}
                            </td>
                            <td className="py-2 px-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveLine(line.partId)}
                                className="p-1 text-[#b91c1c] hover:bg-[#fef2f2] rounded-[4px] cursor-pointer"
                                title="বাদ দিন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals & Cashbook Option */}
              <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logCashbook}
                    onChange={(e) => setLogCashbook(e.target.checked)}
                    className="accent-[#0f766e]"
                  />
                  <span>
                    সর্বমোট{" "}
                    <strong className="num">
                      {formatBDT(totals.grandTotal)}
                    </strong>{" "}
                    ক্যাশবুকে <strong>পার্টস ক্রয় (Parts)</strong> খরচ হিসেবে অটো-এন্ট্রি দিন
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-4 num text-xs">
                  <div>
                    <span className="text-[#4b5563]">পার্টস ({totals.totalUnits} পিস): </span>
                    <strong className="text-[#111827]">
                      {formatBDT(totals.partsSubtotal)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#4b5563]">কুরিয়ার: </span>
                    <strong className="text-[#111827]">
                      {formatBDT(totals.courierFee)}
                    </strong>
                  </div>
                  <div className="border-l border-[#d1d5db] pl-3">
                    <span className="text-[#4b5563]">সর্বমোট চালান: </span>
                    <strong className="text-sm text-[#0f766e]">
                      {formatBDT(totals.grandTotal)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Submit Bar */}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="ledger-btn-secondary"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="submit"
                  disabled={saving || computedLines.length === 0}
                  className="ledger-btn-primary disabled:opacity-50"
                  id="submit-stock-in-invoice-btn"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {saving
                    ? "সংরক্ষণ হচ্ছে..."
                    : `চালান সংরক্ষণ ও স্টক আপডেট (${totals.totalUnits} পিস)`}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* History KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 num">
                <div className="border border-[#d1d5db] rounded-[4px] p-3 bg-[#f9fafb]">
                  <div className="text-[11px] text-[#4b5563]">মোট ক্রয় চালান</div>
                  <div className="text-base font-bold text-[#111827] mt-0.5">
                    {historySummary.invoiceCount}টি
                  </div>
                </div>
                <div className="border border-[#d1d5db] rounded-[4px] p-3 bg-[#f9fafb]">
                  <div className="text-[11px] text-[#4b5563]">মোট পার্টস ক্রয় ব্যয়</div>
                  <div className="text-base font-bold text-[#0f766e] mt-0.5">
                    {formatBDT(historySummary.totalSpend)}
                  </div>
                </div>
                <div className="border border-[#d1d5db] rounded-[4px] p-3 bg-[#f9fafb]">
                  <div className="text-[11px] text-[#4b5563]">মোট কুরিয়ার খরচ</div>
                  <div className="text-base font-bold text-[#111827] mt-0.5">
                    {formatBDT(historySummary.totalCourierFee)}
                  </div>
                </div>
                <div className="border border-[#d1d5db] rounded-[4px] p-3 bg-[#f9fafb]">
                  <div className="text-[11px] text-[#4b5563]">মোট রিসিভড পার্টস</div>
                  <div className="text-base font-bold text-[#111827] mt-0.5">
                    {historySummary.totalUnitsReceived} পিস
                  </div>
                </div>
              </div>

              {/* Top Suppliers & Export Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {historySummary.topSuppliers.slice(0, 4).map((s) => (
                    <span
                      key={s.supplierName}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] px-2 py-1 text-[11px] num"
                    >
                      <strong className="text-[#111827]">{s.supplierName}</strong>
                      <span className="text-[#0f766e] font-semibold">
                        {formatBDT(s.totalSpend)}
                      </span>
                      <span className="text-[#4b5563]">({s.invoiceCount}টি)</span>
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={invoices.length === 0}
                  className="ledger-btn-secondary text-xs py-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  ক্রয় হিস্ট্রি CSV
                </button>
              </div>

              {/* Invoices List */}
              {invoices.length === 0 ? (
                <div className="border border-[#e5e7eb] rounded-[4px] p-8 text-center text-[#4b5563]">
                  এখনো কোনো পাইকারি ক্রয় চালান সংরক্ষণ করা হয়নি।
                </div>
              ) : (
                <div className="space-y-2">
                  {invoices.map((inv) => {
                    const isExpanded = expandedInvoiceId === inv.id;
                    return (
                      <div
                        key={inv.id}
                        className="border border-[#d1d5db] rounded-[4px] overflow-hidden bg-white"
                      >
                        <div className="px-3 py-2.5 bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedInvoiceId(isExpanded ? null : inv.id)
                            }
                            className="flex items-center gap-2 text-left cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-[#4b5563]" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#4b5563]" />
                            )}
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-[#0f766e]">
                                  {inv.invoiceNo}
                                </span>
                                <span className="font-semibold text-[#111827]">
                                  {inv.supplierName}
                                </span>
                                <span className="text-[11px] text-[#4b5563] num">
                                  {inv.date}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#4b5563] num">
                                {inv.items.length} আইটেম · {inv.totalUnits} পিস
                                {inv.courierFee > 0 &&
                                  ` · কুরিয়ার ${formatBDT(inv.courierFee)}`}
                                {inv.loggedCashbookExpense &&
                                  " · ক্যাশবুক এন্ট্রি যুক্ত"}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#111827] num text-sm">
                              {formatBDT(inv.grandTotal)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handlePrintVoucher(inv)}
                              className="ledger-btn-secondary py-1 px-2 text-[11px]"
                              title="ভাউচার প্রিন্ট করুন"
                            >
                              <Printer className="w-3 h-3" />
                              প্রিন্ট
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteHistory(inv.id, inv.invoiceNo)
                              }
                              className="p-1 text-[#b91c1c] hover:bg-[#fef2f2] rounded-[4px] cursor-pointer"
                              title="হিস্ট্রি মুছুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-[#e5e7eb] p-3 space-y-2">
                            {inv.notes && (
                              <div className="text-[11px] text-[#4b5563]">
                                <strong>নোট:</strong> {inv.notes}
                              </div>
                            )}
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse text-[11px]">
                                <thead>
                                  <tr className="border-b border-[#e5e7eb] text-[#4b5563]">
                                    <th className="py-1.5 pr-2">পার্টস</th>
                                    <th className="py-1.5 px-2 text-right">পরিমাণ</th>
                                    <th className="py-1.5 px-2 text-right">ক্রয়মূল্য</th>
                                    <th className="py-1.5 px-2 text-right">আপডেটেড গড়</th>
                                    <th className="py-1.5 pl-2 text-right">মোট</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f3f4f6] num">
                                  {inv.items.map((item) => (
                                    <tr key={item.partId}>
                                      <td className="py-1.5 pr-2 font-medium text-[#111827]">
                                        {item.partName}{" "}
                                        <span className="text-[#4b5563] font-mono text-[10px]">
                                          ({item.partId})
                                        </span>
                                      </td>
                                      <td className="py-1.5 px-2 text-right">
                                        +{item.receivedQty}
                                      </td>
                                      <td className="py-1.5 px-2 text-right">
                                        {formatBDT(item.unitBuyPrice)}
                                      </td>
                                      <td className="py-1.5 px-2 text-right text-[#0f766e]">
                                        {formatBDT(item.newUnitPrice)}
                                      </td>
                                      <td className="py-1.5 pl-2 text-right font-semibold">
                                        {formatBDT(item.lineTotal)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

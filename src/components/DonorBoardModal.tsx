"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Cpu,
  Download,
  Edit3,
  Plus,
  Scissors,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  COMMON_DONOR_PARTS_PRESETS,
  DONOR_BOARD_SOURCES,
  DONOR_BOARD_SOURCE_LABELS,
  DONOR_BOARD_STATUSES,
  DONOR_BOARD_STATUS_LABELS,
  DonorBoard,
  DonorBoardSource,
  DonorBoardStatus,
  buildDonorBoardsCsv,
  computeDonorBoardSummary,
  createDonorBoard,
  filterDonorBoards,
  getBoardSavedValue,
  harvestPartFromBoard,
  loadDonorBoards,
  parsePartsList,
  saveDonorBoards,
} from "@/lib/donorBoards";

interface DonorBoardModalProps {
  open: boolean;
  onClose: () => void;
  onUsableCountChange?: (count: number) => void;
}

const STATUS_BADGE_CLASS: Record<DonorBoardStatus, string> = {
  intact: "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]",
  partial: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  depleted: "bg-[#f3f4f6] text-[#4b5563] border-[#d1d5db]",
};

export function DonorBoardModal({
  open,
  onClose,
  onUsableCountChange,
}: DonorBoardModalProps) {
  const { createTransaction, showToast } = useLedger();

  const [boards, setBoards] = useState<DonorBoard[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    DonorBoardStatus | "USABLE" | "ALL"
  >("USABLE");

  // Add / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingBoard, setEditingBoard] = useState<DonorBoard | null>(null);
  const [brand, setBrand] = useState("");
  const [deviceModel, setDeviceModel] = useState("");
  const [boardCode, setBoardCode] = useState("");
  const [storageBin, setStorageBin] = useState("");
  const [source, setSource] = useState<DonorBoardSource>("customer_scrap");
  const [purchaseCost, setPurchaseCost] = useState("");
  const [availablePartsText, setAvailablePartsText] = useState("");
  const [status, setStatus] = useState<DonorBoardStatus>("intact");
  const [notes, setNotes] = useState("");
  const [recordPurchaseExpense, setRecordPurchaseExpense] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Harvest inline panel state
  const [harvestBoardId, setHarvestBoardId] = useState<string | null>(null);
  const [harvestPartName, setHarvestPartName] = useState("");
  const [harvestSavedValue, setHarvestSavedValue] = useState("");
  const [harvestJobId, setHarvestJobId] = useState("");
  const [harvestNote, setHarvestNote] = useState("");

  const today = todayDateKey();

  useEffect(() => {
    if (!open) return;
    const loaded = loadDonorBoards();
    setBoards(loaded);
    onUsableCountChange?.(computeDonorBoardSummary(loaded).usableBoards);
  }, [open, onUsableCountChange]);

  const persistBoards = (nextBoards: DonorBoard[]) => {
    setBoards(nextBoards);
    saveDonorBoards(nextBoards);
    onUsableCountChange?.(computeDonorBoardSummary(nextBoards).usableBoards);
  };

  const summary = useMemo(() => computeDonorBoardSummary(boards), [boards]);

  const filtered = useMemo(
    () => filterDonorBoards(boards, query, statusFilter),
    [boards, query, statusFilter]
  );

  const resetForm = () => {
    setEditingBoard(null);
    setBrand("");
    setDeviceModel("");
    setBoardCode("");
    setStorageBin("");
    setSource("customer_scrap");
    setPurchaseCost("");
    setAvailablePartsText("");
    setStatus("intact");
    setNotes("");
    setRecordPurchaseExpense(false);
    setFormError(null);
  };

  const openNewForm = () => {
    resetForm();
    setHarvestBoardId(null);
    setFormOpen(true);
  };

  const openEditForm = (board: DonorBoard) => {
    setEditingBoard(board);
    setBrand(board.brand);
    setDeviceModel(board.device_model);
    setBoardCode(board.board_code);
    setStorageBin(board.storage_bin);
    setSource(board.source);
    setPurchaseCost(String(board.purchase_cost));
    setAvailablePartsText(board.available_parts.join(", "));
    setStatus(board.status);
    setNotes(board.notes);
    setRecordPurchaseExpense(false);
    setFormError(null);
    setHarvestBoardId(null);
    setFormOpen(true);
  };

  const appendPresetPart = (preset: string) => {
    const current = parsePartsList(availablePartsText);
    if (!current.some((p) => p.toLowerCase() === preset.toLowerCase())) {
      setAvailablePartsText([...current, preset].join(", "));
    }
  };

  const handleSaveBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!deviceModel.trim()) {
      setFormError("ডিভাইস মডেল লিখুন (যেমন: Redmi Note 10 Pro)।");
      return;
    }
    const cost = Math.max(0, Math.round(Number(purchaseCost) || 0));
    const parsedParts = parsePartsList(availablePartsText);

    if (editingBoard) {
      const updated = boards.map((item) =>
        item.id === editingBoard.id
          ? {
              ...item,
              brand: brand.trim() || "অন্যান্য",
              device_model: deviceModel.trim(),
              board_code: boardCode.trim(),
              storage_bin: storageBin.trim(),
              source,
              purchase_cost: cost,
              available_parts: parsedParts,
              status,
              notes: notes.trim(),
              updated_at: new Date().toISOString(),
            }
          : item
      );
      persistBoards(updated);
      showToast(`ডোনার বোর্ড আপডেট হয়েছে: ${editingBoard.id}`);
    } else {
      const created = createDonorBoard(
        {
          brand: brand.trim() || "অন্যান্য",
          device_model: deviceModel,
          board_code: boardCode,
          storage_bin: storageBin,
          source,
          purchase_cost: cost,
          available_parts: parsedParts,
          status: parsedParts.length === 0 ? "depleted" : status,
          notes,
        },
        boards,
        today
      );
      persistBoards([created, ...boards]);

      if (recordPurchaseExpense && cost > 0) {
        try {
          await createTransaction({
            date: today,
            type: "expense",
            category: "parts",
            amount: cost,
            description: `ডোনার বোর্ড ক্রয় (${created.id}) — ${created.brand} ${created.device_model}`,
          });
          showToast(
            `ডোনার বোর্ড ${created.id} সেভ ও ${formatBDT(cost)} ক্যাশবুকে খরচ হিসেবে যোগ হয়েছে`
          );
        } catch {
          showToast(`ডোনার বোর্ড সেভ হয়েছে: ${created.id}`);
        }
      } else {
        showToast(`নতুন ডোনার বোর্ড সেভ হয়েছে: ${created.id}`);
      }
    }

    setFormOpen(false);
    resetForm();
  };

  const openHarvestPanel = (board: DonorBoard, prefillPart: string = "") => {
    setFormOpen(false);
    setHarvestBoardId(board.id);
    setHarvestPartName(prefillPart || board.available_parts[0] || "");
    setHarvestSavedValue("");
    setHarvestJobId("");
    setHarvestNote("");
  };

  const handleConfirmHarvest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!harvestBoardId || !harvestPartName.trim()) return;
    const saved = Math.max(0, Math.round(Number(harvestSavedValue) || 0));
    const updated = boards.map((board) =>
      board.id === harvestBoardId
        ? harvestPartFromBoard(
            board,
            harvestPartName,
            saved,
            harvestJobId,
            harvestNote,
            today
          )
        : board
    );
    persistBoards(updated);
    showToast(
      `${harvestBoardId} থেকে "${harvestPartName.trim()}" তোলা হয়েছে${saved > 0 ? ` (সাশ্রয় ${formatBDT(saved)})` : ""}`
    );
    setHarvestBoardId(null);
  };

  const handleDeleteBoard = (board: DonorBoard) => {
    const updated = boards.filter((item) => item.id !== board.id);
    persistBoards(updated);
    if (harvestBoardId === board.id) setHarvestBoardId(null);
    showToast(`ডোনার বোর্ড মুছে ফেলা হয়েছে: ${board.id}`);
  };

  const handleExportCsv = () => {
    const csv = buildDonorBoardsCsv(boards);
    const filename = `mobile-doctor-donor-boards-${today}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`ডোনার বোর্ড CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  if (!open) return null;

  const activeHarvestBoard = harvestBoardId
    ? boards.find((b) => b.id === harvestBoardId) || null
    : null;
  const previewCost = Math.max(0, Math.round(Number(purchaseCost) || 0));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="ডোনার মাদারবোর্ড ও স্যালভেজ আইসি রেজিস্টার"
    >
      <div className="w-full max-w-5xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-sm font-bold text-[#111827]">
                ডোনার মাদারবোর্ড ও স্যালভেজ আইসি রেজিস্টার (Donor Board &amp; IC Salvage)
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                স্ক্র্যাপ বোর্ডের ট্রে/বক্স লোকেশন, অবশিষ্ট PMIC/FPC/কয়েল সার্চ এবং পার্টস তোলার সাশ্রয় হিসাব
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={boards.length === 0}
              className="ledger-btn-secondary text-xs py-1 px-2.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : openNewForm())}
              className="ledger-btn-primary text-xs py-1 px-2.5"
              id="add-donor-board-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              {formOpen ? "ফর্ম বন্ধ করুন" : "নতুন ডোনার বোর্ড"}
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
            <div className="text-[11px] text-[#4b5563]">ব্যবহারযোগ্য বোর্ড</div>
            <div className="num text-lg font-bold text-[#111827] mt-0.5">
              {summary.usableBoards}টি{" "}
              <span className="text-xs font-medium text-[#4b5563]">
                / {summary.totalBoards}
              </span>
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              অক্ষত {summary.intactCount} • আংশিক {summary.partialCount} • শেষ{" "}
              {summary.depletedCount}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">
              অবশিষ্ট / তোলা পার্টস
            </div>
            <div className="num text-lg font-bold text-[#0f766e] mt-0.5">
              {summary.totalAvailableParts}টি আছে
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              মোট তোলা (Harvested): {summary.totalHarvestedCount}টি আইসি/পার্টস
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">
              স্যালভেজ সাশ্রয় (Saved)
            </div>
            <div className="num text-lg font-bold text-[#15803d] mt-0.5">
              {formatBDT(summary.totalSalvageValueSaved)}
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              বোর্ড ক্রয় খরচ: {formatBDT(summary.totalPurchaseCost)}
            </div>
          </div>

          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">নিট স্যালভেজ লাভ (ROI)</div>
            <div
              className={`num text-lg font-bold mt-0.5 ${
                summary.netSalvageGain >= 0
                  ? "text-[#15803d]"
                  : "text-[#b91c1c]"
              }`}
            >
              {formatBDT(summary.netSalvageGain)}
            </div>
            <div className="text-[10px] text-[#6b7280] num mt-0.5">
              সাশ্রয় − ডোনার বোর্ড ক্রয়মূল্য
            </div>
          </div>
        </div>

        {/* Inline Add/Edit Board Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveBoard}
            className="border-b border-[#d1d5db] bg-[#f9fafb] p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#111827]">
                {editingBoard
                  ? `ডোনার বোর্ড এডিট — ${editingBoard.id}`
                  : "নতুন ডোনার মাদারবোর্ড যোগ করুন"}
              </h4>
            </div>

            {formError && (
              <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ব্র্যান্ড
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="Xiaomi / Samsung / iPhone"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ডিভাইস মডেল <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: Redmi Note 10 Pro"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  বোর্ড / CPU / PMIC কোড
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white font-mono"
                  placeholder="যেমন: SM7150 / PMI632 / WTR2965"
                  value={boardCode}
                  onChange={(e) => setBoardCode(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ট্রে / বক্স লোকেশন
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: ট্রে-A2 / বক্স-01"
                  value={storageBin}
                  onChange={(e) => setStorageBin(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#111827] mb-1">
                বোর্ডে থাকা ভালো আইসি/কানেক্টর (কমা দিয়ে আলাদা করুন)
              </label>
              <input
                type="text"
                className="ledger-input bg-white"
                placeholder="যেমন: PMI632, PM7150L, Display FPC, Backlight Coil, Audio IC"
                value={availablePartsText}
                onChange={(e) => setAvailablePartsText(e.target.value)}
              />
              <div className="flex flex-wrap items-center gap-1 mt-1.5">
                <span className="text-[10px] text-[#6b7280] mr-1">
                  কুইক যোগ:
                </span>
                {COMMON_DONOR_PARTS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => appendPresetPart(preset)}
                    className="px-1.5 py-0.5 rounded-[3px] border border-[#d1d5db] bg-white hover:bg-[#f0fdfa] hover:border-[#99f6e4] text-[10px] text-[#374151] cursor-pointer"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block font-semibold text-[#111827] mb-1">
                  উৎস (Source)
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={source}
                  onChange={(e) =>
                    setSource(e.target.value as DonorBoardSource)
                  }
                >
                  {DONOR_BOARD_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {DONOR_BOARD_SOURCE_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#111827] mb-1">
                  ক্রয়মূল্য (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num"
                  placeholder="0"
                  value={purchaseCost}
                  onChange={(e) => setPurchaseCost(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#111827] mb-1">
                  স্ট্যাটাস
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as DonorBoardStatus)
                  }
                >
                  {DONOR_BOARD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {DONOR_BOARD_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <label className="block font-semibold text-[#111827] mb-1">
                  নোট
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: CPU ডেড, বাকি লাইন ওকে"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div className="col-span-2 sm:col-span-2 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    resetForm();
                  }}
                  className="ledger-btn-secondary py-1.5 px-2.5"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="ledger-btn-primary py-1.5 px-3"
                >
                  {editingBoard ? "আপডেট" : "সেভ"}
                </button>
              </div>
            </div>

            {!editingBoard && previewCost > 0 && (
              <label className="inline-flex items-center gap-2 text-[#111827] cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={recordPurchaseExpense}
                  onChange={(e) => setRecordPurchaseExpense(e.target.checked)}
                  className="accent-[#0f766e]"
                />
                <span>
                  ডোনার বোর্ড ক্রয়মূল্য ({formatBDT(previewCost)}) ক্যাশবুকে পার্টস খরচ হিসেবে যোগ করুন
                </span>
              </label>
            )}
          </form>
        )}

        {/* Inline Harvest Part Panel */}
        {activeHarvestBoard && (
          <form
            onSubmit={handleConfirmHarvest}
            className="border-b border-[#99f6e4] bg-[#f0fdfa] px-4 py-3 text-xs space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-[#0f766e] flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5" />
                পার্টস তোলা রেকর্ড — {activeHarvestBoard.id} (
                {activeHarvestBoard.device_model})
              </div>
              <button
                type="button"
                onClick={() => setHarvestBoardId(null)}
                className="text-[#4b5563] hover:text-[#111827] text-[11px] font-semibold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-4">
                <label className="block font-semibold text-[#111827] mb-1">
                  কোন আইসি / পার্টস তোলা হলো *
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: PMI632 / Display FPC"
                  value={harvestPartName}
                  onChange={(e) => setHarvestPartName(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#111827] mb-1">
                  আনুমানিক সাশ্রয় (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  className="ledger-input bg-white num"
                  placeholder="যেমন: 400"
                  value={harvestSavedValue}
                  onChange={(e) => setHarvestSavedValue(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#111827] mb-1">
                  জব আইডি (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white font-mono"
                  placeholder="MD-..."
                  value={harvestJobId}
                  onChange={(e) => setHarvestJobId(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#111827] mb-1">
                  নোট
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="কাজের বিবরণ"
                  value={harvestNote}
                  onChange={(e) => setHarvestNote(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  className="ledger-btn-primary py-1.5 w-full justify-center"
                >
                  রেকর্ড করুন
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter & Search Bar */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ["USABLE", `ব্যবহারযোগ্য (${summary.usableBoards})`],
                ["ALL", `সব (${summary.totalBoards})`],
                ["intact", `অক্ষত (${summary.intactCount})`],
                ["partial", `আংশিক (${summary.partialCount})`],
                ["depleted", `নিঃশেষিত (${summary.depletedCount})`],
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

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 py-1 text-xs"
              placeholder="IC নম্বর (PMI632), মডেল, FPC বা ট্রে খুঁজুন..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Dense Ledger Table */}
        <div className="overflow-x-auto max-h-[55vh] ledger-scroll">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#6b7280]">
              কোনো ডোনার মাদারবোর্ড পাওয়া যায়নি। উপরে{" "}
              <strong className="text-[#111827]">“নতুন ডোনার বোর্ড”</strong> বাটনে ক্লিক করে ওয়ার্কশপের স্ক্র্যাপ বোর্ড নথিভুক্ত করুন।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs min-w-[820px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151] sticky top-0">
                  <th className="py-2 px-3">আইডি ও ট্রে</th>
                  <th className="py-2 px-2">মডেল ও IC/বোর্ড স্পেক</th>
                  <th className="py-2 px-2">অবশিষ্ট পার্টস (তুলতে ক্লিক করুন)</th>
                  <th className="py-2 px-2 text-right">খরচ / সাশ্রয়</th>
                  <th className="py-2 px-2">স্ট্যাটাস</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filtered.map((board) => {
                  const savedValue = getBoardSavedValue(board);
                  return (
                    <tr key={board.id} className="hover:bg-[#f9fafb] align-top">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0f766e]">
                          {board.id}
                        </div>
                        <div className="text-[11px] font-semibold text-[#111827]">
                          {board.storage_bin || "—"}
                        </div>
                        <div className="text-[10px] text-[#6b7280] num">
                          {board.added_date}
                        </div>
                      </td>

                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-[#111827]">
                          {board.brand} {board.device_model}
                        </div>
                        {board.board_code && (
                          <div className="font-mono text-[11px] text-[#374151]">
                            {board.board_code}
                          </div>
                        )}
                        <div className="text-[10px] text-[#6b7280]">
                          {DONOR_BOARD_SOURCE_LABELS[board.source]}
                          {board.notes ? ` · ${board.notes}` : ""}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 max-w-[290px]">
                        {board.available_parts.length === 0 ? (
                          <span className="text-[11px] text-[#6b7280]">
                            কোনো পার্টস বাকি নেই
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {board.available_parts.map((part) => (
                              <button
                                key={part}
                                type="button"
                                onClick={() => openHarvestPanel(board, part)}
                                className="px-1.5 py-0.5 rounded-[3px] border border-[#d1d5db] bg-[#f9fafb] hover:bg-[#f0fdfa] hover:border-[#99f6e4] hover:text-[#0f766e] text-[10px] font-medium text-[#111827] cursor-pointer"
                                title={`"${part}" বোর্ড থেকে তোলা রেকর্ড করুন`}
                              >
                                {part}
                              </button>
                            ))}
                          </div>
                        )}
                        {board.harvested_logs.length > 0 && (
                          <div className="mt-1.5 text-[10px] text-[#4b5563]">
                            তোলা হয়েছে ({board.harvested_logs.length}টি):{" "}
                            {board.harvested_logs
                              .slice(0, 3)
                              .map((l) => l.part_name)
                              .join(", ")}
                            {board.harvested_logs.length > 3 ? "…" : ""}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2 text-right num whitespace-nowrap">
                        <div className="text-[11px] text-[#4b5563]">
                          খরচ: {formatBDT(board.purchase_cost)}
                        </div>
                        <div className="font-bold text-[#15803d]">
                          সাশ্রয়: {formatBDT(savedValue)}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded-[4px] border text-[10px] font-bold ${STATUS_BADGE_CLASS[board.status]}`}
                        >
                          {DONOR_BOARD_STATUS_LABELS[board.status]}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openHarvestPanel(board)}
                            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] text-[10px] font-bold cursor-pointer"
                            title="এই বোর্ড থেকে আইসি/পার্টস তোলার এন্ট্রি দিন"
                          >
                            <Scissors className="w-3 h-3" />
                            পার্টস তুলুন
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(board)}
                            className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f3f4f6] cursor-pointer"
                            title="এডিট"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBoard(board)}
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

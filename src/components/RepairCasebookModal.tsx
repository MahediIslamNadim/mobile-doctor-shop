"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  CASE_DIFFICULTIES,
  CASE_DIFFICULTY_LABELS,
  CASE_FAULT_CATEGORIES,
  CASE_FAULT_CATEGORY_LABELS,
  CaseDifficulty,
  CaseFaultCategory,
  RepairCaseEntry,
  buildCasebookCsv,
  computeCasebookSummary,
  createRepairCaseEntry,
  filterRepairCases,
  incrementCaseReuse,
  loadRepairCasebook,
  saveRepairCasebook,
} from "@/lib/repairCasebook";

interface RepairCasebookModalProps {
  open: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}

const DIFFICULTY_BADGE_CLASS: Record<CaseDifficulty, string> = {
  easy: "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]",
  medium: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  advanced_ic: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
};

export function RepairCasebookModal({
  open,
  onClose,
  onCountChange,
}: RepairCasebookModalProps) {
  const { showToast } = useLedger();

  const [entries, setEntries] = useState<RepairCaseEntry[]>([]);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    CaseFaultCategory | "ALL"
  >("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState<
    CaseDifficulty | "ALL"
  >("ALL");

  // Add / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<RepairCaseEntry | null>(null);
  const [brand, setBrand] = useState("");
  const [deviceModel, setDeviceModel] = useState("");
  const [faultCategory, setFaultCategory] =
    useState<CaseFaultCategory>("power_dead");
  const [difficulty, setDifficulty] = useState<CaseDifficulty>("advanced_ic");
  const [symptom, setSymptom] = useState("");
  const [icOrLine, setIcOrLine] = useState("");
  const [solutionSteps, setSolutionSteps] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("45");
  const [typicalCharge, setTypicalCharge] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const today = todayDateKey();

  useEffect(() => {
    if (!open) return;
    const loaded = loadRepairCasebook();
    setEntries(loaded);
    onCountChange?.(loaded.length);
  }, [open, onCountChange]);

  const persistEntries = (next: RepairCaseEntry[]) => {
    setEntries(next);
    saveRepairCasebook(next);
    onCountChange?.(next.length);
  };

  const summary = useMemo(() => computeCasebookSummary(entries), [entries]);
  const filtered = useMemo(
    () => filterRepairCases(entries, query, categoryFilter, difficultyFilter),
    [entries, query, categoryFilter, difficultyFilter]
  );

  const resetForm = () => {
    setEditingEntry(null);
    setBrand("");
    setDeviceModel("");
    setFaultCategory("power_dead");
    setDifficulty("advanced_ic");
    setSymptom("");
    setIcOrLine("");
    setSolutionSteps("");
    setEstimatedMinutes("45");
    setTypicalCharge("");
    setFormError(null);
  };

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (entry: RepairCaseEntry) => {
    setEditingEntry(entry);
    setBrand(entry.brand);
    setDeviceModel(entry.device_model);
    setFaultCategory(entry.fault_category);
    setDifficulty(entry.difficulty);
    setSymptom(entry.symptom);
    setIcOrLine(entry.ic_or_line);
    setSolutionSteps(entry.solution_steps);
    setEstimatedMinutes(String(entry.estimated_minutes));
    setTypicalCharge(String(entry.typical_charge));
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!deviceModel.trim() || !symptom.trim() || !solutionSteps.trim()) {
      setFormError("ডিভাইস মডেল, সমস্যার লক্ষণ এবং পরীক্ষিত সমাধান লিখুন।");
      return;
    }

    const mins = Math.max(0, Math.round(Number(estimatedMinutes) || 0));
    const charge = Math.max(0, Math.round(Number(typicalCharge) || 0));

    if (editingEntry) {
      const updated = entries.map((item) =>
        item.id === editingEntry.id
          ? {
              ...item,
              brand: brand.trim() || "অন্যান্য",
              device_model: deviceModel.trim(),
              fault_category: faultCategory,
              difficulty,
              symptom: symptom.trim(),
              ic_or_line: icOrLine.trim(),
              solution_steps: solutionSteps.trim(),
              estimated_minutes: mins,
              typical_charge: charge,
              updated_at: new Date().toISOString(),
            }
          : item
      );
      persistEntries(updated);
      showToast(`কেসবুক নোট আপডেট হয়েছে: ${editingEntry.id}`);
    } else {
      const created = createRepairCaseEntry(
        {
          brand: brand.trim() || "অন্যান্য",
          device_model: deviceModel,
          fault_category: faultCategory,
          difficulty,
          symptom,
          ic_or_line: icOrLine,
          solution_steps: solutionSteps,
          estimated_minutes: mins,
          typical_charge: charge,
        },
        entries,
        today
      );
      persistEntries([created, ...entries]);
      showToast(`নতুন রিপেয়ার সল্যুশন সংরক্ষিত হয়েছে: ${created.id}`);
    }

    setFormOpen(false);
    resetForm();
  };

  const handleMarkReused = (entry: RepairCaseEntry) => {
    const updated = entries.map((item) =>
      item.id === entry.id ? incrementCaseReuse(item) : item
    );
    persistEntries(updated);
    showToast(`${entry.device_model} (${entry.id}) — ব্যবহার সংখ্যা +১ যোগ হয়েছে`);
  };

  const handleDeleteEntry = (entry: RepairCaseEntry) => {
    const updated = entries.filter((item) => item.id !== entry.id);
    persistEntries(updated);
    showToast(`কেসবুক নোট মুছে ফেলা হয়েছে: ${entry.id}`);
  };

  const handleExportCsv = () => {
    const csv = buildCasebookCsv(entries);
    const filename = `mobile-doctor-repair-casebook-${today}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`রিপেয়ার কেসবুক CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="আইসি ও মাদারবোর্ড রিপেয়ার কেসবুক"
    >
      <div className="w-full max-w-5xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-sm font-bold text-[#111827]">
                আইসি ও মাদারবোর্ড রিপেয়ার কেসবুক (IC Fault &amp; Solution Casebook)
              </h3>
              <p className="text-[11px] text-[#4b5563]">
                পরীক্ষিত ডেড/চার্জিং/ব্যাকলাইট/নেটওয়ার্ক সমাধান, ডায়োড রিডিং ও স্ট্যান্ডার্ড চার্জ নোটবুক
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
              id="add-casebook-entry-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              {formOpen ? "ফর্ম বন্ধ করুন" : "নতুন সল্যুশন নোট"}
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
            <div className="text-[11px] text-[#4b5563]">মোট সংরক্ষিত সল্যুশন</div>
            <div className="num text-lg font-bold text-[#111827] mt-0.5">
              {summary.totalCases}টি
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              শীর্ষ খাত:{" "}
              {summary.topCategory
                ? CASE_FAULT_CATEGORY_LABELS[summary.topCategory]
                : "—"}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">জটিল IC সল্যুশন</div>
            <div className="num text-lg font-bold text-[#b91c1c] mt-0.5">
              {summary.advancedIcCount}টি
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              মাদারবোর্ড ও চিপ-লেভেল কেস
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">পুনর্ব্যবহার (Reused)</div>
            <div className="num text-lg font-bold text-[#0f766e] mt-0.5">
              {summary.totalReuses} বার
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              রিপিট ফল্ট দ্রুত সমাধান হয়েছে
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">গড় রিপেয়ার চার্জ</div>
            <div className="num text-lg font-bold text-[#15803d] mt-0.5">
              {summary.avgCharge > 0 ? formatBDT(summary.avgCharge) : "—"}
            </div>
            <div className="text-[10px] text-[#6b7280] mt-0.5">
              কেসবুকে নথিভুক্ত গড় বিল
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
                ? `সল্যুশন এডিট — ${editingEntry.id}`
                : "নতুন পরীক্ষিত রিপেয়ার সল্যুশন যোগ করুন"}
            </h4>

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
                  placeholder="যেমন: Poco X3 Pro / Samsung A52"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  ফল্ট ক্যাটাগরি
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={faultCategory}
                  onChange={(e) =>
                    setFaultCategory(e.target.value as CaseFaultCategory)
                  }
                >
                  {CASE_FAULT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CASE_FAULT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  কাজের স্তর (Difficulty)
                </label>
                <select
                  className="ledger-select bg-white w-full"
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as CaseDifficulty)
                  }
                >
                  {CASE_DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {CASE_DIFFICULTY_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  সমস্যার লক্ষণ (Symptom) <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white"
                  placeholder="যেমন: ফেক চার্জিং ০.৪A আটকে থাকে / ডেড ৯০০৮ পোর্ট"
                  value={symptom}
                  onChange={(e) => setSymptom(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111827] mb-1">
                  IC নম্বর / লাইন / ডায়োড রিডিং
                </label>
                <input
                  type="text"
                  className="ledger-input bg-white font-mono"
                  placeholder="যেমন: PMI632 / VPH_PWR 0.415V / 10uH Boost Coil"
                  value={icOrLine}
                  onChange={(e) => setIcOrLine(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#111827] mb-1">
                পরীক্ষিত সমাধান ধাপসমূহ (Verified Fix) <span className="text-[#b91c1c]">*</span>
              </label>
              <textarea
                rows={2}
                className="ledger-input bg-white"
                placeholder="কীভাবে সমাধান হলো: কোন আইসি রিবল/বদল, তাপমাত্রা, জাম্পার বা ভোল্টেজ চেক..."
                value={solutionSteps}
                onChange={(e) => setSolutionSteps(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    সময় (মিনিট)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="ledger-input bg-white num w-24"
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111827] mb-1">
                    স্ট্যান্ডার্ড চার্জ (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="ledger-input bg-white num w-32"
                    placeholder="যেমন: 1500"
                    value={typicalCharge}
                    onChange={(e) => setTypicalCharge(e.target.value)}
                  />
                </div>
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
                  {editingEntry ? "আপডেট করুন" : "কেসবুকে সেভ করুন"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter & Search Bar */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="ledger-select text-xs py-1"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as CaseFaultCategory | "ALL")
              }
            >
              <option value="ALL">সব ফল্ট ক্যাটাগরি</option>
              {CASE_FAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CASE_FAULT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <select
              className="ledger-select text-xs py-1"
              value={difficultyFilter}
              onChange={(e) =>
                setDifficultyFilter(e.target.value as CaseDifficulty | "ALL")
              }
            >
              <option value="ALL">সব স্তর</option>
              {CASE_DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {CASE_DIFFICULTY_LABELS[d]}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input pl-8 py-1 text-xs"
              placeholder="মডেল, IC নম্বর (PMI632), ব্যাকলাইট বা লক্ষণ..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Casebook Table */}
        <div className="overflow-x-auto max-h-[55vh] ledger-scroll">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#6b7280]">
              কোনো সল্যুশন নোট পাওয়া যায়নি। কঠিন কোনো মাদারবোর্ড/IC কাজ সফল হলে{" "}
              <strong className="text-[#111827]">“নতুন সল্যুশন নোট”</strong> বাটনে ক্লিক করে সংরক্ষণ করুন।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs min-w-[820px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151] sticky top-0">
                  <th className="py-2 px-3">আইডি ও মডেল</th>
                  <th className="py-2 px-2">সমস্যা ও IC/ডায়োড রিডিং</th>
                  <th className="py-2 px-2">পরীক্ষিত সমাধান</th>
                  <th className="py-2 px-2 text-right">সময় / চার্জ</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#f9fafb] align-top">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#0f766e]">
                          {entry.id}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded-[3px] border text-[10px] font-bold ${DIFFICULTY_BADGE_CLASS[entry.difficulty]}`}
                        >
                          {CASE_DIFFICULTY_LABELS[entry.difficulty]}
                        </span>
                      </div>
                      <div className="font-semibold text-[#111827] mt-0.5">
                        {entry.brand} {entry.device_model}
                      </div>
                      <div className="text-[10px] text-[#4b5563]">
                        {CASE_FAULT_CATEGORY_LABELS[entry.fault_category]}
                      </div>
                    </td>

                    <td className="py-2.5 px-2 max-w-[230px]">
                      <div className="font-semibold text-[#111827]">
                        {entry.symptom}
                      </div>
                      {entry.ic_or_line && (
                        <div className="font-mono text-[11px] text-[#0f766e] mt-0.5">
                          {entry.ic_or_line}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-2 max-w-[280px] text-[#374151] whitespace-pre-wrap">
                      {entry.solution_steps}
                    </td>

                    <td className="py-2.5 px-2 text-right num whitespace-nowrap">
                      <div className="font-bold text-[#15803d]">
                        {entry.typical_charge > 0
                          ? formatBDT(entry.typical_charge)
                          : "—"}
                      </div>
                      <div className="text-[10px] text-[#4b5563]">
                        {entry.estimated_minutes > 0
                          ? `~${entry.estimated_minutes} মিনিট`
                          : "—"}
                      </div>
                      <div className="text-[10px] text-[#0f766e] font-semibold mt-0.5">
                        ব্যবহৃত: {entry.times_reused} বার
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMarkReused(entry)}
                          className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] hover:bg-[#ccfbf1] text-[10px] font-bold cursor-pointer"
                          title="এই সল্যুশনটি আবার কাজে লাগলে +১ যোগ করুন"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          +১ ব্যবহৃত
                        </button>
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
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

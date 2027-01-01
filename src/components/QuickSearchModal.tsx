"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Keyboard,
  Package,
  ReceiptText,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT } from "@/lib/format";
import { sanitizePhotoUrl } from "@/lib/photoEvidence";
import {
  clampSearchIndex,
  searchLedgerQuick,
  SHORTCUT_DEFINITIONS,
} from "@/lib/shortcuts";
import { ActiveTab, RepairJob } from "@/lib/types";
import { PhotoEvidenceModal } from "./PhotoEvidenceModal";
import { JobStatusBadge } from "./StatusBadge";

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectJob: (job: RepairJob) => void;
  onOpenReceipt: (job: RepairJob) => void;
  onNavigateTab: (tab: ActiveTab) => void;
}

export function QuickSearchModal({
  open,
  onClose,
  onSelectJob,
  onOpenReceipt,
  onNavigateTab,
}: QuickSearchModalProps) {
  const { jobs, inventoryParts } = useLedger();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [photoJob, setPhotoJob] = useState<RepairJob | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      setPhotoJob(null);
      const t = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(t);
    }
  }, [open]);

  const results = useMemo(
    () => searchLedgerQuick(query, jobs, inventoryParts, 8),
    [query, jobs, inventoryParts]
  );

  const totalCount = results.jobs.length + results.parts.length;

  useEffect(() => {
    setSelectedIndex(totalCount > 0 ? 0 : -1);
  }, [query, totalCount]);

  if (!open) return null;

  const hasResults = totalCount > 0;

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!hasResults) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => clampSearchIndex(prev, 1, totalCount));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => clampSearchIndex(prev, -1, totalCount));
    } else if (e.key === "Enter" && selectedIndex >= 0) {
      e.preventDefault();
      if (selectedIndex < results.jobs.length) {
        const chosenJob = results.jobs[selectedIndex];
        if (chosenJob) {
          onSelectJob(chosenJob);
          onClose();
        }
      } else {
        onNavigateTab("inventory");
        onClose();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:pt-16 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-search-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-2 border-b border-[#d1d5db] bg-[#f9fafb] px-3.5 py-2.5">
          <Search className="w-4 h-4 text-[#0f766e] shrink-0" />
          <input
            ref={inputRef}
            id="quick-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="কুইক সার্চ: Job ID, Seal, ফোন (০১৭...), মডেল, ফিজিক্যাল মার্ক বা পার্টস..."
            className="w-full bg-transparent text-xs text-[#111827] placeholder-[#6b7280] focus:outline-none"
            aria-label="কুইক সার্চ"
          />
          <span
            id="quick-search-title"
            className="hidden sm:inline-block font-mono text-[10px] border border-[#d1d5db] bg-white rounded-[3px] px-1.5 py-0.5 text-[#4b5563]"
          >
            Esc
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#4b5563] hover:text-[#111827] cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Body */}
        <div className="max-h-[65vh] overflow-y-auto ledger-scroll divide-y divide-[#e5e7eb]">
          {!hasResults ? (
            <div className="p-6 text-center text-xs text-[#4b5563]">
              “{query}” দিয়ে কোনো জব বা পার্টস পাওয়া যায়নি।
            </div>
          ) : (
            <>
              {results.jobs.length > 0 && (
                <div>
                  <div className="px-3.5 py-1.5 bg-[#f9fafb] text-[10px] font-bold uppercase tracking-wide text-[#4b5563] flex items-center gap-1.5">
                    <Wrench className="w-3 h-3 text-[#0f766e]" />
                    রিপেয়ার জব ({results.jobs.length})
                  </div>
                  <div className="divide-y divide-[#e5e7eb]">
                    {results.jobs.map((job, idx) => {
                      const isActive = selectedIndex === idx;
                      const hasPhoto = Boolean(sanitizePhotoUrl(job.photo_url));
                      return (
                        <div
                          key={job.id}
                          onMouseEnter={() => setSelectedIndex(idx)}
                          className={`px-3.5 py-2 flex items-center justify-between gap-2 text-xs border-l-2 ${
                            isActive
                              ? "bg-[#f0fdfa] border-[#0f766e]"
                              : "border-transparent hover:bg-[#f9fafb]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectJob(job);
                              onClose();
                            }}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-[#0f766e]">
                                {job.id}
                              </span>
                              <span className="font-semibold text-[#111827] truncate">
                                {job.customer_name}
                              </span>
                              <span className="num text-[11px] text-[#4b5563]">
                                {job.customer_phone}
                              </span>
                              <JobStatusBadge status={job.status} />
                            </div>
                            <div className="text-[11px] text-[#4b5563] truncate mt-0.5">
                              {job.device_model} — {job.problem}
                              {job.due_amount > 0 && (
                                <span className="ml-2 num font-semibold text-[#b45309]">
                                  বাকি {formatBDT(job.due_amount)}
                                </span>
                              )}
                            </div>
                          </button>
                          <div className="shrink-0 flex items-center gap-1">
                            {hasPhoto && (
                              <button
                                type="button"
                                onClick={() => setPhotoJob(job)}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] px-2 py-1 text-[11px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer"
                                title="ড্যামেজ প্রুফ ছবি দেখুন"
                              >
                                <Camera className="w-3 h-3" />
                                প্রুফ
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onOpenReceipt(job);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                            >
                              <ReceiptText className="w-3 h-3" />
                              রিসিপ্ট
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {results.parts.length > 0 && (
                <div>
                  <div className="px-3.5 py-1.5 bg-[#f9fafb] text-[10px] font-bold uppercase tracking-wide text-[#4b5563] flex items-center gap-1.5">
                    <Package className="w-3 h-3 text-[#0f766e]" />
                    পার্টস ইনভেন্টরি ({results.parts.length})
                  </div>
                  <div className="divide-y divide-[#e5e7eb]">
                    {results.parts.map((part, pIdx) => {
                      const flatIndex = results.jobs.length + pIdx;
                      const isActive = selectedIndex === flatIndex;
                      return (
                        <button
                          key={part.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onClick={() => {
                            onNavigateTab("inventory");
                            onClose();
                          }}
                          className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-left cursor-pointer border-l-2 ${
                            isActive
                              ? "bg-[#f0fdfa] border-[#0f766e]"
                              : "border-transparent hover:bg-[#f9fafb]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#111827] truncate">
                              {part.part_name}
                            </div>
                            <div className="text-[11px] text-[#4b5563] truncate">
                              {part.model_compatibility}
                            </div>
                          </div>
                          <div className="text-right num shrink-0">
                            <div
                              className={`font-bold ${
                                part.qty_in_stock <= part.low_stock_threshold
                                  ? "text-[#b45309]"
                                  : "text-[#15803d]"
                              }`}
                            >
                              স্টক: {part.qty_in_stock}টি
                            </div>
                            <div className="text-[10px] text-[#4b5563]">
                              {formatBDT(part.unit_buy_price)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Hint */}
        <div className="border-t border-[#d1d5db] bg-[#f9fafb] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#4b5563]">
          <span>↑/↓ দিয়ে সিলেক্ট · Enter দিয়ে খুলুন · বাংলা সংখ্যা (০-৯) সাপোর্টেড</span>
          <span className="font-mono">N = নতুন জব · ? = সব শর্টকাট</span>
        </div>
      </div>

      <PhotoEvidenceModal job={photoJob} onClose={() => setPhotoJob(null)} />
    </div>
  );
}

interface ShortcutHelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutHelpModal({ open, onClose }: ShortcutHelpModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcut-help-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <h2
            id="shortcut-help-title"
            className="text-sm font-bold text-[#111827] flex items-center gap-1.5"
          >
            <Keyboard className="w-4 h-4 text-[#0f766e]" />
            পাওয়ার-ইউজার কিবোর্ড শর্টকাট
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#4b5563] hover:text-[#111827] cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-[#e5e7eb] text-xs">
          {SHORTCUT_DEFINITIONS.map((item) => (
            <div
              key={item.keys}
              className="px-4 py-2.5 flex items-start justify-between gap-3"
            >
              <div>
                <div className="font-semibold text-[#111827]">{item.label}</div>
                <div className="text-[11px] text-[#4b5563] mt-0.5">
                  {item.description}
                </div>
              </div>
              <kbd className="shrink-0 font-mono text-[11px] font-bold border border-[#d1d5db] bg-[#f9fafb] text-[#0f766e] rounded-[4px] px-2 py-0.5">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

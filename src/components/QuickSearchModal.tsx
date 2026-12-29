"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Package,
  ReceiptText,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT } from "@/lib/format";
import { searchLedgerQuick, SHORTCUT_DEFINITIONS } from "@/lib/shortcuts";
import { ActiveTab, RepairJob } from "@/lib/types";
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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      const t = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(t);
    }
  }, [open]);

  const results = useMemo(
    () => searchLedgerQuick(query, jobs, inventoryParts, 8),
    [query, jobs, inventoryParts]
  );

  if (!open) return null;

  const hasResults = results.jobs.length > 0 || results.parts.length > 0;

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
            placeholder="কুইক সার্চ: Job ID, Seal, ফোন নম্বর, মডেল, বা পার্টস নাম লিখুন..."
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
                    {results.jobs.map((job) => (
                      <div
                        key={job.id}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[#f9fafb] text-xs"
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
                        <button
                          type="button"
                          onClick={() => {
                            onOpenReceipt(job);
                            onClose();
                          }}
                          className="shrink-0 inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                        >
                          <ReceiptText className="w-3 h-3" />
                          রিসিপ্ট
                        </button>
                      </div>
                    ))}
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
                    {results.parts.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => {
                          onNavigateTab("inventory");
                          onClose();
                        }}
                        className="w-full px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[#f9fafb] text-xs text-left cursor-pointer"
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
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Hint */}
        <div className="border-t border-[#d1d5db] bg-[#f9fafb] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#4b5563]">
          <span>টিপ: যেকোনো পেজ থেকে Ctrl+K বা / চাপলে কুইক সার্চ খুলবে</span>
          <span className="font-mono">N = নতুন জব · ? = সব শর্টকাট</span>
        </div>
      </div>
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

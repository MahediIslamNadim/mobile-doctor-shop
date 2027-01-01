"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import {
  getVisiblePageNumbers,
  PAGE_SIZE_OPTIONS,
  PageSizeOption,
} from "@/lib/pagination";

interface LedgerPaginationBarProps {
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  pageSize: PageSizeOption;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: PageSizeOption) => void;
}

export function LedgerPaginationBar({
  page,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  pageSize,
  itemLabel = "এন্ট্রি",
  onPageChange,
  onPageSizeChange,
}: LedgerPaginationBarProps) {
  if (totalItems <= 0) return null;

  const tokens = getVisiblePageNumbers(page, totalPages);
  const canPrev = page > 1;
  const canNext = page < totalPages;

  return (
    <div className="bg-white border border-[#d1d5db] rounded-[6px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4b5563] no-print">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="num">
          দেখানো হচ্ছে{" "}
          <strong className="text-[#111827]">
            {startIndex}–{endIndex}
          </strong>{" "}
          / মোট <strong className="text-[#111827]">{totalItems}</strong>টি{" "}
          {itemLabel}
        </span>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-[#4b5563]">
          <span>প্রতি পেজে:</span>
          <select
            aria-label="প্রতি পেজে সারি সংখ্যা"
            value={pageSize}
            onChange={(e) => {
              const next = Number(e.target.value) as PageSizeOption;
              onPageSizeChange(next);
            }}
            className="border border-[#d1d5db] rounded-[4px] bg-white px-1.5 py-0.5 text-xs font-semibold text-[#111827] num focus:border-[#0f766e] outline-none cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 0 ? "সব (All)" : opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {totalPages > 1 && (
        <nav
          aria-label="টেবিল পেজিনেশন"
          className="flex items-center gap-1 flex-wrap"
        >
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={!canPrev}
            aria-label="প্রথম পেজ"
            title="প্রথম পেজ"
            className="inline-flex items-center justify-center h-7 w-7 rounded-[4px] border border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={!canPrev}
            aria-label="আগের পেজ"
            title="আগের পেজ"
            className="inline-flex items-center justify-center h-7 px-2 rounded-[4px] border border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer gap-0.5"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">আগের</span>
          </button>

          {tokens.map((token, idx) =>
            token === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-[#6b7280] select-none"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={token}
                type="button"
                onClick={() => onPageChange(token)}
                aria-current={token === page ? "page" : undefined}
                className={`inline-flex items-center justify-center h-7 min-w-[28px] px-2 rounded-[4px] border text-xs font-semibold num cursor-pointer ${
                  token === page
                    ? "border-[#0f766e] bg-[#0f766e] text-white"
                    : "border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]"
                }`}
              >
                {token}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={!canNext}
            aria-label="পরের পেজ"
            title="পরের পেজ"
            className="inline-flex items-center justify-center h-7 px-2 rounded-[4px] border border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer gap-0.5"
          >
            <span className="hidden sm:inline">পরের</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={!canNext}
            aria-label="শেষ পেজ"
            title="শেষ পেজ"
            className="inline-flex items-center justify-center h-7 w-7 rounded-[4px] border border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        </nav>
      )}
    </div>
  );
}

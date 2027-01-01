/**
 * Pure deterministic pagination utilities for dense ledger tables
 * (Repair Register, Cashbook, and future multi-hundred-row views).
 */

export type PageSizeOption = 25 | 50 | 100 | 0;

export const PAGE_SIZE_OPTIONS: readonly PageSizeOption[] = [25, 50, 100, 0];

export const DEFAULT_PAGE_SIZE: PageSizeOption = 25;

export interface PaginationResult<T> {
  items: T[];
  totalItems: number;
  page: number;
  pageSize: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/**
 * Slices an array into a deterministic page window.
 * Passing `pageSize <= 0` returns all items on page 1 ("All" mode).
 * Out-of-range page numbers are safely clamped to `[1, totalPages]`.
 */
export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number
): PaginationResult<T> {
  const totalItems = items.length;
  const normalizedSize =
    Number.isFinite(pageSize) && pageSize > 0 ? Math.floor(pageSize) : 0;

  if (totalItems === 0) {
    return {
      items: [],
      totalItems: 0,
      page: 1,
      pageSize: normalizedSize,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      hasPrev: false,
      hasNext: false,
    };
  }

  if (normalizedSize === 0) {
    return {
      items: [...items],
      totalItems,
      page: 1,
      pageSize: 0,
      totalPages: 1,
      startIndex: 1,
      endIndex: totalItems,
      hasPrev: false,
      hasNext: false,
    };
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / normalizedSize));
  const safeRequested = Number.isFinite(requestedPage)
    ? Math.floor(requestedPage)
    : 1;
  const page = Math.min(Math.max(1, safeRequested), totalPages);
  const sliceStart = (page - 1) * normalizedSize;
  const sliceEnd = Math.min(sliceStart + normalizedSize, totalItems);

  return {
    items: items.slice(sliceStart, sliceEnd),
    totalItems,
    page,
    pageSize: normalizedSize,
    totalPages,
    startIndex: sliceStart + 1,
    endIndex: sliceEnd,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}

export type PageToken = number | "ellipsis";

/**
 * Generates a compact, deduplicated sequence of page numbers and ellipsis markers
 * suitable for utilitarian desktop ledger pagination bars.
 */
export function getVisiblePageNumbers(
  currentPage: number,
  totalPages: number,
  maxVisible = 5
): PageToken[] {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage)), safeTotal);
  const budget = Math.max(3, Math.floor(maxVisible));

  if (safeTotal <= budget + 2) {
    return Array.from({ length: safeTotal }, (_, idx) => idx + 1);
  }

  const tokens: PageToken[] = [1];
  const half = Math.floor(budget / 2);

  let windowStart = Math.max(2, safeCurrent - half);
  let windowEnd = Math.min(safeTotal - 1, safeCurrent + half);

  if (safeCurrent <= half + 2) {
    windowStart = 2;
    windowEnd = Math.min(safeTotal - 1, budget);
  } else if (safeCurrent >= safeTotal - half - 1) {
    windowStart = Math.max(2, safeTotal - budget + 1);
    windowEnd = safeTotal - 1;
  }

  if (windowStart > 2) {
    tokens.push("ellipsis");
  }

  for (let p = windowStart; p <= windowEnd; p++) {
    tokens.push(p);
  }

  if (windowEnd < safeTotal - 1) {
    tokens.push("ellipsis");
  }

  tokens.push(safeTotal);
  return tokens;
}

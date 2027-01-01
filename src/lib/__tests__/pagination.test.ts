import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAGE_SIZE,
  getVisiblePageNumbers,
  PAGE_SIZE_OPTIONS,
  paginateItems,
} from "../pagination";

describe("pagination utilities", () => {
  const sample = Array.from({ length: 63 }, (_, i) => `ITEM-${i + 1}`);

  it("exposes expected defaults and options", () => {
    expect(DEFAULT_PAGE_SIZE).toBe(25);
    expect(PAGE_SIZE_OPTIONS).toEqual([25, 50, 100, 0]);
  });

  it("returns clean empty metadata when list is empty", () => {
    const res = paginateItems([], 3, 25);
    expect(res).toEqual({
      items: [],
      totalItems: 0,
      page: 1,
      pageSize: 25,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      hasPrev: false,
      hasNext: false,
    });
  });

  it("slices pages deterministically and computes 1-based range indices", () => {
    const p1 = paginateItems(sample, 1, 25);
    expect(p1.items).toHaveLength(25);
    expect(p1.items[0]).toBe("ITEM-1");
    expect(p1.items[24]).toBe("ITEM-25");
    expect(p1.startIndex).toBe(1);
    expect(p1.endIndex).toBe(25);
    expect(p1.totalPages).toBe(3);
    expect(p1.hasPrev).toBe(false);
    expect(p1.hasNext).toBe(true);

    const p3 = paginateItems(sample, 3, 25);
    expect(p3.items).toHaveLength(13);
    expect(p3.items[0]).toBe("ITEM-51");
    expect(p3.items[12]).toBe("ITEM-63");
    expect(p3.startIndex).toBe(51);
    expect(p3.endIndex).toBe(63);
    expect(p3.hasPrev).toBe(true);
    expect(p3.hasNext).toBe(false);
  });

  it("clamps out-of-range page numbers safely when filters shrink results", () => {
    const tooHigh = paginateItems(sample, 99, 25);
    expect(tooHigh.page).toBe(3);
    expect(tooHigh.startIndex).toBe(51);

    const tooLow = paginateItems(sample, -5, 25);
    expect(tooLow.page).toBe(1);
    expect(tooLow.startIndex).toBe(1);
  });

  it("returns all items on page 1 when pageSize is 0 (All mode)", () => {
    const all = paginateItems(sample, 2, 0);
    expect(all.items).toHaveLength(63);
    expect(all.page).toBe(1);
    expect(all.totalPages).toBe(1);
    expect(all.startIndex).toBe(1);
    expect(all.endIndex).toBe(63);
    expect(all.hasPrev).toBe(false);
    expect(all.hasNext).toBe(false);
  });

  it("generates compact visible page tokens with ellipsis for large page counts", () => {
    expect(getVisiblePageNumbers(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getVisiblePageNumbers(1, 12)).toEqual([1, 2, 3, 4, 5, "ellipsis", 12]);
    expect(getVisiblePageNumbers(6, 12)).toEqual([
      1,
      "ellipsis",
      4,
      5,
      6,
      7,
      8,
      "ellipsis",
      12,
    ]);
    expect(getVisiblePageNumbers(12, 12)).toEqual([
      1,
      "ellipsis",
      8,
      9,
      10,
      11,
      12,
    ]);
  });
});

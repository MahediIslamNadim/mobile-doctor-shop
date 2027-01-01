import { describe, expect, it } from "vitest";
import {
  clampSearchIndex,
  normalizeSearchQuery,
  resolveShortcutAction,
  searchLedgerQuick,
} from "../shortcuts";
import { InventoryPart, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: overrides.id ?? "MD-1001",
    created_at: overrides.created_at ?? "2026-12-28T06:00:00.000Z",
    delivered_at: null,
    customer_name: overrides.customer_name ?? "Karim Telecom",
    customer_phone: overrides.customer_phone ?? "01711223344",
    customer_type: overrides.customer_type ?? "Retail",
    device_model: overrides.device_model ?? "Samsung A54",
    problem: overrides.problem ?? "Display Change",
    imei: overrides.imei ?? "356789012345678",
    seal_code: overrides.seal_code ?? "SL-1001",
    device_color_mark: overrides.device_color_mark ?? "",
    photo_url: overrides.photo_url ?? "",
    status: "Working",
    service_charge: 3000,
    parts_cost: 1800,
    paid_amount: 1000,
    due_amount: 2000,
    net_profit: 1200,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: overrides.notes ?? "",
  };
}

describe("resolveShortcutAction", () => {
  it("resolves global shortcuts and ignores single keys inside editable inputs", () => {
    expect(resolveShortcutAction({ key: "k", ctrlKey: true, isEditable: true })).toEqual({
      type: "open_quick_search",
    });
    expect(resolveShortcutAction({ key: "n", altKey: true, isEditable: true })).toEqual({
      type: "open_new_job",
    });
    expect(resolveShortcutAction({ key: "Escape", isEditable: true })).toEqual({
      type: "close_overlay",
    });

    // Ignored when typing
    expect(resolveShortcutAction({ key: "n", isEditable: true })).toBeNull();
    expect(resolveShortcutAction({ key: "/", isEditable: true })).toBeNull();
    expect(resolveShortcutAction({ key: "2", isEditable: true })).toBeNull();

    // Active outside inputs
    expect(resolveShortcutAction({ key: "n", isEditable: false })).toEqual({
      type: "open_new_job",
    });
    expect(resolveShortcutAction({ key: "/", isEditable: false })).toEqual({
      type: "open_quick_search",
    });
    expect(resolveShortcutAction({ key: "?", isEditable: false })).toEqual({
      type: "toggle_help",
    });
    expect(resolveShortcutAction({ key: "7", isEditable: false })).toEqual({
      type: "switch_tab",
      tab: "analytics",
    });
  });
});

describe("normalizeSearchQuery & clampSearchIndex", () => {
  it("converts Bengali numerals to ASCII digits and lowercases text", () => {
    expect(normalizeSearchQuery("  ০১৮১৯০০০১১১  ")).toBe("01819000111");
    expect(normalizeSearchQuery("MD-১০১০")).toBe("md-1010");
  });

  it("wraps keyboard selection indices safely", () => {
    expect(clampSearchIndex(0, 1, 3)).toBe(1);
    expect(clampSearchIndex(2, 1, 3)).toBe(0);
    expect(clampSearchIndex(0, -1, 3)).toBe(2);
    expect(clampSearchIndex(-1, 1, 3)).toBe(0);
    expect(clampSearchIndex(0, 1, 0)).toBe(-1);
  });
});

describe("searchLedgerQuick", () => {
  const jobs: RepairJob[] = [
    makeJob({
      id: "MD-1010",
      seal_code: "MD-1010",
      customer_name: "Rahim Mia",
      customer_phone: "01819000111",
      device_model: "Redmi Note 13",
      problem: "Charging IC Repair",
      device_color_mark: "Back glass cracked corner",
      notes: "Urgent evening pickup",
    }),
    makeJob({
      id: "MD-1011",
      seal_code: "SEAL-99",
      customer_name: "Austagram Mobile Hub",
      customer_phone: "01711223344",
      device_model: "iPhone 13",
      problem: "Display Change",
    }),
  ];

  const parts: InventoryPart[] = [
    {
      id: "PT-101",
      part_name: "Redmi Note 13 Original Display",
      category: "display",
      model_compatibility: "Redmi Note 13 / 13 5G",
      qty_in_stock: 5,
      unit_buy_price: 1700,
      low_stock_threshold: 2,
      updated_at: "2026-12-28T06:00:00.000Z",
    },
  ];

  it("matches jobs by ID, seal code, phone, Bengali numerals, model, physical mark, and inventory parts", () => {
    const bySeal = searchLedgerQuick("SEAL-99", jobs, parts);
    expect(bySeal.jobs.map((j) => j.id)).toEqual(["MD-1011"]);

    const byModel = searchLedgerQuick("Redmi Note 13", jobs, parts);
    expect(byModel.jobs.map((j) => j.id)).toEqual(["MD-1010"]);
    expect(byModel.parts.map((p) => p.id)).toEqual(["PT-101"]);

    const byPhone = searchLedgerQuick("01819000111", jobs, parts);
    expect(byPhone.jobs).toHaveLength(1);
    expect(byPhone.jobs[0].customer_name).toBe("Rahim Mia");

    const byBengaliPhone = searchLedgerQuick("০১৮১৯০০০১১১", jobs, parts);
    expect(byBengaliPhone.jobs.map((j) => j.id)).toEqual(["MD-1010"]);

    const byMark = searchLedgerQuick("cracked corner", jobs, parts);
    expect(byMark.jobs.map((j) => j.id)).toEqual(["MD-1010"]);
  });
});

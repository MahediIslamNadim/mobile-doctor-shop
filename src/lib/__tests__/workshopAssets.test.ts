import { describe, expect, it } from "vitest";
import {
  WorkshopAsset,
  buildWorkshopAssetsCsv,
  computeNextServiceDate,
  computeWarrantyRemainingDays,
  computeWorkshopAssetsSummary,
  generateNextAssetId,
  isServiceDue,
} from "../workshopAssets";

const microscope: WorkshopAsset = {
  id: "EQ-101",
  name: "ট্রাইনোকুলার মাইক্রোস্কোপ",
  category: "microscope_optics",
  brandModel: "Relife M-11",
  purchaseDate: "2026-10-01",
  purchaseCost: 32000,
  warrantyMonths: 12,
  status: "active",
  serviceIntervalDays: 90,
  lastServicedDate: "2026-10-01",
  notes: "0.5x বার্লো লেন্স",
};

const hotAir: WorkshopAsset = {
  id: "EQ-102",
  name: "হট এয়ার স্টেশন",
  category: "rework_soldering",
  brandModel: "Quick 861DW",
  purchaseDate: "2025-01-01",
  purchaseCost: 22000,
  warrantyMonths: 6,
  status: "needs_service",
  serviceIntervalDays: 90,
  lastServicedDate: "2026-08-01",
  notes: "হিট এলিমেন্ট চেক দরকার",
};

const retiredTool: WorkshopAsset = {
  id: "EQ-103",
  name: "পুরানো সোল্ডারিং আয়রন",
  category: "rework_soldering",
  brandModel: "Generic 60W",
  purchaseDate: "2024-01-01",
  purchaseCost: 1200,
  warrantyMonths: 0,
  status: "retired",
  serviceIntervalDays: 60,
  lastServicedDate: "2024-01-01",
  notes: "বাতিল",
};

describe("workshopAssets engine", () => {
  it("calculates warranty remaining days accurately", () => {
    expect(computeWarrantyRemainingDays(microscope, "2026-12-31")).toBeGreaterThan(270);
    expect(computeWarrantyRemainingDays(hotAir, "2026-12-31")).toBe(0);
    expect(computeWarrantyRemainingDays(retiredTool, "2026-12-31")).toBe(0);
  });

  it("computes next service dates and flags overdue maintenance while ignoring retired assets", () => {
    expect(computeNextServiceDate(microscope)).toBe("2026-12-30");
    expect(isServiceDue(microscope, "2026-12-31")).toBe(true);
    expect(isServiceDue(microscope, "2026-12-20")).toBe(false);
    expect(isServiceDue(hotAir, "2026-12-31")).toBe(true);
    expect(computeNextServiceDate(retiredTool)).toBeNull();
    expect(isServiceDue(retiredTool, "2026-12-31")).toBe(false);
  });

  it("summarizes invested capital, retired value, and category shares", () => {
    const summary = computeWorkshopAssetsSummary(
      [microscope, hotAir, retiredTool],
      "2026-12-31"
    );
    expect(summary.totalAssets).toBe(3);
    expect(summary.activeAssets).toBe(1);
    expect(summary.needsServiceCount).toBe(1);
    expect(summary.serviceDueCount).toBe(2);
    expect(summary.underWarrantyCount).toBe(1);
    expect(summary.totalCapitalInvested).toBe(54000);
    expect(summary.retiredValue).toBe(1200);
    expect(summary.byCategory[0].category).toBe("microscope_optics");
    expect(generateNextAssetId([microscope, hotAir, retiredTool])).toBe("EQ-104");
  });

  it("exports UTF-8 BOM CSV with escaped fields", () => {
    const csv = buildWorkshopAssetsCsv([microscope], "2026-12-31");
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("EQ-101");
    expect(csv).toContain("Relife M-11");
    expect(csv).toContain("2026-12-30");
  });
});

import { describe, expect, it } from "vitest";
import {
  DonorBoard,
  buildDonorBoardsCsv,
  computeDonorBoardSummary,
  createDonorBoard,
  filterDonorBoards,
  harvestPartFromBoard,
  parsePartsList,
} from "../donorBoards";

const sampleBoards: DonorBoard[] = [
  {
    id: "DB-001",
    added_date: "2026-12-20",
    brand: "Xiaomi",
    device_model: "Redmi Note 10 Pro",
    board_code: "SM7150 / PM7150L / PMI632",
    storage_bin: "ট্রে-A1",
    source: "wholesale_buy",
    purchase_cost: 600,
    available_parts: ["PM7150L", "PMI632", "Display FPC", "Audio IC"],
    harvested_logs: [
      {
        id: "HV-1",
        part_name: "Backlight Coil",
        harvested_date: "2026-12-25",
        linked_job_id: "MD-20261225-002",
        saved_value: 350,
        note: "শর্ট লাইন ফিক্স",
      },
    ],
    status: "partial",
    notes: "CPU ডেড, বাকি সব ভালো",
    updated_at: "2026-12-25T10:00:00.000Z",
  },
  {
    id: "DB-002",
    added_date: "2026-12-26",
    brand: "Samsung",
    device_model: "Galaxy A51",
    board_code: "Exynos 9611 / S2MPU09",
    storage_bin: "ট্রে-B2",
    source: "customer_scrap",
    purchase_cost: 0,
    available_parts: ["S2MPU09", "Display FPC"],
    harvested_logs: [],
    status: "intact",
    notes: "ওয়াটার ড্যামেজড, কানেক্টর ভালো",
    updated_at: "2026-12-26T10:00:00.000Z",
  },
  {
    id: "DB-003",
    added_date: "2026-12-10",
    brand: "Vivo",
    device_model: "Vivo Y20",
    board_code: "SM4250",
    storage_bin: "বক্স-স্ক্র্যাপ",
    source: "customer_scrap",
    purchase_cost: 200,
    available_parts: [],
    harvested_logs: [
      {
        id: "HV-2",
        part_name: "Charging IC",
        harvested_date: "2026-12-15",
        linked_job_id: "MD-20261215-004",
        saved_value: 500,
        note: "",
      },
    ],
    status: "depleted",
    notes: "সব দরকারি পার্টস তোলা শেষ",
    updated_at: "2026-12-15T10:00:00.000Z",
  },
];

describe("donorBoards engine", () => {
  it("parses and deduplicates comma/newline-separated parts lists", () => {
    expect(parsePartsList("PMIC, Charging IC, pmic\nDisplay FPC,  ")).toEqual([
      "PMIC",
      "Charging IC",
      "Display FPC",
    ]);
  });

  it("creates sequential DB-XXX IDs and sanitizes negative purchase costs", () => {
    const created = createDonorBoard(
      {
        brand: "iPhone",
        device_model: "iPhone 11",
        board_code: "A13 / SN2611A0",
        storage_bin: "ট্রে-C1",
        purchase_cost: -50,
        available_parts: "Tristar/Hydra, Display FPC",
      },
      sampleBoards,
      "2026-12-31"
    );
    expect(created.id).toBe("DB-004");
    expect(created.purchase_cost).toBe(0);
    expect(created.status).toBe("intact");
    expect(created.available_parts).toEqual(["Tristar/Hydra", "Display FPC"]);
  });

  it("harvests a part, updates status to partial then depleted, and logs saved value", () => {
    const afterFirst = harvestPartFromBoard(
      sampleBoards[1],
      "S2MPU09",
      450,
      "MD-20261231-001",
      "পাওয়ার আইসি তোলা হলো",
      "2026-12-31"
    );
    expect(afterFirst.status).toBe("partial");
    expect(afterFirst.available_parts).toEqual(["Display FPC"]);
    expect(afterFirst.harvested_logs).toHaveLength(1);
    expect(afterFirst.harvested_logs[0].saved_value).toBe(450);

    const afterSecond = harvestPartFromBoard(
      afterFirst,
      "Display FPC",
      250,
      "MD-20261231-002",
      "",
      "2026-12-31"
    );
    expect(afterSecond.status).toBe("depleted");
    expect(afterSecond.available_parts).toEqual([]);
    expect(afterSecond.harvested_logs).toHaveLength(2);
  });

  it("computes accurate salvage ROI summary across all boards", () => {
    const summary = computeDonorBoardSummary(sampleBoards);
    expect(summary.totalBoards).toBe(3);
    expect(summary.usableBoards).toBe(2);
    expect(summary.intactCount).toBe(1);
    expect(summary.partialCount).toBe(1);
    expect(summary.depletedCount).toBe(1);
    expect(summary.totalAvailableParts).toBe(6);
    expect(summary.totalHarvestedCount).toBe(2);
    expect(summary.totalPurchaseCost).toBe(800);
    expect(summary.totalSalvageValueSaved).toBe(850);
    expect(summary.netSalvageGain).toBe(50);
  });

  it("filters by IC spec or part name and sorts intact boards first", () => {
    const usable = filterDonorBoards(sampleBoards, "", "USABLE");
    expect(usable.map((b) => b.id)).toEqual(["DB-002", "DB-001"]);

    const byIc = filterDonorBoards(sampleBoards, "PMI632", "ALL");
    expect(byIc).toHaveLength(1);
    expect(byIc[0].storage_bin).toBe("ট্রে-A1");
  });

  it("exports UTF-8 BOM CSV with escaped fields", () => {
    const csv = buildDonorBoardsCsv(sampleBoards);
    expect(csv.startsWith("\uFEFFBoard ID,Added Date,")).toBe(true);
    expect(csv).toContain("Redmi Note 10 Pro");
    expect(csv).toContain('"CPU ডেড, বাকি সব ভালো"');
  });
});

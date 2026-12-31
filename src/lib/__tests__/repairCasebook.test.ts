import { describe, expect, it } from "vitest";
import {
  RepairCaseEntry,
  buildCasebookCsv,
  computeCasebookSummary,
  createRepairCaseEntry,
  filterRepairCases,
  incrementCaseReuse,
} from "../repairCasebook";

const sampleCases: RepairCaseEntry[] = [
  {
    id: "KB-001",
    created_date: "2026-12-20",
    brand: "Xiaomi",
    device_model: "Redmi Note 10 Pro",
    fault_category: "charging",
    symptom: "Fake charging / 0.4A stuck",
    ic_or_line: "PMI632 / VBUS_OVP 0.415V diode",
    solution_steps: "OVP bypass + PMI632 reball, 1.8A fast charge restored",
    estimated_minutes: 45,
    typical_charge: 1200,
    difficulty: "advanced_ic",
    times_reused: 4,
    updated_at: "2026-12-28T10:00:00.000Z",
  },
  {
    id: "KB-002",
    created_date: "2026-12-24",
    brand: "Samsung",
    device_model: "Galaxy A52",
    fault_category: "display_backlight",
    symptom: "No backlight, graphics visible under torch",
    ic_or_line: "Backlight boost coil 10uH open",
    solution_steps: "Replaced 10uH coil from donor board, tested 20V boost",
    estimated_minutes: 30,
    typical_charge: 1000,
    difficulty: "medium",
    times_reused: 2,
    updated_at: "2026-12-26T10:00:00.000Z",
  },
  {
    id: "KB-003",
    created_date: "2026-12-29",
    brand: "Xiaomi",
    device_model: "Poco X3 Pro",
    fault_category: "power_dead",
    symptom: "Dead / 9008 port only",
    ic_or_line: "SM8150 CPU + RAM",
    solution_steps: "CPU + RAM reball at 360C, thermal paste applied",
    estimated_minutes: 90,
    typical_charge: 2800,
    difficulty: "advanced_ic",
    times_reused: 6,
    updated_at: "2026-12-30T10:00:00.000Z",
  },
];

describe("repairCasebook engine", () => {
  it("creates sequential KB-XXX IDs and sanitizes negative numbers", () => {
    const created = createRepairCaseEntry(
      {
        brand: "iPhone",
        device_model: "iPhone 11",
        fault_category: "network_baseband",
        symptom: "No Service / Baseband IMEI missing",
        ic_or_line: "BB_PMIC / RF line",
        solution_steps: "Reballed baseband PMIC",
        estimated_minutes: -10,
        typical_charge: 3500,
        difficulty: "advanced_ic",
      },
      sampleCases,
      "2026-12-31"
    );
    expect(created.id).toBe("KB-004");
    expect(created.estimated_minutes).toBe(0);
    expect(created.times_reused).toBe(0);
  });

  it("increments reuse count cleanly", () => {
    const updated = incrementCaseReuse(sampleCases[1]);
    expect(updated.times_reused).toBe(3);
    expect(sampleCases[1].times_reused).toBe(2);
  });

  it("computes accurate summary metrics", () => {
    const summary = computeCasebookSummary(sampleCases);
    expect(summary.totalCases).toBe(3);
    expect(summary.advancedIcCount).toBe(2);
    expect(summary.totalReuses).toBe(12);
    expect(summary.avgCharge).toBe(Math.round((1200 + 1000 + 2800) / 3));
    expect(summary.topCategory).toBe("power_dead");
  });

  it("filters by IC/symptom query and sorts by most reused first", () => {
    const all = filterRepairCases(sampleCases, "", "ALL", "ALL");
    expect(all.map((c) => c.id)).toEqual(["KB-003", "KB-001", "KB-002"]);

    const byIc = filterRepairCases(sampleCases, "PMI632", "ALL", "ALL");
    expect(byIc).toHaveLength(1);
    expect(byIc[0].device_model).toBe("Redmi Note 10 Pro");

    const advancedOnly = filterRepairCases(sampleCases, "", "ALL", "advanced_ic");
    expect(advancedOnly).toHaveLength(2);
  });

  it("exports UTF-8 BOM CSV with proper escaping", () => {
    const csv = buildCasebookCsv(sampleCases);
    expect(csv.startsWith("\uFEFFCase ID,Date,Brand,")).toBe(true);
    expect(csv).toContain('"OVP bypass + PMI632 reball, 1.8A fast charge restored"');
  });
});

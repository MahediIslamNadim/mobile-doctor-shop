import { todayDateKey } from "./format";

export type CaseFaultCategory =
  | "power_dead"
  | "charging"
  | "display_backlight"
  | "network_baseband"
  | "audio_mic"
  | "software_frp"
  | "other";

export type CaseDifficulty = "easy" | "medium" | "advanced_ic";

export const CASE_FAULT_CATEGORIES: CaseFaultCategory[] = [
  "power_dead",
  "charging",
  "display_backlight",
  "network_baseband",
  "audio_mic",
  "software_frp",
  "other",
];

export const CASE_FAULT_CATEGORY_LABELS: Record<CaseFaultCategory, string> = {
  power_dead: "পাওয়ার / ডেড",
  charging: "চার্জিং / পোর্ট",
  display_backlight: "ডিসপ্লে / ব্যাকলাইট",
  network_baseband: "নেটওয়ার্ক / বেসব্যান্ড",
  audio_mic: "অডিও / মাইক / স্পিকার",
  software_frp: "সফটওয়্যার / FRP",
  other: "অন্যান্য",
};

export const CASE_DIFFICULTIES: CaseDifficulty[] = [
  "easy",
  "medium",
  "advanced_ic",
];

export const CASE_DIFFICULTY_LABELS: Record<CaseDifficulty, string> = {
  easy: "সহজ",
  medium: "মাঝারি",
  advanced_ic: "জটিল IC",
};

export interface RepairCaseEntry {
  id: string; // KB-001
  created_date: string; // YYYY-MM-DD
  brand: string;
  device_model: string;
  fault_category: CaseFaultCategory;
  symptom: string;
  ic_or_line: string; // e.g. PMI632 / VPH_PWR 0.420V
  solution_steps: string;
  estimated_minutes: number;
  typical_charge: number;
  difficulty: CaseDifficulty;
  times_reused: number;
  updated_at: string;
}

export interface RepairCaseInput {
  brand: string;
  device_model: string;
  fault_category: CaseFaultCategory;
  symptom: string;
  ic_or_line?: string;
  solution_steps: string;
  estimated_minutes?: number;
  typical_charge?: number;
  difficulty?: CaseDifficulty;
}

export interface CasebookSummary {
  totalCases: number;
  advancedIcCount: number;
  totalReuses: number;
  avgCharge: number;
  topCategory: CaseFaultCategory | null;
}

export const REPAIR_CASEBOOK_STORAGE_KEY = "mobile_doctor_repair_casebook_v1";

function sanitizePositiveInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

export function createRepairCaseEntry(
  input: RepairCaseInput,
  existing: RepairCaseEntry[],
  dateKey: string = todayDateKey()
): RepairCaseEntry {
  let maxSeq = 0;
  for (const entry of existing) {
    const match = /^KB-(\d+)$/i.exec(entry.id.trim());
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  const nextId = `KB-${String(maxSeq + 1).padStart(3, "0")}`;

  return {
    id: nextId,
    created_date: dateKey,
    brand: input.brand.trim() || "অন্যান্য",
    device_model: input.device_model.trim(),
    fault_category: input.fault_category,
    symptom: input.symptom.trim(),
    ic_or_line: (input.ic_or_line || "").trim(),
    solution_steps: input.solution_steps.trim(),
    estimated_minutes: sanitizePositiveInt(input.estimated_minutes),
    typical_charge: sanitizePositiveInt(input.typical_charge),
    difficulty: input.difficulty || "medium",
    times_reused: 0,
    updated_at: new Date().toISOString(),
  };
}

export function incrementCaseReuse(entry: RepairCaseEntry): RepairCaseEntry {
  return {
    ...entry,
    times_reused: sanitizePositiveInt(entry.times_reused) + 1,
    updated_at: new Date().toISOString(),
  };
}

export function computeCasebookSummary(
  entries: RepairCaseEntry[]
): CasebookSummary {
  if (entries.length === 0) {
    return {
      totalCases: 0,
      advancedIcCount: 0,
      totalReuses: 0,
      avgCharge: 0,
      topCategory: null,
    };
  }

  let advancedIcCount = 0;
  let totalReuses = 0;
  let chargeSum = 0;
  let chargeCount = 0;
  const catCounts: Partial<Record<CaseFaultCategory, number>> = {};

  for (const entry of entries) {
    if (entry.difficulty === "advanced_ic") advancedIcCount += 1;
    totalReuses += sanitizePositiveInt(entry.times_reused);
    if (entry.typical_charge > 0) {
      chargeSum += entry.typical_charge;
      chargeCount += 1;
    }
    catCounts[entry.fault_category] =
      (catCounts[entry.fault_category] || 0) + 1;
  }

  let topCategory: CaseFaultCategory | null = null;
  let topCount = 0;
  for (const cat of CASE_FAULT_CATEGORIES) {
    const c = catCounts[cat] || 0;
    if (c > topCount) {
      topCount = c;
      topCategory = cat;
    }
  }

  return {
    totalCases: entries.length,
    advancedIcCount,
    totalReuses,
    avgCharge: chargeCount > 0 ? Math.round(chargeSum / chargeCount) : 0,
    topCategory,
  };
}

export function filterRepairCases(
  entries: RepairCaseEntry[],
  query: string,
  categoryFilter: CaseFaultCategory | "ALL" = "ALL",
  difficultyFilter: CaseDifficulty | "ALL" = "ALL"
): RepairCaseEntry[] {
  const q = query.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    if (categoryFilter !== "ALL" && entry.fault_category !== categoryFilter) {
      return false;
    }
    if (difficultyFilter !== "ALL" && entry.difficulty !== difficultyFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      entry.id,
      entry.brand,
      entry.device_model,
      CASE_FAULT_CATEGORY_LABELS[entry.fault_category],
      entry.symptom,
      entry.ic_or_line,
      entry.solution_steps,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    if (b.times_reused !== a.times_reused) {
      return b.times_reused - a.times_reused;
    }
    return b.id.localeCompare(a.id);
  });
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCasebookCsv(entries: RepairCaseEntry[]): string {
  const headers = [
    "Case ID",
    "Date",
    "Brand",
    "Device Model",
    "Fault Category",
    "Difficulty",
    "Symptom",
    "IC / Line / Diode Reading",
    "Verified Fix Steps",
    "Est. Minutes",
    "Typical Charge (BDT)",
    "Times Reused",
  ];

  const rows = entries.map((entry) =>
    [
      entry.id,
      entry.created_date,
      entry.brand,
      entry.device_model,
      CASE_FAULT_CATEGORY_LABELS[entry.fault_category],
      CASE_DIFFICULTY_LABELS[entry.difficulty],
      entry.symptom,
      entry.ic_or_line,
      entry.solution_steps,
      entry.estimated_minutes,
      entry.typical_charge,
      entry.times_reused,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

export function loadRepairCasebook(): RepairCaseEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(REPAIR_CASEBOOK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RepairCaseEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.device_model === "string" &&
        typeof item.solution_steps === "string"
    );
  } catch {
    return [];
  }
}

export function saveRepairCasebook(entries: RepairCaseEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      REPAIR_CASEBOOK_STORAGE_KEY,
      JSON.stringify(entries)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

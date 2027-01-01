import { ActiveTab, InventoryPart, RepairJob } from "./types";

export interface ShortcutDefinition {
  keys: string;
  label: string;
  description: string;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  {
    keys: "Ctrl + K / /",
    label: "কুইক সার্চ",
    description: "যেকোনো জব ID, Seal, ফোন, মডেল, ফিজিক্যাল মার্ক বা পার্টস খুঁজুন (↑/↓ ও Enter সাপোর্ট)",
  },
  {
    keys: "N / Alt + N",
    label: "নতুন রিপেয়ার জব",
    description: "সরাসরি নতুন জব এন্ট্রি ফর্ম খুলুন",
  },
  {
    keys: "1 – 9",
    label: "দ্রুত ট্যাব পরিবর্তন",
    description: "১ সারসংক্ষেপ, ২ রিপেয়ার খাতা, ৩ B2B, ৪ ওয়ারেন্টি, ৫ স্টক, ৬ ক্যাশবুক, ৭ লাভ-ক্ষতি, ৮ বাজেট, ৯ সেটিংস",
  },
  {
    keys: "?",
    label: "শর্টকাট গাইড",
    description: "কিবোর্ড শর্টকাট তালিকা খুলুন বা বন্ধ করুন",
  },
  {
    keys: "Esc",
    label: "মডাল বন্ধ",
    description: "খোলা থাকা সার্চ বা শর্টকাট মডাল বন্ধ করুন",
  },
];

export const TAB_SHORTCUT_MAP: Record<string, ActiveTab> = {
  "1": "dashboard",
  "2": "jobs",
  "3": "b2b",
  "4": "warranty",
  "5": "inventory",
  "6": "cashbook",
  "7": "analytics",
  "8": "budget",
  "9": "settings",
};

export type ResolvedShortcutAction =
  | { type: "open_quick_search" }
  | { type: "open_new_job" }
  | { type: "toggle_help" }
  | { type: "close_overlay" }
  | { type: "switch_tab"; tab: ActiveTab }
  | null;

export interface MinimalKeyEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isEditable?: boolean;
}

/**
 * Pure keyboard shortcut resolver for power-user desktop ledger workflows.
 */
export function resolveShortcutAction(
  ev: MinimalKeyEvent
): ResolvedShortcutAction {
  const key = (ev.key || "").toLowerCase();

  if (key === "escape") {
    return { type: "close_overlay" };
  }

  // Ctrl+K / Cmd+K works even when focused in an input
  if ((ev.ctrlKey || ev.metaKey) && key === "k") {
    return { type: "open_quick_search" };
  }

  // Alt+N opens new job even from inputs
  if (ev.altKey && key === "n") {
    return { type: "open_new_job" };
  }

  // Ignore single-key shortcuts while typing inside form inputs
  if (ev.isEditable || ev.ctrlKey || ev.metaKey || ev.altKey) {
    return null;
  }

  if (key === "/") {
    return { type: "open_quick_search" };
  }
  if (key === "n") {
    return { type: "open_new_job" };
  }
  if (key === "?") {
    return { type: "toggle_help" };
  }
  if (TAB_SHORTCUT_MAP[key]) {
    return { type: "switch_tab", tab: TAB_SHORTCUT_MAP[key] };
  }

  return null;
}

const BENGALI_DIGIT_OFFSET = 0x09e6; // '০'

/**
 * Normalizes Bengali numerals (০-৯) to ASCII digits (0-9) and lowercases text
 * so counter staff typing in Avro/Bengali keyboard mode still match phone numbers, Job IDs, and IMEIs.
 */
export function normalizeSearchQuery(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  let out = "";
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code >= BENGALI_DIGIT_OFFSET && code <= BENGALI_DIGIT_OFFSET + 9) {
      out += String(code - BENGALI_DIGIT_OFFSET);
    } else {
      out += trimmed[i];
    }
  }
  return out.toLowerCase();
}

/**
 * Wraps keyboard selection index cleanly within [0, totalCount - 1] for Quick Search arrow-key navigation.
 */
export function clampSearchIndex(
  currentIndex: number,
  delta: number,
  totalCount: number
): number {
  if (totalCount <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= totalCount) {
    return delta >= 0 ? 0 : totalCount - 1;
  }
  return (currentIndex + delta + totalCount) % totalCount;
}

export interface QuickSearchResults {
  jobs: RepairJob[];
  parts: InventoryPart[];
}

/**
 * Instant offline search across repair jobs and inventory parts.
 * Supports Bengali-digit normalization as well as physical marks and notes.
 */
export function searchLedgerQuick(
  query: string,
  jobs: RepairJob[],
  parts: InventoryPart[],
  limitPerGroup = 8
): QuickSearchResults {
  const q = normalizeSearchQuery(query);
  if (!q) {
    return {
      jobs: jobs.slice(0, limitPerGroup),
      parts: parts.slice(0, Math.min(4, limitPerGroup)),
    };
  }

  const scoredJobs = jobs
    .map((job) => {
      const id = normalizeSearchQuery(job.id || "");
      const seal = normalizeSearchQuery(job.seal_code || "");
      const phone = normalizeSearchQuery(job.customer_phone || "");
      const name = normalizeSearchQuery(job.customer_name || "");
      const model = normalizeSearchQuery(job.device_model || "");
      const problem = normalizeSearchQuery(job.problem || "");
      const imei = normalizeSearchQuery(job.imei || "");
      const mark = normalizeSearchQuery(job.device_color_mark || "");
      const notes = normalizeSearchQuery(job.notes || "");

      let score = 0;
      if (id === q || seal === q || phone === q) score = 100;
      else if (id.includes(q) || seal.includes(q)) score = 80;
      else if (phone.includes(q) || imei.includes(q)) score = 70;
      else if (name.includes(q)) score = 60;
      else if (model.includes(q)) score = 50;
      else if (problem.includes(q)) score = 40;
      else if (mark.includes(q)) score = 35;
      else if (notes.includes(q)) score = 30;

      return { job, score };
    })
    .filter((item) => item.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score || b.job.created_at.localeCompare(a.job.created_at)
    )
    .slice(0, limitPerGroup)
    .map((item) => item.job);

  const scoredParts = parts
    .map((part) => {
      const id = normalizeSearchQuery(part.id || "");
      const name = normalizeSearchQuery(part.part_name || "");
      const compat = normalizeSearchQuery(part.model_compatibility || "");

      let score = 0;
      if (id === q) score = 100;
      else if (name.includes(q)) score = 75;
      else if (compat.includes(q)) score = 60;
      else if (id.includes(q)) score = 50;

      return { part, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limitPerGroup)
    .map((item) => item.part);

  return { jobs: scoredJobs, parts: scoredParts };
}

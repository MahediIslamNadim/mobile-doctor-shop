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
    description: "যেকোনো জব ID, Seal, ফোন, মডেল বা পার্টস খুঁজুন",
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

export interface QuickSearchResults {
  jobs: RepairJob[];
  parts: InventoryPart[];
}

/**
 * Instant offline search across repair jobs and inventory parts.
 */
export function searchLedgerQuick(
  query: string,
  jobs: RepairJob[],
  parts: InventoryPart[],
  limitPerGroup = 8
): QuickSearchResults {
  const q = (query || "").trim().toLowerCase();
  if (!q) {
    return {
      jobs: jobs.slice(0, limitPerGroup),
      parts: parts.slice(0, Math.min(4, limitPerGroup)),
    };
  }

  const scoredJobs = jobs
    .map((job) => {
      const id = (job.id || "").toLowerCase();
      const seal = (job.seal_code || "").toLowerCase();
      const phone = (job.customer_phone || "").toLowerCase();
      const name = (job.customer_name || "").toLowerCase();
      const model = (job.device_model || "").toLowerCase();
      const problem = (job.problem || "").toLowerCase();
      const imei = (job.imei || "").toLowerCase();

      let score = 0;
      if (id === q || seal === q || phone === q) score = 100;
      else if (id.includes(q) || seal.includes(q)) score = 80;
      else if (phone.includes(q) || imei.includes(q)) score = 70;
      else if (name.includes(q)) score = 60;
      else if (model.includes(q)) score = 50;
      else if (problem.includes(q)) score = 40;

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
      const id = (part.id || "").toLowerCase();
      const name = (part.part_name || "").toLowerCase();
      const compat = (part.model_compatibility || "").toLowerCase();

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

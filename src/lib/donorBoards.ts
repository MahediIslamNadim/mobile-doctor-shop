import { todayDateKey } from "./format";

export type DonorBoardStatus = "intact" | "partial" | "depleted";

export type DonorBoardSource =
  | "customer_scrap"
  | "wholesale_buy"
  | "shop_stock";

export const DONOR_BOARD_STATUSES: DonorBoardStatus[] = [
  "intact",
  "partial",
  "depleted",
];

export const DONOR_BOARD_STATUS_LABELS: Record<DonorBoardStatus, string> = {
  intact: "অক্ষত বোর্ড",
  partial: "আংশিক ব্যবহৃত",
  depleted: "নিঃশেষিত",
};

export const DONOR_BOARD_SOURCES: DonorBoardSource[] = [
  "customer_scrap",
  "wholesale_buy",
  "shop_stock",
];

export const DONOR_BOARD_SOURCE_LABELS: Record<DonorBoardSource, string> = {
  customer_scrap: "কাস্টমার স্ক্র্যাপ",
  wholesale_buy: "পাইকারি কেনা",
  shop_stock: "নিজস্ব স্টক",
};

export const COMMON_DONOR_PARTS_PRESETS: string[] = [
  "PMIC",
  "Charging IC",
  "Backlight IC/Coil",
  "Audio IC",
  "RF/WTR IC",
  "Display FPC",
  "Battery Connector",
  "Sub-Board FPC",
];

export interface HarvestedComponentLog {
  id: string;
  part_name: string;
  harvested_date: string; // YYYY-MM-DD
  linked_job_id: string;
  saved_value: number;
  note: string;
}

export interface DonorBoard {
  id: string; // DB-001
  added_date: string; // YYYY-MM-DD
  brand: string;
  device_model: string;
  board_code: string; // CPU/PMIC/Board rev
  storage_bin: string; // Tray/Box code
  source: DonorBoardSource;
  purchase_cost: number;
  available_parts: string[];
  harvested_logs: HarvestedComponentLog[];
  status: DonorBoardStatus;
  notes: string;
  updated_at: string;
}

export interface DonorBoardInput {
  brand: string;
  device_model: string;
  board_code?: string;
  storage_bin?: string;
  source?: DonorBoardSource;
  purchase_cost?: number;
  available_parts: string[] | string;
  status?: DonorBoardStatus;
  notes?: string;
}

export interface DonorBoardSummary {
  totalBoards: number;
  usableBoards: number;
  intactCount: number;
  partialCount: number;
  depletedCount: number;
  totalAvailableParts: number;
  totalHarvestedCount: number;
  totalPurchaseCost: number;
  totalSalvageValueSaved: number;
  netSalvageGain: number;
}

export const DONOR_BOARDS_STORAGE_KEY = "mobile_doctor_donor_boards_v1";

function sanitizeNumber(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

export function parsePartsList(raw: string[] | string): string[] {
  const items = Array.isArray(raw) ? raw : String(raw || "").split(/[,\n]+/);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

export function createDonorBoard(
  input: DonorBoardInput,
  existingBoards: DonorBoard[],
  dateKey: string = todayDateKey()
): DonorBoard {
  let maxSeq = 0;
  for (const board of existingBoards) {
    const match = /^DB-(\d+)$/i.exec(board.id.trim());
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) {
        maxSeq = n;
      }
    }
  }
  const nextId = `DB-${String(maxSeq + 1).padStart(3, "0")}`;
  const availableParts = parsePartsList(input.available_parts);
  const status: DonorBoardStatus =
    input.status || (availableParts.length === 0 ? "depleted" : "intact");

  return {
    id: nextId,
    added_date: dateKey,
    brand: input.brand.trim() || "অন্যান্য",
    device_model: input.device_model.trim(),
    board_code: (input.board_code || "").trim(),
    storage_bin: (input.storage_bin || "").trim(),
    source: input.source || "customer_scrap",
    purchase_cost: sanitizeNumber(input.purchase_cost),
    available_parts: availableParts,
    harvested_logs: [],
    status,
    notes: (input.notes || "").trim(),
    updated_at: new Date().toISOString(),
  };
}

export function harvestPartFromBoard(
  board: DonorBoard,
  partName: string,
  savedValue: number,
  linkedJobId: string = "",
  note: string = "",
  dateKey: string = todayDateKey()
): DonorBoard {
  const cleanPart = partName.trim();
  if (!cleanPart) return board;

  const targetLower = cleanPart.toLowerCase();
  let removed = false;
  const remainingParts = board.available_parts.filter((part) => {
    if (!removed && part.toLowerCase() === targetLower) {
      removed = true;
      return false;
    }
    return true;
  });

  const newLog: HarvestedComponentLog = {
    id: `HV-${Date.now()}-${board.harvested_logs.length + 1}`,
    part_name: cleanPart,
    harvested_date: dateKey,
    linked_job_id: linkedJobId.trim(),
    saved_value: sanitizeNumber(savedValue),
    note: note.trim(),
  };

  const nextStatus: DonorBoardStatus =
    remainingParts.length === 0 ? "depleted" : "partial";

  return {
    ...board,
    available_parts: remainingParts,
    harvested_logs: [newLog, ...board.harvested_logs],
    status: nextStatus,
    updated_at: new Date().toISOString(),
  };
}

export function getBoardSavedValue(board: DonorBoard): number {
  return board.harvested_logs.reduce(
    (sum, log) => sum + sanitizeNumber(log.saved_value),
    0
  );
}

export function computeDonorBoardSummary(
  boards: DonorBoard[]
): DonorBoardSummary {
  let intactCount = 0;
  let partialCount = 0;
  let depletedCount = 0;
  let totalAvailableParts = 0;
  let totalHarvestedCount = 0;
  let totalPurchaseCost = 0;
  let totalSalvageValueSaved = 0;

  for (const board of boards) {
    if (board.status === "intact") intactCount += 1;
    else if (board.status === "partial") partialCount += 1;
    else if (board.status === "depleted") depletedCount += 1;

    totalAvailableParts += board.available_parts.length;
    totalHarvestedCount += board.harvested_logs.length;
    totalPurchaseCost += sanitizeNumber(board.purchase_cost);
    totalSalvageValueSaved += getBoardSavedValue(board);
  }

  return {
    totalBoards: boards.length,
    usableBoards: intactCount + partialCount,
    intactCount,
    partialCount,
    depletedCount,
    totalAvailableParts,
    totalHarvestedCount,
    totalPurchaseCost,
    totalSalvageValueSaved,
    netSalvageGain: totalSalvageValueSaved - totalPurchaseCost,
  };
}

const STATUS_PRIORITY: Record<DonorBoardStatus, number> = {
  intact: 0,
  partial: 1,
  depleted: 2,
};

export function filterDonorBoards(
  boards: DonorBoard[],
  query: string,
  statusFilter: DonorBoardStatus | "USABLE" | "ALL" = "USABLE"
): DonorBoard[] {
  const q = query.trim().toLowerCase();
  const filtered = boards.filter((board) => {
    if (statusFilter === "USABLE" && board.status === "depleted") {
      return false;
    }
    if (
      statusFilter !== "USABLE" &&
      statusFilter !== "ALL" &&
      board.status !== statusFilter
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      board.id,
      board.brand,
      board.device_model,
      board.board_code,
      board.storage_bin,
      board.notes,
      ...board.available_parts,
      ...board.harvested_logs.map((l) => `${l.part_name} ${l.linked_job_id}`),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    const pDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;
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

export function buildDonorBoardsCsv(boards: DonorBoard[]): string {
  const headers = [
    "Board ID",
    "Added Date",
    "Brand",
    "Device Model",
    "Board/IC Spec",
    "Storage Bin",
    "Source",
    "Status",
    "Purchase Cost (BDT)",
    "Available Parts Count",
    "Available Parts",
    "Harvested Count",
    "Total Saved Value (BDT)",
    "Net Gain (BDT)",
    "Notes",
  ];

  const rows = boards.map((board) => {
    const saved = getBoardSavedValue(board);
    return [
      board.id,
      board.added_date,
      board.brand,
      board.device_model,
      board.board_code,
      board.storage_bin,
      DONOR_BOARD_SOURCE_LABELS[board.source],
      DONOR_BOARD_STATUS_LABELS[board.status],
      board.purchase_cost,
      board.available_parts.length,
      board.available_parts.join("; "),
      board.harvested_logs.length,
      saved,
      saved - board.purchase_cost,
      board.notes,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

export function loadDonorBoards(): DonorBoard[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DONOR_BOARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DonorBoard =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.device_model === "string" &&
        Array.isArray(item.available_parts) &&
        Array.isArray(item.harvested_logs)
    );
  } catch {
    return [];
  }
}

export function saveDonorBoards(boards: DonorBoard[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DONOR_BOARDS_STORAGE_KEY,
      JSON.stringify(boards)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export type PriceWatchCategory =
  | "Display"
  | "Battery"
  | "IC / Board"
  | "Charging / Flex"
  | "Accessory"
  | "Other";

export type PriceWatchGrade =
  | "Original"
  | "Service Pack"
  | "OEM / High Copy"
  | "Standard";

export interface PriceQuoteEntry {
  id: string;
  partName: string;
  category: PriceWatchCategory;
  modelCompatibility: string;
  supplierName: string;
  unitPrice: number;
  previousPrice?: number;
  qualityGrade: PriceWatchGrade;
  updatedDate: string;
  notes?: string;
}

export interface PriceQuoteInput {
  partName: string;
  category: PriceWatchCategory;
  modelCompatibility: string;
  supplierName: string;
  unitPrice: number;
  qualityGrade: PriceWatchGrade;
  updatedDate: string;
  notes?: string;
}

export interface PriceWatchSummary {
  totalQuotes: number;
  uniquePartsCount: number;
  priceDropCount: number;
  priceHikeCount: number;
  totalPotentialUnitSavings: number;
  bestQuoteIds: Set<string>;
  savingsByGroupKey: Record<string, number>;
}

export const PRICE_WATCH_STORAGE_KEY = "mobile_doctor_parts_price_watch_v1";

export const PRICE_WATCH_CATEGORIES: PriceWatchCategory[] = [
  "Display",
  "Battery",
  "IC / Board",
  "Charging / Flex",
  "Accessory",
  "Other",
];

export const PRICE_WATCH_GRADES: PriceWatchGrade[] = [
  "Original",
  "Service Pack",
  "OEM / High Copy",
  "Standard",
];

export function normalizePartGroupKey(
  partName: string,
  modelCompatibility: string
): string {
  const part = partName.trim().toLowerCase().replace(/\s+/g, " ");
  const model = modelCompatibility.trim().toLowerCase().replace(/\s+/g, " ");
  return `${part}::${model}`;
}

export function loadPriceQuotes(): PriceQuoteEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PRICE_WATCH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PriceQuoteEntry =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.partName === "string" &&
        typeof item.supplierName === "string" &&
        typeof item.unitPrice === "number"
    );
  } catch {
    return [];
  }
}

export function savePriceQuotes(quotes: PriceQuoteEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRICE_WATCH_STORAGE_KEY, JSON.stringify(quotes));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function createPriceQuote(
  quotes: PriceQuoteEntry[],
  input: PriceQuoteInput
): PriceQuoteEntry[] {
  const next: PriceQuoteEntry = {
    id: `PW-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 5)
      .toUpperCase()}`,
    partName: input.partName.trim(),
    category: input.category,
    modelCompatibility: input.modelCompatibility.trim(),
    supplierName: input.supplierName.trim(),
    unitPrice: Math.max(0, Math.round(Number(input.unitPrice) || 0)),
    qualityGrade: input.qualityGrade,
    updatedDate: input.updatedDate,
    notes: input.notes?.trim() || undefined,
  };
  return [next, ...quotes];
}

export function updateQuotePrice(
  quotes: PriceQuoteEntry[],
  id: string,
  newUnitPrice: number,
  updatedDate: string
): PriceQuoteEntry[] {
  const cleanPrice = Math.max(0, Math.round(Number(newUnitPrice) || 0));
  return quotes.map((q) => {
    if (q.id !== id) return q;
    if (q.unitPrice === cleanPrice) {
      return { ...q, updatedDate };
    }
    return {
      ...q,
      previousPrice: q.unitPrice,
      unitPrice: cleanPrice,
      updatedDate,
    };
  });
}

export function deletePriceQuote(
  quotes: PriceQuoteEntry[],
  id: string
): PriceQuoteEntry[] {
  return quotes.filter((q) => q.id !== id);
}

export function getPriceDelta(quote: PriceQuoteEntry): {
  diff: number;
  pct: number;
} | null {
  if (
    typeof quote.previousPrice !== "number" ||
    quote.previousPrice <= 0 ||
    quote.previousPrice === quote.unitPrice
  ) {
    return null;
  }
  const diff = quote.unitPrice - quote.previousPrice;
  const pct = Math.round((diff / quote.previousPrice) * 100);
  return { diff, pct };
}

export function computePriceWatchSummary(
  quotes: PriceQuoteEntry[]
): PriceWatchSummary {
  const groups = new Map<string, PriceQuoteEntry[]>();
  let priceDropCount = 0;
  let priceHikeCount = 0;

  for (const q of quotes) {
    const key = normalizePartGroupKey(q.partName, q.modelCompatibility);
    const list = groups.get(key) ?? [];
    list.push(q);
    groups.set(key, list);

    const delta = getPriceDelta(q);
    if (delta) {
      if (delta.diff < 0) priceDropCount += 1;
      else if (delta.diff > 0) priceHikeCount += 1;
    }
  }

  const bestQuoteIds = new Set<string>();
  const savingsByGroupKey: Record<string, number> = {};
  let totalPotentialUnitSavings = 0;

  for (const [key, list] of groups.entries()) {
    if (list.length === 0) continue;
    let minPrice = Infinity;
    let maxPrice = -Infinity;
    for (const item of list) {
      if (item.unitPrice < minPrice) minPrice = item.unitPrice;
      if (item.unitPrice > maxPrice) maxPrice = item.unitPrice;
    }
    if (list.length >= 2 && maxPrice > minPrice) {
      const saving = maxPrice - minPrice;
      savingsByGroupKey[key] = saving;
      totalPotentialUnitSavings += saving;
      for (const item of list) {
        if (item.unitPrice === minPrice) {
          bestQuoteIds.add(item.id);
        }
      }
    }
  }

  return {
    totalQuotes: quotes.length,
    uniquePartsCount: groups.size,
    priceDropCount,
    priceHikeCount,
    totalPotentialUnitSavings,
    bestQuoteIds,
    savingsByGroupKey,
  };
}

export function filterPriceQuotes(
  quotes: PriceQuoteEntry[],
  opts: {
    query?: string;
    category?: PriceWatchCategory | "ALL";
  }
): PriceQuoteEntry[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  const cat = opts.category ?? "ALL";

  return quotes.filter((item) => {
    if (cat !== "ALL" && item.category !== cat) return false;
    if (!q) return true;
    return (
      item.partName.toLowerCase().includes(q) ||
      item.modelCompatibility.toLowerCase().includes(q) ||
      item.supplierName.toLowerCase().includes(q) ||
      item.qualityGrade.toLowerCase().includes(q) ||
      (item.notes ?? "").toLowerCase().includes(q)
    );
  });
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildPriceWatchCsv(quotes: PriceQuoteEntry[]): string {
  const headers = [
    "Part Name",
    "Category",
    "Model Compatibility",
    "Quality Grade",
    "Supplier",
    "Unit Price (BDT)",
    "Previous Price (BDT)",
    "Updated Date",
    "Notes",
  ];

  const rows = quotes.map((q) =>
    [
      q.partName,
      q.category,
      q.modelCompatibility,
      q.qualityGrade,
      q.supplierName,
      q.unitPrice,
      q.previousPrice ?? "",
      q.updatedDate,
      q.notes ?? "",
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

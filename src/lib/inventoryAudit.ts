import { InventoryPart, PART_CATEGORY_LABELS } from "./types";

export type StockTakeRowStatus = "UNCOUNTED" | "MATCH" | "SHORTAGE" | "SURPLUS";

export interface StockTakeRow {
  part: InventoryPart;
  systemQty: number;
  physicalQty: number | null;
  delta: number;
  varianceValue: number;
  status: StockTakeRowStatus;
}

export interface StockTakeReport {
  totalParts: number;
  countedCount: number;
  uncountedCount: number;
  matchedCount: number;
  shortageCount: number;
  surplusCount: number;
  changedCount: number;
  totalShortageUnits: number;
  totalSurplusUnits: number;
  totalShortageValue: number;
  totalSurplusValue: number;
  netVarianceValue: number;
  rows: StockTakeRow[];
  changedRows: StockTakeRow[];
}

/**
 * Compares system inventory quantities against physically counted stock quantities.
 * Pure, browser-safe calculation that never mutates input parts.
 */
export function computeStockTakeReport(
  parts: InventoryPart[],
  physicalCounts: Record<string, number | null | undefined>
): StockTakeReport {
  const rows: StockTakeRow[] = [];
  const changedRows: StockTakeRow[] = [];

  let countedCount = 0;
  let uncountedCount = 0;
  let matchedCount = 0;
  let shortageCount = 0;
  let surplusCount = 0;
  let totalShortageUnits = 0;
  let totalSurplusUnits = 0;
  let totalShortageValue = 0;
  let totalSurplusValue = 0;

  for (const part of parts) {
    const systemQty = Math.max(0, Math.round(Number(part.qty_in_stock) || 0));
    const unitPrice = Math.max(0, Number(part.unit_buy_price) || 0);
    const rawCount = physicalCounts[part.id];

    if (rawCount === null || rawCount === undefined || !Number.isFinite(rawCount)) {
      uncountedCount += 1;
      rows.push({
        part,
        systemQty,
        physicalQty: null,
        delta: 0,
        varianceValue: 0,
        status: "UNCOUNTED",
      });
      continue;
    }

    const physicalQty = Math.max(0, Math.round(rawCount));
    const delta = physicalQty - systemQty;
    const varianceValue = Math.round(delta * unitPrice);

    countedCount += 1;
    let status: StockTakeRowStatus = "MATCH";

    if (delta === 0) {
      matchedCount += 1;
    } else if (delta < 0) {
      status = "SHORTAGE";
      shortageCount += 1;
      totalShortageUnits += Math.abs(delta);
      totalShortageValue += Math.abs(varianceValue);
    } else {
      status = "SURPLUS";
      surplusCount += 1;
      totalSurplusUnits += delta;
      totalSurplusValue += varianceValue;
    }

    const row: StockTakeRow = {
      part,
      systemQty,
      physicalQty,
      delta,
      varianceValue,
      status,
    };

    rows.push(row);
    if (delta !== 0) {
      changedRows.push(row);
    }
  }

  return {
    totalParts: parts.length,
    countedCount,
    uncountedCount,
    matchedCount,
    shortageCount,
    surplusCount,
    changedCount: changedRows.length,
    totalShortageUnits,
    totalSurplusUnits,
    totalShortageValue,
    totalSurplusValue,
    netVarianceValue: totalSurplusValue - totalShortageValue,
    rows,
    changedRows,
  };
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildStockTakeCsv(report: StockTakeReport): string {
  const header = [
    "Part ID",
    "Part Name",
    "Category",
    "Model Compatibility",
    "System Qty",
    "Physical Qty",
    "Variance Qty",
    "Unit Buy Price (BDT)",
    "Variance Value (BDT)",
    "Status",
  ];

  const lines = [header.map(escapeCsvCell).join(",")];
  for (const row of report.rows) {
    lines.push(
      [
        row.part.id,
        row.part.part_name,
        PART_CATEGORY_LABELS[row.part.category] || row.part.category,
        row.part.model_compatibility || "",
        row.systemQty,
        row.physicalQty === null ? "" : row.physicalQty,
        row.physicalQty === null ? "" : row.delta,
        row.part.unit_buy_price,
        row.physicalQty === null ? "" : row.varianceValue,
        row.status,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return `\uFEFF${lines.join("\n")}`;
}

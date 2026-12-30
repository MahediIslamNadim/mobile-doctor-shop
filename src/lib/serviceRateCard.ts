import { RepairJob, ShopSettings } from "./types";

export type RateCardAudience = "retail" | "b2b";

export interface ServiceRateRow {
  serviceName: string;
  sampleCount: number;
  minPrice: number;
  medianPrice: number;
  maxPrice: number;
  b2bPrice: number;
  typicalWarrantyDays: number;
  topModels: string[];
}

export interface ServiceRateCardReport {
  audience: RateCardAudience;
  b2bDiscountPct: number;
  totalSourceJobs: number;
  rows: ServiceRateRow[];
}

export type RateCardShopInfo = Pick<
  ShopSettings,
  "shop_name" | "shop_location" | "shop_phone" | "default_warranty_condition"
>;

export function roundToNearest50(amount: number): number {
  const safe = Math.max(0, Number(amount) || 0);
  if (safe === 0) return 0;
  return Math.max(50, Math.round(safe / 50) * 50);
}

function computeMedian(sortedAsc: number[]): number {
  if (sortedAsc.length === 0) return 0;
  const mid = Math.floor(sortedAsc.length / 2);
  if (sortedAsc.length % 2 === 1) {
    return sortedAsc[mid];
  }
  return Math.round((sortedAsc[mid - 1] + sortedAsc[mid]) / 2);
}

function computeModeNumber(values: number[]): number {
  if (values.length === 0) return 0;
  const counts = new Map<number, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  let bestVal = values[0];
  let bestCount = -1;
  for (const [val, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && val > bestVal)) {
      bestVal = val;
      bestCount = count;
    }
  }
  return bestVal;
}

/**
 * Generates a dynamic Retail & B2B Partner Service Rate Card from historical non-Returned jobs.
 */
export function computeServiceRateCard(
  jobs: RepairJob[],
  options: {
    audience?: RateCardAudience;
    b2bDiscountPct?: number;
  } = {}
): ServiceRateCardReport {
  const audience: RateCardAudience = options.audience ?? "retail";
  const b2bDiscountPct = Math.min(
    50,
    Math.max(0, Math.round(options.b2bDiscountPct ?? 20))
  );

  const validJobs = jobs.filter(
    (j) =>
      j.status !== "Returned" &&
      Number(j.service_charge) > 0 &&
      Boolean(j.problem?.trim())
  );

  const groups = new Map<
    string,
    {
      labelCounts: Map<string, number>;
      prices: number[];
      warranties: number[];
      modelCounts: Map<string, number>;
    }
  >();

  for (const job of validJobs) {
    const rawProblem = job.problem.trim();
    const key = rawProblem.toLowerCase();
    const bucket = groups.get(key) || {
      labelCounts: new Map<string, number>(),
      prices: [],
      warranties: [],
      modelCounts: new Map<string, number>(),
    };

    bucket.labelCounts.set(
      rawProblem,
      (bucket.labelCounts.get(rawProblem) || 0) + 1
    );
    bucket.prices.push(Math.round(Number(job.service_charge)));
    bucket.warranties.push(Math.max(0, Number(job.warranty_days) || 0));

    const model = job.device_model?.trim();
    if (model) {
      bucket.modelCounts.set(model, (bucket.modelCounts.get(model) || 0) + 1);
    }

    groups.set(key, bucket);
  }

  const rows: ServiceRateRow[] = Array.from(groups.values()).map((bucket) => {
    let serviceName = "";
    let topLabelCount = -1;
    for (const [label, count] of bucket.labelCounts.entries()) {
      if (count > topLabelCount) {
        serviceName = label;
        topLabelCount = count;
      }
    }

    const sortedPrices = [...bucket.prices].sort((a, b) => a - b);
    const minPrice = sortedPrices[0] || 0;
    const maxPrice = sortedPrices[sortedPrices.length - 1] || 0;
    const medianPrice = computeMedian(sortedPrices);
    const b2bPrice = roundToNearest50(
      medianPrice * (1 - b2bDiscountPct / 100)
    );
    const typicalWarrantyDays = computeModeNumber(bucket.warranties);

    const topModels = Array.from(bucket.modelCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([model]) => model);

    return {
      serviceName,
      sampleCount: bucket.prices.length,
      minPrice,
      medianPrice,
      maxPrice,
      b2bPrice,
      typicalWarrantyDays,
      topModels,
    };
  });

  rows.sort(
    (a, b) => b.sampleCount - a.sampleCount || b.medianPrice - a.medianPrice
  );

  return {
    audience,
    b2bDiscountPct,
    totalSourceJobs: validJobs.length,
    rows,
  };
}

function formatTaka(amount: number): string {
  return `৳${Math.max(0, Math.round(amount || 0)).toLocaleString("en-US")}`;
}

/**
 * Formats a clean Bengali service rate card summary for WhatsApp or clipboard sharing.
 */
export function buildRateCardShareText(
  report: ServiceRateCardReport,
  settings: RateCardShopInfo,
  maxRows = 15
): string {
  const shopName = settings.shop_name?.trim() || "Mobile Doctor";
  const shopLocation = settings.shop_location?.trim() || "";
  const shopPhone = settings.shop_phone?.trim() || "";
  const title =
    report.audience === "b2b"
      ? `${shopName} — B2B পার্টনার হোলসেল রেট কার্ড (${report.b2bDiscountPct}% ছাড়)`
      : `${shopName} — সার্ভিস প্রাইস চার্ট (রিটেইল)`;

  const lines: string[] = [title];
  if (shopLocation) lines.push(`ঠিকানা: ${shopLocation}`);
  if (shopPhone) lines.push(`ফোন: ${shopPhone}`);
  lines.push("");

  const visibleRows = report.rows.slice(0, maxRows);
  if (visibleRows.length === 0) {
    lines.push("এখনো পর্যাপ্ত রিপেয়ার হিস্ট্রি নেই।");
  } else {
    for (const row of visibleRows) {
      const warrantyPart =
        row.typicalWarrantyDays > 0
          ? ` | ওয়ারেন্টি: ${row.typicalWarrantyDays} দিন`
          : "";
      if (report.audience === "b2b") {
        lines.push(
          `• ${row.serviceName}: ${formatTaka(row.b2bPrice)} (রিটেইল গড় ${formatTaka(row.medianPrice)})${warrantyPart}`
        );
      } else {
        const rangePart =
          row.minPrice === row.maxPrice
            ? formatTaka(row.medianPrice)
            : `${formatTaka(row.minPrice)}–${formatTaka(row.maxPrice)} (গড় ${formatTaka(row.medianPrice)})`;
        lines.push(`• ${row.serviceName}: ${rangePart}${warrantyPart}`);
      }
    }
  }

  lines.push(
    "",
    "দ্রষ্টব্য: মডেল ও পার্টস কোয়ালিটি অনুযায়ী চূড়ান্ত বিল কম-বেশি হতে পারে।"
  );
  if (settings.default_warranty_condition) {
    lines.push(`ওয়ারেন্টি শর্ত: ${settings.default_warranty_condition}`);
  }

  return lines.join("\n");
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a UTF-8 BOM CSV export of the Service Rate Card for Excel/Google Sheets.
 */
export function buildRateCardCsv(report: ServiceRateCardReport): string {
  const headers = [
    "Service",
    "Jobs",
    "Min Retail (BDT)",
    "Median Retail (BDT)",
    "Max Retail (BDT)",
    `B2B Rate (-${report.b2bDiscountPct}%) (BDT)`,
    "Typical Warranty (Days)",
    "Common Models",
  ];

  const rows = report.rows.map((r) =>
    [
      r.serviceName,
      r.sampleCount,
      r.minPrice,
      r.medianPrice,
      r.maxPrice,
      r.b2bPrice,
      r.typicalWarrantyDays,
      r.topModels.join(" / "),
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${[headers.join(","), ...rows].join("\n")}`;
}

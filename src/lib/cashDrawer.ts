import { CashTransaction } from "./types";

export const BDT_DENOMINATIONS = [
  1000, 500, 200, 100, 50, 20, 10, 5, 2, 1,
] as const;

export type BdtDenomination = (typeof BDT_DENOMINATIONS)[number];

export type DenominationCounts = Record<BdtDenomination, number>;

export interface MfsBalances {
  bkash: number;
  nagad: number;
  rocket: number;
}

export interface CashDrawerInput {
  dateKey: string; // YYYY-MM-DD
  openingFloat: number;
  counts: Partial<Record<BdtDenomination, number>>;
  mfs: Partial<MfsBalances>;
  note?: string;
}

export interface DenominationLine {
  denomination: BdtDenomination;
  count: number;
  subtotal: number;
}

export type DrawerVarianceStatus = "MATCHED" | "SHORTAGE" | "SURPLUS";

export interface CashDrawerReport {
  dateKey: string;
  openingFloat: number;
  ledgerIncome: number;
  ledgerExpense: number;
  ledgerNet: number;
  transactionCount: number;
  expectedClosingTotal: number;
  lines: DenominationLine[];
  totalNotesCount: number;
  physicalCashTotal: number;
  mfs: MfsBalances;
  mfsTotal: number;
  grandCountedTotal: number;
  variance: number;
  absVariance: number;
  status: DrawerVarianceStatus;
  recommendedNextOpeningFloat: number;
  note: string;
}

export function createEmptyDenominationCounts(): DenominationCounts {
  return {
    1000: 0,
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
    5: 0,
    2: 0,
    1: 0,
  };
}

function sanitizeNonNegInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

function sanitizeNonNegAmount(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

export function computeCashDrawerReport(
  transactions: CashTransaction[],
  input: CashDrawerInput
): CashDrawerReport {
  const dateKey = (input.dateKey || "").slice(0, 10);
  const openingFloat = sanitizeNonNegAmount(input.openingFloat);

  let ledgerIncome = 0;
  let ledgerExpense = 0;
  let transactionCount = 0;

  for (const tx of transactions) {
    if ((tx.date || "").slice(0, 10) !== dateKey) continue;
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;
    transactionCount += 1;
    if (tx.type === "income") {
      ledgerIncome += amt;
    } else if (tx.type === "expense") {
      ledgerExpense += amt;
    }
  }

  ledgerIncome = Math.round(ledgerIncome);
  ledgerExpense = Math.round(ledgerExpense);
  const ledgerNet = ledgerIncome - ledgerExpense;
  const expectedClosingTotal = openingFloat + ledgerNet;

  let totalNotesCount = 0;
  let physicalCashTotal = 0;

  const lines: DenominationLine[] = BDT_DENOMINATIONS.map((denomination) => {
    const count = sanitizeNonNegInt(input.counts?.[denomination]);
    const subtotal = count * denomination;
    totalNotesCount += count;
    physicalCashTotal += subtotal;
    return { denomination, count, subtotal };
  });

  const mfs: MfsBalances = {
    bkash: sanitizeNonNegAmount(input.mfs?.bkash),
    nagad: sanitizeNonNegAmount(input.mfs?.nagad),
    rocket: sanitizeNonNegAmount(input.mfs?.rocket),
  };
  const mfsTotal = mfs.bkash + mfs.nagad + mfs.rocket;

  const grandCountedTotal = physicalCashTotal + mfsTotal;
  const variance = grandCountedTotal - expectedClosingTotal;
  const absVariance = Math.abs(variance);

  const status: DrawerVarianceStatus =
    variance === 0 ? "MATCHED" : variance < 0 ? "SHORTAGE" : "SURPLUS";

  return {
    dateKey,
    openingFloat,
    ledgerIncome,
    ledgerExpense,
    ledgerNet,
    transactionCount,
    expectedClosingTotal,
    lines,
    totalNotesCount,
    physicalCashTotal,
    mfs,
    mfsTotal,
    grandCountedTotal,
    variance,
    absVariance,
    status,
    recommendedNextOpeningFloat: physicalCashTotal,
    note: (input.note || "").trim(),
  };
}

function fmtTaka(amount: number): string {
  const abs = Math.round(Math.abs(amount)).toLocaleString("en-IN");
  return amount < 0 ? `-৳${abs}` : `৳${abs}`;
}

export function buildCashDrawerWhatsAppSummary(
  report: CashDrawerReport,
  shopName: string
): string {
  const nonZeroNotes = report.lines
    .filter((l) => l.count > 0)
    .map((l) => `• ৳${l.denomination} × ${l.count} = ${fmtTaka(l.subtotal)}`);

  const statusLine =
    report.status === "MATCHED"
      ? "✅ হিসাব ১০০% মিলেছে (৳0 গরমিল)"
      : report.status === "SHORTAGE"
      ? `⚠️ ক্যাশ ঘাটতি: ${fmtTaka(report.absVariance)} কম`
      : `ℹ️ ক্যাশ উদ্বৃত্ত: ${fmtTaka(report.absVariance)} বেশি`;

  const lines: string[] = [
    `*${shopName || "Mobile Doctor"} — ক্যাশ ড্রয়ার ক্লোজিং*`,
    `তারিখ: ${report.dateKey}`,
    "",
    `সকালের ওপেনিং ক্যাশ: ${fmtTaka(report.openingFloat)}`,
    `আজকের নগদ আয়: +${fmtTaka(report.ledgerIncome)}`,
    `আজকের নগদ খরচ: -${fmtTaka(report.ledgerExpense)}`,
    `*প্রত্যাশিত ক্লোজিং: ${fmtTaka(report.expectedClosingTotal)}*`,
    "",
    `*হাতে গোনা নগদ: ${fmtTaka(report.physicalCashTotal)}* (${report.totalNotesCount}টি নোট/কয়েন)`,
  ];

  if (nonZeroNotes.length > 0) {
    lines.push(...nonZeroNotes);
  }

  if (report.mfsTotal > 0) {
    lines.push(
      "",
      `*MFS ব্যালেন্স: ${fmtTaka(report.mfsTotal)}*`,
      `• bKash: ${fmtTaka(report.mfs.bkash)} | Nagad: ${fmtTaka(report.mfs.nagad)} | Rocket: ${fmtTaka(report.mfs.rocket)}`
    );
  }

  lines.push(
    "",
    `*মোট হাতে + MFS: ${fmtTaka(report.grandCountedTotal)}*`,
    statusLine
  );

  if (report.note) {
    lines.push(`নোট: ${report.note}`);
  }

  return lines.join("\n");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildCashDrawerPrintHtml(
  report: CashDrawerReport,
  shopName: string,
  shopAddress?: string
): string {
  const rowsHtml = report.lines
    .filter((l) => l.count > 0)
    .map(
      (l) => `<tr>
        <td>৳${l.denomination}</td>
        <td class="num">${l.count}</td>
        <td class="num">${fmtTaka(l.subtotal)}</td>
      </tr>`
    )
    .join("");

  const statusText =
    report.status === "MATCHED"
      ? "মিল (৳0 গরমিল)"
      : report.status === "SHORTAGE"
      ? `ঘাটতি (-${fmtTaka(report.absVariance)})`
      : `উদ্বৃত্ত (+${fmtTaka(report.absVariance)})`;

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>ক্যাশ ড্রয়ার ক্লোজিং স্লিপ — ${escapeHtml(report.dateKey)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; margin: 16px; max-width: 420px; font-size: 12px; }
    h1 { font-size: 15px; margin: 0 0 2px; }
    .sub { font-size: 11px; color: #4b5563; margin-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    th, td { border: 1px solid #d1d5db; padding: 5px 6px; text-align: left; }
    th { background: #f3f4f6; font-size: 11px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .status { padding: 6px 8px; border: 1px solid #111827; font-weight: 700; margin-top: 8px; text-align: center; }
    .sign { margin-top: 24px; display: flex; justify-content: space-between; font-size: 11px; }
    .sign div { border-top: 1px solid #4b5563; padding-top: 4px; width: 44%; text-align: center; }
    @media print { body { margin: 4px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(shopName || "Mobile Doctor")}</h1>
  <div class="sub">${shopAddress ? `${escapeHtml(shopAddress)} · ` : ""}ক্যাশ ড্রয়ার ক্লোজিং স্লিপ · তারিখ: ${escapeHtml(report.dateKey)}</div>

  <table>
    <thead>
      <tr><th>ক্যাশবুক হিসাব</th><th class="num">পরিমাণ</th></tr>
    </thead>
    <tbody>
      <tr><td>সকালের ওপেনিং ক্যাশ</td><td class="num">${fmtTaka(report.openingFloat)}</td></tr>
      <tr><td>আজকের নগদ আয়</td><td class="num">${fmtTaka(report.ledgerIncome)}</td></tr>
      <tr><td>আজকের নগদ খরচ</td><td class="num">-${fmtTaka(report.ledgerExpense)}</td></tr>
      <tr class="bold"><td>প্রত্যাশিত ক্লোজিং (Expected)</td><td class="num">${fmtTaka(report.expectedClosingTotal)}</td></tr>
    </tbody>
  </table>

  <table>
    <thead>
      <tr><th>নোট / কয়েন</th><th class="num">সংখ্যা</th><th class="num">মোট</th></tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="3" style="text-align:center;color:#6b7280;">কোনো নোট এন্ট্রি করা হয়নি</td></tr>'}
      <tr class="bold"><td>হাতে গোনা নগদ</td><td class="num">${report.totalNotesCount}</td><td class="num">${fmtTaka(report.physicalCashTotal)}</td></tr>
    </tbody>
  </table>

  <table>
    <tbody>
      <tr><td>bKash ব্যালেন্স</td><td class="num">${fmtTaka(report.mfs.bkash)}</td></tr>
      <tr><td>Nagad ব্যালেন্স</td><td class="num">${fmtTaka(report.mfs.nagad)}</td></tr>
      <tr><td>Rocket ব্যালেন্স</td><td class="num">${fmtTaka(report.mfs.rocket)}</td></tr>
      <tr class="bold"><td>মোট হাতে + MFS (Counted)</td><td class="num">${fmtTaka(report.grandCountedTotal)}</td></tr>
    </tbody>
  </table>

  <div class="status">ফলাফল: ${escapeHtml(statusText)}</div>
  ${report.note ? `<div class="sub" style="margin-top:8px;">নোট: ${escapeHtml(report.note)}</div>` : ""}

  <div class="sign">
    <div>ক্যাশিয়ার / টেকনিশিয়ান</div>
    <div>মালিকের স্বাক্ষর</div>
  </div>
</body>
</html>`;
}

export function buildCashDrawerCsv(report: CashDrawerReport): string {
  const rows: string[][] = [
    ["Section", "Item", "Count", "Amount_BDT"],
    ["Ledger", "Opening Float", "", String(report.openingFloat)],
    ["Ledger", "Daily Income", String(report.transactionCount), String(report.ledgerIncome)],
    ["Ledger", "Daily Expense", "", String(report.ledgerExpense)],
    ["Ledger", "Expected Closing Total", "", String(report.expectedClosingTotal)],
    ...report.lines.map((l) => [
      "Physical Cash",
      `BDT ${l.denomination}`,
      String(l.count),
      String(l.subtotal),
    ]),
    ["Physical Cash", "Physical Cash Subtotal", String(report.totalNotesCount), String(report.physicalCashTotal)],
    ["MFS", "bKash", "", String(report.mfs.bkash)],
    ["MFS", "Nagad", "", String(report.mfs.nagad)],
    ["MFS", "Rocket", "", String(report.mfs.rocket)],
    ["Summary", "Grand Counted Total", "", String(report.grandCountedTotal)],
    ["Summary", `Variance (${report.status})`, "", String(report.variance)],
  ];

  const escapeCsv = (val: string) =>
    /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  return "\uFEFF" + rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
}

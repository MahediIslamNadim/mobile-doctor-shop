const FORMULA_TRIGGER_RE = /^[=+@\t\r]/;
const PLAIN_NEGATIVE_NUMBER_RE = /^-\d+(?:\.\d+)?%?$/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula
 * injection payloads (=, +, @, leading tab/CR, and non-numeric leading '-').
 * Plain negative numbers (e.g. -500 or -12.5%) are preserved so Excel/Sheets
 * numeric columns and SUM() formulas continue to work.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  const raw = String(value);
  const needsFormulaGuard =
    FORMULA_TRIGGER_RE.test(raw) ||
    (raw.startsWith("-") && !PLAIN_NEGATIVE_NUMBER_RE.test(raw));

  const safe = needsFormulaGuard ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a UTF-8 BOM CSV string from tabular rows with formula-injection protection.
 */
export function buildSafeCsv(
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  lineEnding: "\n" | "\r\n" = "\n"
): string {
  return `\uFEFF${rows
    .map((row) => row.map(sanitizeCsvCell).join(","))
    .join(lineEnding)}`;
}

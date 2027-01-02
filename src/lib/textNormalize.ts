/**
 * Canonical Bengali numeral (০-৯) and text normalization utilities.
 * Ensures search, phone matching, WhatsApp links, and CRM deduplication work
 * seamlessly whether staff type in English or Avro/Bengali keyboard mode.
 */

const BENGALI_ZERO_CODE = 0x09e6; // '০'
const BENGALI_NINE_CODE = 0x09ef; // '৯'

/**
 * Converts Bengali numerals (০-৯) to ASCII digits (0-9) while leaving all other characters unchanged.
 */
export function normalizeBengaliDigits(
  raw: string | null | undefined
): string {
  if (!raw) return "";
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= BENGALI_ZERO_CODE && code <= BENGALI_NINE_CODE) {
      out += String(code - BENGALI_ZERO_CODE);
    } else {
      out += raw[i];
    }
  }
  return out;
}

/**
 * Trims, converts Bengali numerals to ASCII digits, and lowercases text for case/digit-insensitive search.
 */
export function normalizeSearchText(raw: string | null | undefined): string {
  return normalizeBengaliDigits(raw).trim().toLowerCase();
}

/**
 * Converts Bengali numerals to ASCII digits first, then strips all non-digit characters.
 */
export function extractAsciiDigits(raw: string | null | undefined): string {
  return normalizeBengaliDigits(raw).replace(/\D/g, "");
}

/**
 * Checks whether any field matches a user search query after Bengali numeral
 * (০-৯ -> 0-9) and case normalization. Also matches formatted phone queries
 * (e.g. "০১৭১১-২২৩৩৪৪" against "01711223344").
 */
export function matchesNormalizedSearch(
  fields: Array<string | number | null | undefined>,
  rawQuery: string | null | undefined
): boolean {
  const q = normalizeSearchText(rawQuery);
  if (!q) return true;
  const qDigits = extractAsciiDigits(rawQuery);
  const isPhoneLikeQuery =
    qDigits.length >= 4 && /^[\d\s+\-().]+$/.test(q);

  for (const field of fields) {
    if (field === null || field === undefined) continue;
    const normalized = normalizeSearchText(String(field));
    if (!normalized) continue;
    if (normalized.includes(q)) return true;
    if (isPhoneLikeQuery) {
      const fieldDigits = extractAsciiDigits(String(field));
      const normalizedQDigits =
        qDigits.startsWith("8801") && qDigits.length === 13
          ? qDigits.slice(2)
          : qDigits;
      const normalizedFieldDigits =
        fieldDigits.startsWith("8801") && fieldDigits.length === 13
          ? fieldDigits.slice(2)
          : fieldDigits;
      if (
        fieldDigits.includes(qDigits) ||
        normalizedFieldDigits.includes(normalizedQDigits)
      ) {
        return true;
      }
    }
  }
  return false;
}

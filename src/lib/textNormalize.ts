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

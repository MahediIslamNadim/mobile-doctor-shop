import { extractAsciiDigits } from "./textNormalize";
export const SHOP_TIMEZONE = "Asia/Dhaka";

/**
 * Formats an amount in Bangladeshi Taka (৳) using standard grouping.
 * Output uses Latin digits paired with tabular-nums for ledger clarity.
 */
export function formatBDT(amount: number, options?: { showSign?: boolean }): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(safe).toLocaleString("en-IN");
  if (safe < 0) return `-৳${abs}`;
  if (options?.showSign && safe > 0) return `+৳${abs}`;
  return `৳${abs}`;
}

/**
 * Formats a Date or ISO timestamp into YYYY-MM-DD in Asia/Dhaka (UTC+6).
 */
export function toShopDateKey(input: Date | string): string {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

export function todayDateKey(now: Date = new Date()): string {
  return toShopDateKey(now);
}

/**
 * Formats an ISO timestamp into readable YYYY-MM-DD HH:mm (Asia/Dhaka).
 */
export function formatDateTime(input: string | Date | null): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  const dateKey = toShopDateKey(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: SHOP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${dateKey} ${time}`;
}

export function formatShortDate(input: string | Date | null): string {
  if (!input) return "—";
  const key = toShopDateKey(input);
  return key || "—";
}

/**
 * Adds calendar days to a YYYY-MM-DD string deterministically without DST bugs.
 */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return "";
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const target = new Date(utc + days * 86_400_000);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  const d = String(target.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Signed calendar-day difference: (toDateKey - fromDateKey).
 */
export function diffCalendarDays(fromDateKey: string, toDateKey: string): number {
  const fromMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromDateKey);
  const toMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toDateKey);
  if (!fromMatch || !toMatch) return 0;
  const fromUtc = Date.UTC(
    Number(fromMatch[1]),
    Number(fromMatch[2]) - 1,
    Number(fromMatch[3])
  );
  const toUtc = Date.UTC(
    Number(toMatch[1]),
    Number(toMatch[2]) - 1,
    Number(toMatch[3])
  );
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/**
 * Normalizes a Bangladesh phone number to digits-only for matching and wa.me links.
 * Returns e.g. "01711225566" (11 digits) when valid BD mobile format.
 */
export function normalizePhoneDigits(raw: string): string {
  const digits = extractAsciiDigits(raw);
  if (digits.startsWith("8801") && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith("008801") && digits.length === 15) {
    return digits.slice(4);
  }
  return digits;
}

/**
 * Converts a phone string to WhatsApp international format without '+', e.g. 8801711225566.
 */
export function toWhatsAppNumber(raw: string): string {
  const local = normalizePhoneDigits(raw);
  if (!local) return "";
  if (local.startsWith("88")) return local;
  if (local.startsWith("0")) return `88${local}`;
  return `88${local}`;
}

export function getLastFourDigits(phone: string): string {
  const digits = extractAsciiDigits(phone);
  return digits.slice(-4);
}

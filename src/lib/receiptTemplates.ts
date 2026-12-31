import { formatWhatsAppPhoneBD } from "./b2b";
import { formatBDT, toShopDateKey } from "./format";
import {
  DEFAULT_SHOP_MAP_URL,
  DEFAULT_WHATSAPP_RECEIPT_TEMPLATE,
  JOB_STATUS_SHORT_LABELS,
  RepairJob,
  ShopSettings,
} from "./types";

export const WHATSAPP_TEMPLATE_PLACEHOLDERS = [
  "{{customer_name}}",
  "{{job_id}}",
  "{{seal_code}}",
  "{{device_model}}",
  "{{problem}}",
  "{{status}}",
  "{{delivered_date}}",
  "{{service_charge}}",
  "{{paid_amount}}",
  "{{due_amount}}",
  "{{warranty_days}}",
  "{{warranty_condition}}",
  "{{shop_name}}",
  "{{shop_location}}",
  "{{shop_map_url}}",
  "{{shop_phone}}",
] as const;

export function renderWhatsAppTemplate(
  template: string | undefined,
  job: RepairJob,
  settings: ShopSettings
): string {
  const source =
    template && template.trim().length > 0
      ? template
      : DEFAULT_WHATSAPP_RECEIPT_TEMPLATE;

  const warrantyLabel =
    job.warranty_days > 0 ? `${job.warranty_days} দিন` : "ওয়ারেন্টি নেই";
  const dateLabel = job.delivered_at
    ? toShopDateKey(job.delivered_at)
    : toShopDateKey(job.created_at);

  const replacements: Record<string, string> = {
    "{{customer_name}}": job.customer_name,
    "{{job_id}}": job.id,
    "{{seal_code}}": job.seal_code || job.id,
    "{{device_model}}": job.device_model,
    "{{problem}}": job.problem,
    "{{status}}": JOB_STATUS_SHORT_LABELS[job.status] || job.status,
    "{{delivered_date}}": dateLabel,
    "{{service_charge}}": formatBDT(job.service_charge),
    "{{paid_amount}}": formatBDT(job.paid_amount),
    "{{due_amount}}": formatBDT(job.due_amount),
    "{{warranty_days}}": warrantyLabel,
    "{{warranty_condition}}":
      job.warranty_condition || settings.default_warranty_condition,
    "{{shop_name}}": settings.shop_name,
    "{{shop_location}}": settings.shop_location,
    "{{shop_map_url}}": settings.shop_map_url || DEFAULT_SHOP_MAP_URL,
    "{{shop_phone}}": settings.shop_phone || "",
  };

  let result = source;
  for (const [token, value] of Object.entries(replacements)) {
    result = result.split(token).join(value);
  }
  return result;
}

export function buildReceiptWhatsAppUrl(
  job: RepairJob,
  settings: ShopSettings
): string {
  const message = renderWhatsAppTemplate(
    settings.whatsapp_receipt_template,
    job,
    settings
  );
  const intlPhone = formatWhatsAppPhoneBD(job.customer_phone);
  const base = intlPhone ? `https://wa.me/${intlPhone}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function buildSealQrPayload(
  job: RepairJob,
  settings: ShopSettings
): string {
  const dateStr = job.delivered_at
    ? toShopDateKey(job.delivered_at)
    : toShopDateKey(job.created_at);
  return [
    settings.shop_name,
    job.id,
    `SEAL:${job.seal_code || job.id}`,
    job.device_model,
    `DT:${dateStr}`,
    `W:${job.warranty_days}D`,
  ].join("|");
}

function hashString(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Generates a deterministic 21x21 offline 2D seal matrix (with standard 3-corner
 * finder patterns) for thermal repair stickers without any external API calls.
 */
export function generateSealMatrix(payload: string, size = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const placeFinder = (rowOffset: number, colOffset: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = rowOffset + r;
        const cc = colOffset + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rr][cc] = inOuter && (onBorder || inCenter);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing lines
  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic payload bits
  let state = hashString(payload, 2166136261);
  let bitIdx = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c]) continue;
      if (bitIdx % 32 === 0) {
        state = hashString(`${payload}:${bitIdx}`, state ^ 0x9e3779b9);
      }
      grid[r][c] = ((state >>> (bitIdx % 32)) & 1) === 1;
      bitIdx += 1;
    }
  }

  return grid;
}

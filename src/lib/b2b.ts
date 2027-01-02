import { formatBDT, toShopDateKey } from "./format";
import { extractAsciiDigits, normalizeSearchText } from "./textNormalize";
import { RepairJob, ShopSettings } from "./types";

export interface B2BPartnerSummary {
  key: string;
  shopName: string;
  phone: string;
  totalJobs: number;
  activeJobs: number;
  deliveredJobs: number;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  netProfit: number;
  lastJobAt: string;
  jobs: RepairJob[];
}

export interface B2BOverview {
  totalPartners: number;
  partnersWithDue: number;
  totalB2BJobs: number;
  totalB2BBilled: number;
  totalB2BPaid: number;
  totalB2BDue: number;
  partners: B2BPartnerSummary[];
}

export type B2BPartnerSortKey =
  | "due_desc"
  | "recent_desc"
  | "billed_desc"
  | "jobs_desc"
  | "name_asc";

export interface B2BPartnerFilterOptions {
  query?: string;
  onlyDue?: boolean;
  sortBy?: B2BPartnerSortKey;
}

export function normalizePartnerKey(phone: string, name: string): string {
  const digits = extractAsciiDigits(phone);
  if (digits.length >= 11 && digits.startsWith("880")) {
    return digits.slice(2);
  }
  if (digits.length >= 4) {
    return digits;
  }
  return `name:${normalizeSearchText(name || "unknown")}`;
}

export function formatWhatsAppPhoneBD(phone: string): string {
  const digits = extractAsciiDigits(phone);
  if (!digits) return "";
  if (digits.startsWith("880") && digits.length >= 13) return digits;
  if (digits.startsWith("01") && digits.length === 11) return `88${digits}`;
  if (digits.startsWith("1") && digits.length === 10) return `880${digits}`;
  return digits;
}

export function getAvailableB2BMonths(jobs: RepairJob[]): string[] {
  const months = new Set<string>();
  for (const job of jobs) {
    if (job.customer_type !== "B2B") continue;
    const key = toShopDateKey(job.created_at).slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(key)) {
      months.add(key);
    }
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

export function computeB2BLedger(
  jobs: RepairJob[],
  monthFilter: string | "ALL" = "ALL"
): B2BOverview {
  const b2bJobs = jobs.filter((job) => {
    if (job.customer_type !== "B2B") return false;
    if (monthFilter !== "ALL") {
      return toShopDateKey(job.created_at).startsWith(monthFilter);
    }
    return true;
  });

  const groups = new Map<string, RepairJob[]>();
  for (const job of b2bJobs) {
    const key = normalizePartnerKey(job.customer_phone, job.customer_name);
    const list = groups.get(key) || [];
    list.push(job);
    groups.set(key, list);
  }

  const partners: B2BPartnerSummary[] = [];
  let totalB2BBilled = 0;
  let totalB2BPaid = 0;
  let totalB2BDue = 0;
  let partnersWithDue = 0;

  for (const [key, partnerJobs] of groups.entries()) {
    const sorted = [...partnerJobs].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
    const latest = sorted[0];

    let activeJobs = 0;
    let deliveredJobs = 0;
    let totalBilled = 0;
    let totalPaid = 0;
    let totalDue = 0;
    let netProfit = 0;

    for (const j of sorted) {
      if (j.status === "Pending" || j.status === "Working" || j.status === "Ready") {
        activeJobs += 1;
      } else if (j.status === "Delivered") {
        deliveredJobs += 1;
      }
      totalBilled += Number(j.service_charge) || 0;
      totalPaid += Number(j.paid_amount) || 0;
      totalDue += Number(j.due_amount) || 0;
      netProfit += Number(j.net_profit) || 0;
    }

    totalB2BBilled += totalBilled;
    totalB2BPaid += totalPaid;
    totalB2BDue += totalDue;
    if (totalDue > 0) partnersWithDue += 1;

    partners.push({
      key,
      shopName: latest.customer_name,
      phone: latest.customer_phone,
      totalJobs: sorted.length,
      activeJobs,
      deliveredJobs,
      totalBilled,
      totalPaid,
      totalDue,
      netProfit,
      lastJobAt: latest.created_at,
      jobs: sorted,
    });
  }

  partners.sort(
    (a, b) =>
      b.totalDue - a.totalDue ||
      b.lastJobAt.localeCompare(a.lastJobAt) ||
      a.shopName.localeCompare(b.shopName)
  );

  return {
    totalPartners: partners.length,
    partnersWithDue,
    totalB2BJobs: b2bJobs.length,
    totalB2BBilled,
    totalB2BPaid,
    totalB2BDue,
    partners,
  };
}

export function filterAndSortB2BPartners(
  partners: B2BPartnerSummary[],
  options: B2BPartnerFilterOptions = {}
): B2BPartnerSummary[] {
  const q = normalizeSearchText(options.query);
  const qDigits = extractAsciiDigits(options.query);
  const onlyDue = Boolean(options.onlyDue);
  const sortBy: B2BPartnerSortKey = options.sortBy ?? "due_desc";

  const filtered = partners.filter((p) => {
    if (onlyDue && p.totalDue <= 0) return false;
    if (!q) return true;

    if (normalizeSearchText(p.shopName).includes(q)) return true;
    if (normalizeSearchText(p.phone).includes(q)) return true;
    if (qDigits.length >= 2 && extractAsciiDigits(p.phone).includes(qDigits)) {
      return true;
    }

    return p.jobs.some(
      (j) =>
        normalizeSearchText(j.id).includes(q) ||
        normalizeSearchText(j.seal_code).includes(q) ||
        normalizeSearchText(j.device_model).includes(q) ||
        normalizeSearchText(j.problem).includes(q) ||
        (qDigits.length >= 3 && extractAsciiDigits(j.imei).includes(qDigits))
    );
  });

  return filtered.sort((a, b) => {
    switch (sortBy) {
      case "recent_desc":
        return (
          b.lastJobAt.localeCompare(a.lastJobAt) ||
          b.totalDue - a.totalDue ||
          a.shopName.localeCompare(b.shopName, "bn")
        );
      case "billed_desc":
        return (
          b.totalBilled - a.totalBilled ||
          b.totalDue - a.totalDue ||
          a.shopName.localeCompare(b.shopName, "bn")
        );
      case "jobs_desc":
        return (
          b.totalJobs - a.totalJobs ||
          b.totalDue - a.totalDue ||
          a.shopName.localeCompare(b.shopName, "bn")
        );
      case "name_asc":
        return (
          a.shopName.localeCompare(b.shopName, "bn") ||
          b.totalDue - a.totalDue
        );
      case "due_desc":
      default:
        return (
          b.totalDue - a.totalDue ||
          b.lastJobAt.localeCompare(a.lastJobAt) ||
          a.shopName.localeCompare(b.shopName, "bn")
        );
    }
  });
}

export function buildB2BWhatsAppReminderText(
  partner: B2BPartnerSummary,
  settings: ShopSettings,
  monthLabel?: string
): string {
  const periodLine =
    monthLabel && monthLabel !== "ALL"
      ? `সময়কাল: ${monthLabel}`
      : "সময়কাল: সম্পূর্ণ হিসাব";

  const dueJobs = partner.jobs.filter((j) => j.due_amount > 0);
  const jobLines = dueJobs
    .slice(0, 8)
    .map(
      (j) =>
        `• ${j.id} | ${j.device_model} (${j.problem}) — বাকি ${formatBDT(j.due_amount)}`
    );

  if (dueJobs.length > 8) {
    jobLines.push(`• ...এবং আরও ${dueJobs.length - 8}টি জব`);
  }

  const lines = [
    `আসসালামু আলাইকুম ${partner.shopName},`,
    `${settings.shop_name} (${settings.shop_location}) থেকে আপনার B2B রিপেয়ার হিসাবের বিবরণী:`,
    periodLine,
    `মোট জব: ${partner.totalJobs}টি`,
    `মোট বিল: ${formatBDT(partner.totalBilled)}`,
    `মোট জমা: ${formatBDT(partner.totalPaid)}`,
    `বর্তমান বকেয়া: ${formatBDT(partner.totalDue)}`,
  ];

  if (jobLines.length > 0) {
    lines.push("", "বকেয়া জবসমূহ:", ...jobLines);
  }

  lines.push(
    "",
    `সুবিধামতো বকেয়া পরিশোধের অনুরোধ রইল। ধন্যবাদ — ${settings.shop_name}${
      settings.shop_phone ? ` (${settings.shop_phone})` : ""
    }`
  );

  return lines.join("\n");
}

export function buildB2BWhatsAppUrl(
  partner: B2BPartnerSummary,
  settings: ShopSettings,
  monthLabel?: string
): string {
  const text = buildB2BWhatsAppReminderText(partner, settings, monthLabel);
  const intlPhone = formatWhatsAppPhoneBD(partner.phone);
  const base = intlPhone ? `https://wa.me/${intlPhone}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

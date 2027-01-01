import { extractAsciiDigits } from "./textNormalize";
import { normalizeBdPhoneForWa } from "./dueAging";
import { toShopDateKey } from "./format";
import { CustomerType, RepairJob, ShopSettings } from "./types";
import { evaluateWarranty } from "./warranty";

export type CustomerSortKey = "spent" | "visits" | "due" | "recent";

export interface CustomerDirectoryEntry {
  key: string;
  customer_name: string;
  customer_phone: string;
  customer_type: CustomerType;
  totalJobs: number;
  deliveredJobs: number;
  returnedJobs: number;
  totalSpent: number;
  totalNetProfit: number;
  totalDue: number;
  activeWarrantyCount: number;
  isRepeat: boolean;
  devices: string[];
  lastVisitDateKey: string;
  lastVisitIso: string;
  jobs: RepairJob[];
}

export interface CustomerDirectorySummary {
  totalCustomers: number;
  repeatCustomers: number;
  repeatRatePct: number;
  totalLifetimeRevenue: number;
  totalOutstandingDue: number;
  b2bCount: number;
  retailCount: number;
  entries: CustomerDirectoryEntry[];
}

export function computeCustomerDirectory(
  jobs: RepairJob[],
  sortBy: CustomerSortKey = "spent"
): CustomerDirectorySummary {
  const map = new Map<string, CustomerDirectoryEntry>();

  for (const job of jobs) {
    const digits = extractAsciiDigits(job.customer_phone);
    const key =
      digits.length >= 6
        ? `phone:${digits.slice(-10)}`
        : `name:${(job.customer_name || "unknown").trim().toLowerCase()}`;

    const isReturned = job.status === "Returned";
    const spent = isReturned ? 0 : Math.max(0, Number(job.service_charge || 0));
    const profit = isReturned ? 0 : Number(job.net_profit || 0);
    const due = isReturned ? 0 : Math.max(0, Number(job.due_amount || 0));
    const warrantyActive = evaluateWarranty(job).state === "valid" ? 1 : 0;
    const visitDateKey = toShopDateKey(job.created_at);

    const existing = map.get(key);
    if (existing) {
      existing.totalJobs += 1;
      if (job.status === "Delivered") existing.deliveredJobs += 1;
      if (isReturned) existing.returnedJobs += 1;
      existing.totalSpent += spent;
      existing.totalNetProfit += profit;
      existing.totalDue += due;
      existing.activeWarrantyCount += warrantyActive;
      existing.isRepeat = existing.totalJobs >= 2;
      if (job.customer_type === "B2B") {
        existing.customer_type = "B2B";
      }
      if (
        job.device_model &&
        !existing.devices.includes(job.device_model.trim())
      ) {
        existing.devices.push(job.device_model.trim());
      }
      if (job.created_at > existing.lastVisitIso) {
        existing.lastVisitIso = job.created_at;
        existing.lastVisitDateKey = visitDateKey;
        if (job.customer_name) existing.customer_name = job.customer_name;
        if (job.customer_phone) existing.customer_phone = job.customer_phone;
      }
      existing.jobs.push(job);
    } else {
      map.set(key, {
        key,
        customer_name: job.customer_name || "অজানা কাস্টমার",
        customer_phone: job.customer_phone || "",
        customer_type: job.customer_type,
        totalJobs: 1,
        deliveredJobs: job.status === "Delivered" ? 1 : 0,
        returnedJobs: isReturned ? 1 : 0,
        totalSpent: spent,
        totalNetProfit: profit,
        totalDue: due,
        activeWarrantyCount: warrantyActive,
        isRepeat: false,
        devices: job.device_model ? [job.device_model.trim()] : [],
        lastVisitDateKey: visitDateKey,
        lastVisitIso: job.created_at,
        jobs: [job],
      });
    }
  }

  const entries = Array.from(map.values()).map((entry) => ({
    ...entry,
    jobs: [...entry.jobs].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    ),
  }));

  entries.sort((a, b) => {
    if (sortBy === "visits") {
      if (b.totalJobs !== a.totalJobs) return b.totalJobs - a.totalJobs;
      return b.totalSpent - a.totalSpent;
    }
    if (sortBy === "due") {
      if (b.totalDue !== a.totalDue) return b.totalDue - a.totalDue;
      return b.totalSpent - a.totalSpent;
    }
    if (sortBy === "recent") {
      return b.lastVisitIso.localeCompare(a.lastVisitIso);
    }
    // default: "spent"
    if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent;
    return b.totalJobs - a.totalJobs;
  });

  const totalCustomers = entries.length;
  const repeatCustomers = entries.filter((e) => e.isRepeat).length;
  const repeatRatePct =
    totalCustomers > 0
      ? Math.round((repeatCustomers / totalCustomers) * 1000) / 10
      : 0;
  const totalLifetimeRevenue = entries.reduce((sum, e) => sum + e.totalSpent, 0);
  const totalOutstandingDue = entries.reduce((sum, e) => sum + e.totalDue, 0);
  const b2bCount = entries.filter((e) => e.customer_type === "B2B").length;
  const retailCount = totalCustomers - b2bCount;

  return {
    totalCustomers,
    repeatCustomers,
    repeatRatePct,
    totalLifetimeRevenue,
    totalOutstandingDue,
    b2bCount,
    retailCount,
    entries,
  };
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCustomerDirectoryCsv(
  entries: CustomerDirectoryEntry[]
): string {
  const header = [
    "Customer Name",
    "Phone",
    "Type",
    "Total Jobs",
    "Delivered Jobs",
    "Total Spent (BDT)",
    "Net Profit (BDT)",
    "Outstanding Due (BDT)",
    "Active Warranties",
    "Last Visit",
    "Devices",
  ];

  const rows = entries.map((e) =>
    [
      e.customer_name,
      e.customer_phone,
      e.customer_type,
      e.totalJobs,
      e.deliveredJobs,
      e.totalSpent,
      e.totalNetProfit,
      e.totalDue,
      e.activeWarrantyCount,
      e.lastVisitDateKey,
      e.devices.join(" | "),
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${header.join(",")}\n${rows.join("\n")}`;
}

export function buildCustomerGreetingWhatsAppUrl(
  entry: CustomerDirectoryEntry,
  settings: Pick<ShopSettings, "shop_name" | "shop_location" | "shop_phone">
): string | null {
  const waPhone = normalizeBdPhoneForWa(entry.customer_phone);
  if (!waPhone) return null;

  const message = `আসসালামু আলাইকুম ${entry.customer_name},
${settings.shop_name} (${settings.shop_location}) থেকে শুভেচ্ছা। আপনার ফোনটি এখন কেমন চলছে? যেকোনো সার্ভিস বা সাপোর্টের প্রয়োজনে আমাদের সাথে যোগাযোগ করুন: ${settings.shop_phone}। ধন্যবাদ।`;

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

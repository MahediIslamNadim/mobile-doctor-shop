import { extractAsciiDigits, normalizeSearchText } from "./textNormalize";
import { JobEvent, RepairJob } from "./types";

export type WarrantyState =
  | "active"
  | "expiring_soon"
  | "expired"
  | "pending_delivery"
  | "no_warranty";

export type WarrantyFilterTab =
  | "all"
  | "active"
  | "expiring_soon"
  | "expired"
  | "pending"
  | "claimed";

export interface WarrantyRegisterItem {
  job: RepairJob;
  sealCode: string;
  state: WarrantyState;
  daysRemaining: number | null;
  expiresAt: string | null;
  claimCount: number;
  lastClaimNote: string;
  lastClaimAt: string | null;
}

export interface WarrantyRegisterSummary {
  totalTracked: number;
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  pendingCount: number;
  claimedJobsCount: number;
  totalClaimsCount: number;
  items: WarrantyRegisterItem[];
}

export interface QuickWarrantyChip {
  label: string;
  value: string;
  kind: "seal" | "phone" | "job_id" | "imei";
}

const MS_PER_DAY = 86_400_000;

function resolveExpiryIso(job: RepairJob): string | null {
  if (job.warranty_days <= 0) return null;
  if (job.warranty_expires_at) return job.warranty_expires_at;
  if (job.status === "Delivered" && job.delivered_at) {
    const deliveredMs = Date.parse(job.delivered_at);
    if (!Number.isNaN(deliveredMs)) {
      return new Date(deliveredMs + job.warranty_days * MS_PER_DAY).toISOString();
    }
  }
  return null;
}

function stateRank(state: WarrantyState): number {
  switch (state) {
    case "expiring_soon":
      return 0;
    case "active":
      return 1;
    case "pending_delivery":
      return 2;
    case "expired":
      return 3;
    default:
      return 4;
  }
}

export function buildWarrantyRegister(
  jobs: RepairJob[],
  jobEvents: Record<string, JobEvent[]> = {},
  nowMs: number = Date.now(),
  expiringThresholdDays: number = 7
): WarrantyRegisterSummary {
  const items: WarrantyRegisterItem[] = [];

  let activeCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let pendingCount = 0;
  let claimedJobsCount = 0;
  let totalClaimsCount = 0;

  for (const job of jobs) {
    if (job.status === "Returned") continue;
    if (!job.warranty_days || job.warranty_days <= 0) continue;

    const events = jobEvents[job.id] || [];
    const claimEvents = events.filter((e) => e.type === "warranty_claim");
    const claimCount = claimEvents.length;
    const lastClaim =
      claimCount > 0 ? claimEvents[claimEvents.length - 1] : null;

    if (claimCount > 0) {
      claimedJobsCount += 1;
      totalClaimsCount += claimCount;
    }

    const expiresAt = resolveExpiryIso(job);
    let state: WarrantyState = "pending_delivery";
    let daysRemaining: number | null = null;

    if (expiresAt) {
      const expMs = Date.parse(expiresAt);
      if (!Number.isNaN(expMs)) {
        const diffDays = Math.ceil((expMs - nowMs) / MS_PER_DAY);
        daysRemaining = diffDays;
        if (diffDays < 0) {
          state = "expired";
          expiredCount += 1;
        } else if (diffDays <= expiringThresholdDays) {
          state = "expiring_soon";
          expiringSoonCount += 1;
          activeCount += 1;
        } else {
          state = "active";
          activeCount += 1;
        }
      } else {
        pendingCount += 1;
      }
    } else {
      pendingCount += 1;
    }

    items.push({
      job,
      sealCode: (job.seal_code || job.id).trim(),
      state,
      daysRemaining,
      expiresAt,
      claimCount,
      lastClaimNote: lastClaim?.note || "",
      lastClaimAt: lastClaim?.created_at || null,
    });
  }

  items.sort((a, b) => {
    const rankDiff = stateRank(a.state) - stateRank(b.state);
    if (rankDiff !== 0) return rankDiff;

    if (a.state === "expired" && b.state === "expired") {
      // Most recently expired first (least negative daysRemaining)
      return (b.daysRemaining ?? -99999) - (a.daysRemaining ?? -99999);
    }
    if (a.daysRemaining !== null && b.daysRemaining !== null) {
      return a.daysRemaining - b.daysRemaining;
    }
    return Date.parse(b.job.created_at) - Date.parse(a.job.created_at);
  });

  return {
    totalTracked: items.length,
    activeCount,
    expiringSoonCount,
    expiredCount,
    pendingCount,
    claimedJobsCount,
    totalClaimsCount,
    items,
  };
}

export function filterWarrantyRegister(
  items: WarrantyRegisterItem[],
  query: string,
  filter: WarrantyFilterTab = "all"
): WarrantyRegisterItem[] {
  const q = normalizeSearchText(query);

  return items.filter((item) => {
    if (filter === "active") {
      if (item.state !== "active" && item.state !== "expiring_soon") {
        return false;
      }
    } else if (filter === "expiring_soon") {
      if (item.state !== "expiring_soon") return false;
    } else if (filter === "expired") {
      if (item.state !== "expired") return false;
    } else if (filter === "pending") {
      if (item.state !== "pending_delivery") return false;
    } else if (filter === "claimed") {
      if (item.claimCount <= 0) return false;
    }

    if (!q) return true;

    const hay = normalizeSearchText([
      item.sealCode,
      item.job.id,
      item.job.customer_name,
      item.job.customer_phone,
      item.job.device_model,
      item.job.imei || "",
      item.job.problem || "",
    ]
      .join(" "));

    return hay.includes(q);
  });
}

/**
 * Builds up to `maxChips` real-data quick lookup chips from live shop records
 * (Seal Code, last-4 phone digits, expired Job ID, pending Job ID, and IMEI)
 * so the quick-lookup bar always reflects actual VPS jobs rather than hardcoded demo IDs.
 */
export function buildQuickWarrantyChips(
  items: WarrantyRegisterItem[],
  jobs: RepairJob[],
  maxChips: number = 5
): QuickWarrantyChip[] {
  const chips: QuickWarrantyChip[] = [];
  const seenValues = new Set<string>();

  const pushUnique = (chip: QuickWarrantyChip) => {
    if (chips.length >= maxChips) return;
    const key = normalizeSearchText(chip.value);
    if (!key || seenValues.has(key)) return;
    seenValues.add(key);
    chips.push(chip);
  };

  // 1. Seal code from most urgent active/expiring warranty
  const activeSeal = items.find(
    (i) => (i.state === "expiring_soon" || i.state === "active") && i.sealCode
  );
  if (activeSeal) {
    pushUnique({
      label: `${activeSeal.sealCode} (সিল কোড)`,
      value: activeSeal.sealCode,
      kind: "seal",
    });
  }

  // 2. Last 4 phone digits from most recent job with a valid phone
  const phoneJob = jobs.find((j) => extractAsciiDigits(j.customer_phone).length >= 4);
  if (phoneJob) {
    const last4 = extractAsciiDigits(phoneJob.customer_phone).slice(-4);
    pushUnique({
      label: `${last4} (শেষ ৪ ডিজিট)`,
      value: last4,
      kind: "phone",
    });
  }

  // 3. Most recently expired warranty Job ID
  const expiredItem = items.find((i) => i.state === "expired");
  if (expiredItem) {
    pushUnique({
      label: `${expiredItem.job.id} (মেয়াদ শেষ)`,
      value: expiredItem.job.id,
      kind: "job_id",
    });
  }

  // 4. Pending-delivery warranty Job ID
  const pendingItem = items.find((i) => i.state === "pending_delivery");
  if (pendingItem) {
    pushUnique({
      label: `${pendingItem.job.id} (ডেলিভারি বাকি)`,
      value: pendingItem.job.id,
      kind: "job_id",
    });
  }

  // 5. Real IMEI from any job that has one recorded
  const imeiJob = jobs.find((j) => extractAsciiDigits(j.imei).length >= 14);
  if (imeiJob && imeiJob.imei) {
    const cleanImei = imeiJob.imei.trim();
    pushUnique({
      label: `${cleanImei} (IMEI)`,
      value: cleanImei,
      kind: "imei",
    });
  }

  return chips;
}

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportWarrantyRegisterCsv(items: WarrantyRegisterItem[]): string {
  const headers = [
    "Job ID",
    "Seal Code",
    "Customer Name",
    "Phone",
    "Device Model",
    "IMEI",
    "Warranty Days",
    "Status",
    "Days Remaining",
    "Expires At",
    "Warranty Claims",
    "Warranty Condition",
  ];

  const rows = items.map((item) => [
    item.job.id,
    item.sealCode,
    item.job.customer_name,
    item.job.customer_phone,
    item.job.device_model,
    item.job.imei || "",
    item.job.warranty_days,
    item.state,
    item.daysRemaining === null ? "" : item.daysRemaining,
    item.expiresAt ? item.expiresAt.slice(0, 10) : "",
    item.claimCount,
    item.job.warranty_condition || "",
  ]);

  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(","));
  return `\uFEFF${lines.join("\n")}`;
}

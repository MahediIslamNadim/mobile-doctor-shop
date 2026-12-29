import { formatBDT, todayDateKey, toShopDateKey } from "./format";
import { CustomerType, RepairJob, ShopSettings } from "./types";

export type DueAgingBucketKey = "0-7" | "8-15" | "16-30" | "30+";

export interface DueAgingBucketMeta {
  key: DueAgingBucketKey;
  label: string;
  shortLabel: string;
  minDays: number;
  maxDays: number | null;
}

export const DUE_AGING_BUCKETS: DueAgingBucketMeta[] = [
  { key: "0-7", label: "০–৭ দিন (টাটকা বাকি)", shortLabel: "০–৭ দিন", minDays: 0, maxDays: 7 },
  { key: "8-15", label: "৮–১৫ দিন (ফলো-আপ)", shortLabel: "৮–১৫ দিন", minDays: 8, maxDays: 15 },
  { key: "16-30", label: "১৬–৩০ দিন (মেয়াদোত্তীর্ণ)", shortLabel: "১৬–৩০ দিন", minDays: 16, maxDays: 30 },
  { key: "30+", label: "৩০+ দিন (ঝুঁকিপূর্ণ)", shortLabel: "৩০+ দিন", minDays: 31, maxDays: null },
];

export interface DueJobItem {
  job: RepairJob;
  dateKey: string;
  ageDays: number;
  bucket: DueAgingBucketKey;
}

export interface DueCustomerGroup {
  key: string;
  customer_name: string;
  customer_phone: string;
  customer_type: CustomerType;
  totalDue: number;
  oldestDateKey: string;
  maxAgeDays: number;
  highestBucket: DueAgingBucketKey;
  jobs: DueJobItem[];
}

export interface DueBucketSummary {
  key: DueAgingBucketKey;
  label: string;
  shortLabel: string;
  jobCount: number;
  totalDue: number;
}

export interface DueAgingReport {
  referenceDateKey: string;
  totalDue: number;
  totalDueJobs: number;
  totalDueCustomers: number;
  criticalCount: number;
  criticalDue: number;
  buckets: DueBucketSummary[];
  groups: DueCustomerGroup[];
}

function parseDateKeyUtc(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return Date.now();
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return Date.UTC(year, month, day);
}

export function diffDaysFromDateKeys(olderDateKey: string, referenceDateKey: string): number {
  const diffMs = parseDateKeyUtc(referenceDateKey) - parseDateKeyUtc(olderDateKey);
  const days = Math.floor(diffMs / 86_400_000);
  return Math.max(0, days);
}

export function classifyDueBucket(ageDays: number): DueAgingBucketKey {
  if (ageDays <= 7) return "0-7";
  if (ageDays <= 15) return "8-15";
  if (ageDays <= 30) return "16-30";
  return "30+";
}

export function computeDueAgingReport(
  jobs: RepairJob[],
  referenceDateKey: string = todayDateKey()
): DueAgingReport {
  const bucketTotals: Record<DueAgingBucketKey, { jobCount: number; totalDue: number }> = {
    "0-7": { jobCount: 0, totalDue: 0 },
    "8-15": { jobCount: 0, totalDue: 0 },
    "16-30": { jobCount: 0, totalDue: 0 },
    "30+": { jobCount: 0, totalDue: 0 },
  };

  const groupMap = new Map<string, DueCustomerGroup>();
  let totalDue = 0;
  let totalDueJobs = 0;

  for (const job of jobs) {
    if (job.status === "Returned") continue;
    const due = Number(job.due_amount || 0);
    if (due <= 0) continue;

    const anchorIso = job.delivered_at || job.created_at;
    const dateKey = toShopDateKey(anchorIso);
    const ageDays = diffDaysFromDateKeys(dateKey, referenceDateKey);
    const bucket = classifyDueBucket(ageDays);

    bucketTotals[bucket].jobCount += 1;
    bucketTotals[bucket].totalDue += due;
    totalDue += due;
    totalDueJobs += 1;

    const normalizedPhone = (job.customer_phone || "").replace(/\D+/g, "");
    const groupKey = normalizedPhone || `name:${(job.customer_name || "unknown").trim().toLowerCase()}`;

    const item: DueJobItem = { job, dateKey, ageDays, bucket };
    const existing = groupMap.get(groupKey);
    if (existing) {
      existing.totalDue += due;
      existing.jobs.push(item);
      if (ageDays > existing.maxAgeDays) {
        existing.maxAgeDays = ageDays;
        existing.oldestDateKey = dateKey;
        existing.highestBucket = bucket;
      }
      if (job.customer_type === "B2B") {
        existing.customer_type = "B2B";
      }
    } else {
      groupMap.set(groupKey, {
        key: groupKey,
        customer_name: job.customer_name || "অজানা কাস্টমার",
        customer_phone: job.customer_phone || "",
        customer_type: job.customer_type,
        totalDue: due,
        oldestDateKey: dateKey,
        maxAgeDays: ageDays,
        highestBucket: bucket,
        jobs: [item],
      });
    }
  }

  const groups = Array.from(groupMap.values())
    .map((group) => ({
      ...group,
      jobs: [...group.jobs].sort((a, b) => b.ageDays - a.ageDays),
    }))
    .sort((a, b) => {
      if (b.maxAgeDays !== a.maxAgeDays) return b.maxAgeDays - a.maxAgeDays;
      return b.totalDue - a.totalDue;
    });

  const buckets: DueBucketSummary[] = DUE_AGING_BUCKETS.map((meta) => ({
    key: meta.key,
    label: meta.label,
    shortLabel: meta.shortLabel,
    jobCount: bucketTotals[meta.key].jobCount,
    totalDue: bucketTotals[meta.key].totalDue,
  }));

  return {
    referenceDateKey,
    totalDue,
    totalDueJobs,
    totalDueCustomers: groups.length,
    criticalCount: bucketTotals["30+"].jobCount,
    criticalDue: bucketTotals["30+"].totalDue,
    buckets,
    groups,
  };
}

export function normalizeBdPhoneForWa(phone: string): string | null {
  const digits = (phone || "").replace(/\D+/g, "");
  if (digits.length < 10) return null;
  if (digits.startsWith("880") && digits.length >= 13) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `88${digits}`;
  if (digits.startsWith("1") && digits.length === 10) return `880${digits}`;
  return digits;
}

export function buildCustomerTotalDueWhatsAppUrl(
  group: DueCustomerGroup,
  settings: Pick<ShopSettings, "shop_name" | "shop_location" | "shop_phone">
): string | null {
  const waPhone = normalizeBdPhoneForWa(group.customer_phone);
  if (!waPhone) return null;

  const jobLines = group.jobs
    .slice(0, 8)
    .map(
      (item) =>
        `• ${item.job.id} (${item.job.device_model}) — বাকি ${formatBDT(item.job.due_amount)} [${item.dateKey}]`
    )
    .join("\n");

  const extraLine =
    group.jobs.length > 8
      ? `\n• আরও ${group.jobs.length - 8}টি জব বকেয়া রয়েছে`
      : "";

  const message = `আসসালামু আলাইকুম ${group.customer_name},
${settings.shop_name} (${settings.shop_location}) থেকে বিনীত স্মরণিকা:
আপনার মোট বকেয়া: ${formatBDT(group.totalDue)} (${group.jobs.length}টি জব)

${jobLines}${extraLine}

সুবিধামতো বকেয়া পরিশোধ করার জন্য অনুরোধ রইল। কোনো প্রশ্ন থাকলে যোগাযোগ করুন: ${settings.shop_phone}।
ধন্যবাদ — ${settings.shop_name}`;

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

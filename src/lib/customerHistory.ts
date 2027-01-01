import { extractAsciiDigits } from "./textNormalize";
import { CustomerType, RepairJob } from "./types";

export interface ActiveWarrantyAlert {
  job: RepairJob;
  remainingDays: number;
  expiresAtIso: string;
}

export interface CustomerHistoryResult {
  matchedJobs: RepairJob[];
  latestCustomerName: string;
  latestCustomerType: CustomerType;
  totalJobs: number;
  totalSpent: number;
  totalPaid: number;
  totalDue: number;
  activeWarranties: ActiveWarrantyAlert[];
  repeatDeviceJobs: RepairJob[];
  repeatWarrantyAlerts: ActiveWarrantyAlert[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function normalizePhoneDigits(phone: string): string {
  const digits = extractAsciiDigits(phone);
  if (digits.length >= 11 && digits.startsWith("880")) {
    return digits.slice(2);
  }
  return digits;
}

export function getActiveWarrantyAlert(
  job: RepairJob,
  now: Date = new Date()
): ActiveWarrantyAlert | null {
  if (job.status !== "Delivered" || !job.warranty_days || job.warranty_days <= 0) {
    return null;
  }

  let expiryMs = Number.NaN;
  if (job.warranty_expires_at) {
    expiryMs = Date.parse(job.warranty_expires_at);
  } else if (job.delivered_at) {
    const deliveredMs = Date.parse(job.delivered_at);
    if (!Number.isNaN(deliveredMs)) {
      expiryMs = deliveredMs + job.warranty_days * MS_PER_DAY;
    }
  }

  if (Number.isNaN(expiryMs)) return null;
  const diffMs = expiryMs - now.getTime();
  if (diffMs <= 0) return null;

  return {
    job,
    remainingDays: Math.max(1, Math.ceil(diffMs / MS_PER_DAY)),
    expiresAtIso: new Date(expiryMs).toISOString(),
  };
}

function phonesMatch(queryDigits: string, jobDigits: string): boolean {
  if (!queryDigits || !jobDigits) return false;
  if (queryDigits === jobDigits) return true;
  if (queryDigits.length >= 6 && jobDigits.endsWith(queryDigits)) return true;
  if (jobDigits.length >= 6 && queryDigits.endsWith(jobDigits)) return true;
  if (queryDigits.length >= 4 && queryDigits.length < 6 && jobDigits.endsWith(queryDigits)) {
    return true;
  }
  return false;
}

function isSameDevice(
  job: RepairJob,
  deviceModelQuery: string,
  imeiQuery: string
): boolean {
  const cleanImei = (imeiQuery || "").replace(/\s+/g, "").toLowerCase();
  const jobImei = (job.imei || "").replace(/\s+/g, "").toLowerCase();
  if (cleanImei.length >= 6 && jobImei && jobImei === cleanImei) {
    return true;
  }

  const cleanModel = (deviceModelQuery || "").trim().toLowerCase();
  const jobModel = (job.device_model || "").trim().toLowerCase();
  if (cleanModel.length >= 3 && jobModel) {
    return jobModel.includes(cleanModel) || cleanModel.includes(jobModel);
  }

  return false;
}

export function lookupCustomerHistory(
  jobs: RepairJob[],
  phone: string,
  deviceModel: string = "",
  imei: string = "",
  excludeJobId?: string,
  now: Date = new Date()
): CustomerHistoryResult | null {
  const queryDigits = normalizePhoneDigits(phone);
  const cleanImei = (imei || "").replace(/\s+/g, "").toLowerCase();

  if (queryDigits.length < 4 && cleanImei.length < 6) {
    return null;
  }

  const matchedMap = new Map<string, RepairJob>();

  for (const job of jobs) {
    if (excludeJobId && job.id === excludeJobId) continue;

    const jobDigits = normalizePhoneDigits(job.customer_phone);
    const phoneHit = queryDigits.length >= 4 && phonesMatch(queryDigits, jobDigits);

    const jobImei = (job.imei || "").replace(/\s+/g, "").toLowerCase();
    const imeiHit = cleanImei.length >= 6 && jobImei.length >= 6 && jobImei === cleanImei;

    if (phoneHit || imeiHit) {
      matchedMap.set(job.id, job);
    }
  }

  if (matchedMap.size === 0) return null;

  const matchedJobs = Array.from(matchedMap.values()).sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );

  let totalSpent = 0;
  let totalPaid = 0;
  let totalDue = 0;
  const activeWarranties: ActiveWarrantyAlert[] = [];
  const repeatDeviceJobs: RepairJob[] = [];
  const repeatWarrantyAlerts: ActiveWarrantyAlert[] = [];

  for (const job of matchedJobs) {
    totalSpent += Number(job.service_charge) || 0;
    totalPaid += Number(job.paid_amount) || 0;
    totalDue += Number(job.due_amount) || 0;

    const warrantyAlert = getActiveWarrantyAlert(job, now);
    if (warrantyAlert) {
      activeWarranties.push(warrantyAlert);
    }

    if (isSameDevice(job, deviceModel, imei)) {
      repeatDeviceJobs.push(job);
      if (warrantyAlert) {
        repeatWarrantyAlerts.push(warrantyAlert);
      }
    }
  }

  const latest = matchedJobs[0];

  return {
    matchedJobs,
    latestCustomerName: latest.customer_name,
    latestCustomerType: latest.customer_type,
    totalJobs: matchedJobs.length,
    totalSpent,
    totalPaid,
    totalDue,
    activeWarranties,
    repeatDeviceJobs,
    repeatWarrantyAlerts,
  };
}

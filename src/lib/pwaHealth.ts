export interface HealthCheckPayload {
  status: "ok" | "degraded";
  app: "mobile-doctor-shop";
  dbReadable: boolean;
  dbWritable: boolean;
  uptimeSeconds: number;
  timestamp: string;
}

export type VpsHealthSeverity =
  | "healthy"
  | "permission_error"
  | "degraded"
  | "unreachable";

export interface VpsHealthSummary {
  severity: VpsHealthSeverity;
  badgeBn: string;
  headlineBn: string;
  remediationBn: string | null;
  fixCommand: string | null;
  uptimeLabelBn: string;
}

export const VPS_PERMISSION_FIX_CMD =
  "sudo bash /opt/mobile-doctor-shop/deploy/update-vps.sh";
export const VPS_DIAGNOSTICS_CMD =
  "sudo bash /opt/mobile-doctor-shop/deploy/check-vps.sh";

/**
 * Pure policy check mirrored by public/sw.js:
 * Never cache /api/* routes (to avoid leaking authenticated or stale ledger data).
 */
export function shouldCachePath(pathname: string): boolean {
  if (!pathname || typeof pathname !== "string") return false;
  if (pathname.startsWith("/api/")) return false;
  if (pathname === "/" || pathname === "/manifest.json" || pathname === "/favicon.svg") {
    return true;
  }
  return pathname.startsWith("/_next/static/");
}

export function buildHealthPayload(
  dbReadable: boolean,
  uptimeSeconds: number,
  nowIso: string = new Date().toISOString(),
  dbWritable: boolean = dbReadable
): HealthCheckPayload {
  const isHealthy = dbReadable && dbWritable;
  return {
    status: isHealthy ? "ok" : "degraded",
    app: "mobile-doctor-shop",
    dbReadable,
    dbWritable,
    uptimeSeconds: Math.max(0, Math.floor(uptimeSeconds)),
    timestamp: nowIso,
  };
}

/**
 * Formats server uptime in seconds into a compact, readable Bengali duration string.
 */
export function formatUptimeBn(uptimeSeconds: number): string {
  const safe = Number.isFinite(uptimeSeconds)
    ? Math.max(0, Math.floor(uptimeSeconds))
    : 0;
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (days > 0) {
    return `${days} দিন ${hours} ঘণ্টা ${minutes} মি.`;
  }
  if (hours > 0) {
    return `${hours} ঘণ্টা ${minutes} মি.`;
  }
  if (minutes > 0) {
    return `${minutes} মি. ${seconds} সে.`;
  }
  return `${seconds} সে.`;
}

/**
 * Summarizes /api/health probe results into actionable Bengali diagnostics for the Settings UI.
 */
export function summarizeHealthDiagnostics(
  payload: HealthCheckPayload | null,
  httpStatus: number | null,
  fetchError: string | null
): VpsHealthSummary {
  if (fetchError || !payload) {
    return {
      severity: "unreachable",
      badgeBn: "সার্ভার অপ্রাপ্য",
      headlineBn:
        fetchError ||
        "VPS সার্ভার /api/health এন্ডপয়েন্ট থেকে সাড়া পাওয়া যায়নি।",
      remediationBn:
        "ইন্টারনেট সংযোগ বা Ubuntu VPS-এ mobile-doctor সার্ভিস চালু আছে কি না যাচাই করুন।",
      fixCommand: VPS_DIAGNOSTICS_CMD,
      uptimeLabelBn: "—",
    };
  }

  const uptimeLabelBn = formatUptimeBn(payload.uptimeSeconds);

  if (payload.status === "ok" && payload.dbReadable && payload.dbWritable && httpStatus === 200) {
    return {
      severity: "healthy",
      badgeBn: "সচল (OK)",
      headlineBn:
        "VPS ডেটাবেজ রিড/রাইট পারমিশন এবং সার্ভার সম্পূর্ণ স্বাভাবিক আছে।",
      remediationBn: null,
      fixCommand: null,
      uptimeLabelBn,
    };
  }

  if (payload.dbReadable && !payload.dbWritable) {
    return {
      severity: "permission_error",
      badgeBn: "রাইট পারমিশন ত্রুটি (EACCES)",
      headlineBn:
        "ডেটাবেজ পড়া যাচ্ছে, কিন্তু ./data ফোল্ডারে রাইট পারমিশন (W_OK) নেই — নতুন জব বা বিল সেভ হতে বাধা আসতে পারে।",
      remediationBn:
        "VPS টার্মিনালে নিচের কমান্ডটি চালালে ফাইল মালিকানা (ownership) স্বয়ংক্রিয়ভাবে ঠিক হয়ে যাবে:",
      fixCommand: VPS_PERMISSION_FIX_CMD,
      uptimeLabelBn,
    };
  }

  return {
    severity: "degraded",
    badgeBn: `সতর্কতা (HTTP ${httpStatus ?? 503})`,
    headlineBn:
      "ডেটাবেজ ফাইল বা ./data ডিরেক্টরি অ্যাক্সেসে সমস্যা ধরা পড়েছে।",
    remediationBn:
      "VPS ডায়াগনস্টিক স্ক্রিপ্ট চালিয়ে ফাইল পারমিশন ও সার্ভিস লগ পরীক্ষা করুন:",
    fixCommand: VPS_DIAGNOSTICS_CMD,
    uptimeLabelBn,
  };
}

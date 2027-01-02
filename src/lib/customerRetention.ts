import { extractAsciiDigits } from "./textNormalize";
import { RepairJob } from "./types";

export type VisitCohortKey = "once" | "regular" | "vip";

export interface VisitCohortRow {
  key: VisitCohortKey;
  label: string;
  rangeLabel: string;
  customerCount: number;
  customerSharePct: number;
  jobCount: number;
  totalRevenue: number;
  totalProfit: number;
  revenueSharePct: number;
}

export interface TopRepeatCustomer {
  customerKey: string;
  name: string;
  phone: string;
  customerType: RepairJob["customer_type"];
  visitCount: number;
  totalRevenue: number;
  totalProfit: number;
  totalDue: number;
  lastVisitDate: string;
}

export interface CustomerRetentionReport {
  uniqueCustomerCount: number;
  repeatCustomerCount: number;
  repeatRatePct: number;
  avgVisitsPerCustomer: number;
  totalRevenue: number;
  repeatRevenue: number;
  repeatRevenueSharePct: number;
  repeatProfit: number;
  cohorts: VisitCohortRow[];
  topRepeatCustomers: TopRepeatCustomer[];
}

function normalizeCustomerKey(job: RepairJob): string {
  const digits = extractAsciiDigits(job.customer_phone);
  if (digits.length >= 7) {
    return `ph:${digits.slice(-10)}`;
  }
  const cleanName = (job.customer_name || "unknown")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return `nm:${cleanName}`;
}

export function computeCustomerRetentionReport(
  jobs: RepairJob[],
  topLimit = 5
): CustomerRetentionReport {
  const validJobs = jobs.filter((j) => j.status !== "Returned");

  const customerMap = new Map<
    string,
    {
      name: string;
      phone: string;
      customerType: RepairJob["customer_type"];
      visitCount: number;
      totalRevenue: number;
      totalProfit: number;
      totalDue: number;
      lastVisitDate: string;
    }
  >();

  for (const job of validJobs) {
    const key = normalizeCustomerKey(job);
    const charge = Math.max(0, Number(job.service_charge) || 0);
    const parts = Math.max(0, Number(job.parts_cost) || 0);
    const due = Math.max(0, Number(job.due_amount) || 0);
    const profit = charge - parts;
    const dateKey = (job.created_at || "").slice(0, 10);

    const existing = customerMap.get(key);
    if (!existing) {
      customerMap.set(key, {
        name: job.customer_name || "অজ্ঞাত কাস্টমার",
        phone: job.customer_phone || "",
        customerType: job.customer_type,
        visitCount: 1,
        totalRevenue: charge,
        totalProfit: profit,
        totalDue: due,
        lastVisitDate: dateKey,
      });
    } else {
      existing.visitCount += 1;
      existing.totalRevenue += charge;
      existing.totalProfit += profit;
      existing.totalDue += due;
      if (dateKey > existing.lastVisitDate) {
        existing.lastVisitDate = dateKey;
        if (job.customer_name) existing.name = job.customer_name;
        if (job.customer_phone) existing.phone = job.customer_phone;
      }
      if (job.customer_type === "B2B") {
        existing.customerType = "B2B";
      }
    }
  }

  const buckets: Record<
    VisitCohortKey,
    { customers: number; jobs: number; revenue: number; profit: number }
  > = {
    once: { customers: 0, jobs: 0, revenue: 0, profit: 0 },
    regular: { customers: 0, jobs: 0, revenue: 0, profit: 0 },
    vip: { customers: 0, jobs: 0, revenue: 0, profit: 0 },
  };

  let totalRevenue = 0;
  let repeatRevenue = 0;
  let repeatProfit = 0;
  let repeatCustomerCount = 0;
  let totalVisits = 0;

  const repeatList: TopRepeatCustomer[] = [];

  for (const [customerKey, c] of customerMap.entries()) {
    totalRevenue += c.totalRevenue;
    totalVisits += c.visitCount;

    let cohortKey: VisitCohortKey = "once";
    if (c.visitCount >= 4) {
      cohortKey = "vip";
    } else if (c.visitCount >= 2) {
      cohortKey = "regular";
    }

    buckets[cohortKey].customers += 1;
    buckets[cohortKey].jobs += c.visitCount;
    buckets[cohortKey].revenue += c.totalRevenue;
    buckets[cohortKey].profit += c.totalProfit;

    if (c.visitCount >= 2) {
      repeatCustomerCount += 1;
      repeatRevenue += c.totalRevenue;
      repeatProfit += c.totalProfit;
      repeatList.push({
        customerKey,
        name: c.name,
        phone: c.phone,
        customerType: c.customerType,
        visitCount: c.visitCount,
        totalRevenue: c.totalRevenue,
        totalProfit: c.totalProfit,
        totalDue: c.totalDue,
        lastVisitDate: c.lastVisitDate,
      });
    }
  }

  const uniqueCustomerCount = customerMap.size;
  const cohortMeta: Array<{
    key: VisitCohortKey;
    label: string;
    rangeLabel: string;
  }> = [
    { key: "once", label: "একবার আসা (নতুন)", rangeLabel: "১টি জব" },
    { key: "regular", label: "নিয়মিত রিপিট", rangeLabel: "২–৩টি জব" },
    { key: "vip", label: "VIP / লয়্যাল পার্টনার", rangeLabel: "৪+ জব" },
  ];

  const cohorts: VisitCohortRow[] = cohortMeta.map((meta) => {
    const b = buckets[meta.key];
    return {
      key: meta.key,
      label: meta.label,
      rangeLabel: meta.rangeLabel,
      customerCount: b.customers,
      customerSharePct:
        uniqueCustomerCount > 0
          ? Math.round((b.customers / uniqueCustomerCount) * 100)
          : 0,
      jobCount: b.jobs,
      totalRevenue: b.revenue,
      totalProfit: b.profit,
      revenueSharePct:
        totalRevenue > 0 ? Math.round((b.revenue / totalRevenue) * 100) : 0,
    };
  });

  repeatList.sort((a, b) => {
    if (b.totalRevenue !== a.totalRevenue) return b.totalRevenue - a.totalRevenue;
    return b.visitCount - a.visitCount;
  });

  return {
    uniqueCustomerCount,
    repeatCustomerCount,
    repeatRatePct:
      uniqueCustomerCount > 0
        ? Math.round((repeatCustomerCount / uniqueCustomerCount) * 100)
        : 0,
    avgVisitsPerCustomer:
      uniqueCustomerCount > 0
        ? Number((totalVisits / uniqueCustomerCount).toFixed(2))
        : 0,
    totalRevenue,
    repeatRevenue,
    repeatRevenueSharePct:
      totalRevenue > 0 ? Math.round((repeatRevenue / totalRevenue) * 100) : 0,
    repeatProfit,
    cohorts,
    topRepeatCustomers: repeatList.slice(0, topLimit),
  };
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCustomerRetentionCsv(
  report: CustomerRetentionReport
): string {
  const headers = [
    "Cohort",
    "Visits Range",
    "Customers",
    "Customer Share %",
    "Total Jobs",
    "Total Revenue (BDT)",
    "Net Profit (BDT)",
    "Revenue Share %",
  ];

  const rows = report.cohorts.map((c) =>
    [
      c.label,
      c.rangeLabel,
      c.customerCount,
      c.customerSharePct,
      c.jobCount,
      c.totalRevenue,
      c.totalProfit,
      c.revenueSharePct,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

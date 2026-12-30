import { CustomerType, JobStatus, RepairJob } from "./types";

export type BenchStage = "Pending" | "Working" | "Ready";

export const BENCH_STAGES: BenchStage[] = ["Pending", "Working", "Ready"];

export const BENCH_STAGE_TITLES: Record<BenchStage, string> = {
  Pending: "পেন্ডিং (Pending)",
  Working: "কাজ চলছে (Working)",
  Ready: "ডেলিভারির জন্য রেডি (Ready)",
};

export interface BenchCardItem {
  job: RepairJob;
  ageDays: number;
  isUrgent: boolean;
  prevStage: JobStatus | null;
  nextStage: JobStatus | null;
}

export interface BenchBoardFilter {
  query: string;
  customerType: "ALL" | CustomerType;
  onlyUrgent: boolean;
}

export interface BenchBoardState {
  columns: Record<BenchStage, BenchCardItem[]>;
  deliveredToday: RepairJob[];
  totalActiveCount: number;
  urgentCount: number;
  readyReceivableTotal: number;
  activeChargeTotal: number;
}

function parseDateKeyUtcMs(dateKey: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateKey || "").trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/**
 * Computes how many calendar days a job has been on the workshop bench.
 */
export function computeJobAgeDays(
  createdAtIso: string,
  todayKey: string
): number {
  const startMs = parseDateKeyUtcMs(createdAtIso);
  const todayMs = parseDateKeyUtcMs(todayKey);
  if (startMs === null || todayMs === null) return 0;
  const diff = Math.floor((todayMs - startMs) / 86_400_000);
  return Math.max(0, diff);
}

/**
 * Returns the previous and next workflow status for a bench stage.
 */
export function getStageTransitions(stage: BenchStage): {
  prevStage: JobStatus | null;
  nextStage: JobStatus | null;
} {
  if (stage === "Pending") {
    return { prevStage: null, nextStage: "Working" };
  }
  if (stage === "Working") {
    return { prevStage: "Pending", nextStage: "Ready" };
  }
  return { prevStage: "Working", nextStage: "Delivered" };
}

function matchesFilter(
  job: RepairJob,
  ageDays: number,
  filter: BenchBoardFilter,
  urgentThresholdDays: number
): boolean {
  if (filter.customerType !== "ALL" && job.customer_type !== filter.customerType) {
    return false;
  }
  if (filter.onlyUrgent && ageDays < urgentThresholdDays) {
    return false;
  }
  const q = (filter.query || "").trim().toLowerCase();
  if (!q) return true;

  const haystack = [
    job.id,
    job.customer_name,
    job.customer_phone,
    job.device_model,
    job.problem,
    job.seal_code,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(q);
}

/**
 * Groups active repair jobs into Pending, Working, and Ready columns (oldest-first)
 * and computes bench workload KPIs + today's delivered jobs.
 */
export function buildBenchBoardState(
  jobs: RepairJob[],
  todayKey: string,
  filter: BenchBoardFilter,
  urgentThresholdDays = 2
): BenchBoardState {
  const columns: Record<BenchStage, BenchCardItem[]> = {
    Pending: [],
    Working: [],
    Ready: [],
  };
  const deliveredToday: RepairJob[] = [];

  let totalActiveCount = 0;
  let urgentCount = 0;
  let readyReceivableTotal = 0;
  let activeChargeTotal = 0;

  for (const job of jobs) {
    if (job.status === "Delivered") {
      if ((job.delivered_at || "").slice(0, 10) === todayKey) {
        deliveredToday.push(job);
      }
      continue;
    }

    if (
      job.status !== "Pending" &&
      job.status !== "Working" &&
      job.status !== "Ready"
    ) {
      continue;
    }

    const stage: BenchStage = job.status;
    const ageDays = computeJobAgeDays(job.created_at, todayKey);
    const isUrgent = ageDays >= urgentThresholdDays;

    if (!matchesFilter(job, ageDays, filter, urgentThresholdDays)) {
      continue;
    }

    const { prevStage, nextStage } = getStageTransitions(stage);

    columns[stage].push({
      job,
      ageDays,
      isUrgent,
      prevStage,
      nextStage,
    });

    totalActiveCount += 1;
    if (isUrgent) urgentCount += 1;
    activeChargeTotal += Math.max(0, Number(job.service_charge) || 0);
    if (stage === "Ready") {
      readyReceivableTotal += Math.max(0, Number(job.due_amount) || 0);
    }
  }

  for (const stage of BENCH_STAGES) {
    columns[stage].sort((a, b) => {
      if (b.ageDays !== a.ageDays) return b.ageDays - a.ageDays;
      return a.job.created_at.localeCompare(b.job.created_at);
    });
  }

  deliveredToday.sort((a, b) =>
    (b.delivered_at || "").localeCompare(a.delivered_at || "")
  );

  return {
    columns,
    deliveredToday,
    totalActiveCount,
    urgentCount,
    readyReceivableTotal,
    activeChargeTotal,
  };
}

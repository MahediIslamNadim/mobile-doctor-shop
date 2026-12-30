import { InventoryPart, PartCategory, RepairJob } from "./types";

export interface HistoricalPriceBenchmark {
  matchCount: number;
  exactModelMatch: boolean;
  medianCharge: number;
  minCharge: number;
  maxCharge: number;
  avgPartsCost: number;
  avgNetProfit: number;
}

export interface CompatiblePartMatch {
  part: InventoryPart;
  score: number;
  inStock: boolean;
}

export interface JobPricingSuggestions {
  benchmark: HistoricalPriceBenchmark | null;
  compatibleParts: CompatiblePartMatch[];
}

const STOP_WORDS = new Set([
  "phone",
  "mobile",
  "pro",
  "plus",
  "max",
  "mini",
  "lite",
  "the",
  "and",
  "for",
  "change",
  "replace",
  "repair",
  "problem",
  "issue",
  "not",
  "working",
]);

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function inferPartCategoryFromProblem(
  problem: string
): PartCategory | null {
  const p = problem.toLowerCase();
  if (/display|lcd|oled|amoled|screen|touch|glass|ডিসপ্লে|টাচ/.test(p)) {
    return "display";
  }
  if (/battery|ব্যাটারি|backup|swell/.test(p)) {
    return "battery";
  }
  if (/\bic\b|pmi|pmic|charging\s*ic|emmc|cpu|reball|motherboard|dead|short/.test(p)) {
    return "ic";
  }
  if (/charg|port|usb|type-c|pin|jack|চার্জিং|পোর্ট/.test(p)) {
    return "charging_port";
  }
  if (/back\s*shell|housing|frame|body|back\s*cover|ব্যাক/.test(p)) {
    return "back_shell";
  }
  if (/charger|cable|earphone|protector|glass|cover|accessory/.test(p)) {
    return "accessory";
  }
  return null;
}

function tokenOverlapCount(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  let count = 0;
  for (const t of a) {
    if (setB.has(t)) count += 1;
  }
  return count;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return Math.round(sorted[mid]);
  }
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function findHistoricalPricing(
  deviceModel: string,
  problem: string,
  jobs: RepairJob[],
  excludeJobId?: string
): HistoricalPriceBenchmark | null {
  const modelTokens = tokenize(deviceModel);
  const problemTokens = tokenize(problem);
  if (modelTokens.length === 0 && problemTokens.length === 0) {
    return null;
  }

  const targetCategory = inferPartCategoryFromProblem(problem);
  const exactMatches: RepairJob[] = [];
  const similarMatches: RepairJob[] = [];

  for (const job of jobs) {
    if (job.status === "Returned") continue;
    if (excludeJobId && job.id === excludeJobId) continue;
    if ((Number(job.service_charge) || 0) <= 0) continue;

    const jobModelTokens = tokenize(job.device_model || "");
    const jobProblemTokens = tokenize(job.problem || "");
    const modelOverlap = tokenOverlapCount(modelTokens, jobModelTokens);
    const problemOverlap = tokenOverlapCount(problemTokens, jobProblemTokens);
    const jobCategory = inferPartCategoryFromProblem(job.problem || "");

    const isModelStrong =
      modelTokens.length > 0 &&
      (modelOverlap >= Math.min(2, modelTokens.length) ||
        (job.device_model || "")
          .toLowerCase()
          .includes(deviceModel.trim().toLowerCase()));

    const isProblemStrong =
      problemOverlap > 0 ||
      (targetCategory !== null && jobCategory === targetCategory);

    if (isModelStrong && (problemTokens.length === 0 || isProblemStrong)) {
      exactMatches.push(job);
    } else if (
      (modelTokens.length > 0 && modelOverlap > 0 && isProblemStrong) ||
      (modelTokens.length === 0 && isProblemStrong)
    ) {
      similarMatches.push(job);
    }
  }

  const pool = exactMatches.length > 0 ? exactMatches : similarMatches;
  if (pool.length === 0) return null;

  const charges = pool.map((j) => Math.max(0, Number(j.service_charge) || 0));
  const partsCosts = pool.map((j) => Math.max(0, Number(j.parts_cost) || 0));
  const profits = pool.map((j) =>
    Math.max(0, (Number(j.service_charge) || 0) - (Number(j.parts_cost) || 0))
  );

  const avgPartsCost = Math.round(
    partsCosts.reduce((s, v) => s + v, 0) / pool.length
  );
  const avgNetProfit = Math.round(
    profits.reduce((s, v) => s + v, 0) / pool.length
  );

  return {
    matchCount: pool.length,
    exactModelMatch: exactMatches.length > 0,
    medianCharge: computeMedian(charges),
    minCharge: Math.min(...charges),
    maxCharge: Math.max(...charges),
    avgPartsCost,
    avgNetProfit,
  };
}

export function findCompatibleParts(
  deviceModel: string,
  problem: string,
  inventoryParts: InventoryPart[],
  limit = 4
): CompatiblePartMatch[] {
  const modelTokens = tokenize(deviceModel);
  const problemTokens = tokenize(problem);
  if (modelTokens.length === 0 && problemTokens.length === 0) {
    return [];
  }

  const targetCategory = inferPartCategoryFromProblem(problem);
  const matches: CompatiblePartMatch[] = [];

  for (const part of inventoryParts) {
    const partTextTokens = tokenize(
      `${part.part_name} ${part.model_compatibility} ${part.notes || ""}`
    );
    const modelOverlap = tokenOverlapCount(modelTokens, partTextTokens);
    const problemOverlap = tokenOverlapCount(problemTokens, partTextTokens);
    const categoryMatch =
      targetCategory !== null && part.category === targetCategory;

    let score = 0;
    if (modelOverlap > 0) score += modelOverlap * 3;
    if (categoryMatch) score += 2;
    if (problemOverlap > 0) score += problemOverlap;

    // Require at least a model match (when model is typed) or category/problem match
    if (modelTokens.length > 0 && modelOverlap === 0 && !categoryMatch) {
      continue;
    }
    if (score <= 0) continue;

    matches.push({
      part,
      score,
      inStock: (Number(part.qty_in_stock) || 0) > 0,
    });
  }

  return matches
    .sort((a, b) => {
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return b.part.qty_in_stock - a.part.qty_in_stock;
    })
    .slice(0, Math.max(0, limit));
}

export function computeJobPricingSuggestions(
  deviceModel: string,
  problem: string,
  jobs: RepairJob[],
  inventoryParts: InventoryPart[],
  excludeJobId?: string
): JobPricingSuggestions {
  return {
    benchmark: findHistoricalPricing(deviceModel, problem, jobs, excludeJobId),
    compatibleParts: findCompatibleParts(deviceModel, problem, inventoryParts, 4),
  };
}

/**
 * Board-level IC repair risk consent engine and B2B2C wholesale/walk-in
 * quote calculator for Mobile Doctor (Kadamchal Bazar).
 */

export type RepairFaultCategory =
  | "basic_part"
  | "backlight_display"
  | "pmic_charging"
  | "water_damage"
  | "dead_short"
  | "cpu_reball"
  | "emmc_ufs";

export type RiskTier = "low" | "moderate" | "high" | "critical";
export type CustomerChannel = "walk_in" | "b2b_partner";

export interface IcRiskInput {
  faultCategory: RepairFaultCategory;
  previouslyAttempted: boolean;
  liquidCorrosionVisible: boolean;
  powersOnAtIntake: boolean;
  customerNeedsDataPreserved: boolean;
}

export interface IcRiskAssessment {
  tier: RiskTier;
  riskScore: number;
  requiresDeadRiskWaiver: boolean;
  requiresDataLossWaiver: boolean;
  requiresPriorTamperNote: boolean;
  recommendedDiagnosticFeeBdt: number;
  consentChecklist: string[];
}

const BASE_RISK_SCORE: Record<RepairFaultCategory, number> = {
  basic_part: 10,
  backlight_display: 30,
  pmic_charging: 45,
  water_damage: 65,
  dead_short: 60,
  cpu_reball: 80,
  emmc_ufs: 85,
};

export function evaluateIcRepairRisk(input: IcRiskInput): IcRiskAssessment {
  let score = BASE_RISK_SCORE[input.faultCategory];

  if (input.previouslyAttempted) score += 20;
  if (input.liquidCorrosionVisible) score += 15;
  if (!input.powersOnAtIntake) score += 10;

  const clampedScore = Math.min(100, Math.max(0, score));
  const tier: RiskTier =
    clampedScore >= 80
      ? "critical"
      : clampedScore >= 55
      ? "high"
      : clampedScore >= 30
      ? "moderate"
      : "low";

  const requiresDeadRiskWaiver =
    tier === "high" ||
    tier === "critical" ||
    input.faultCategory === "water_damage" ||
    input.faultCategory === "cpu_reball" ||
    input.faultCategory === "emmc_ufs";

  const requiresDataLossWaiver =
    input.customerNeedsDataPreserved ||
    input.faultCategory === "emmc_ufs" ||
    input.faultCategory === "cpu_reball" ||
    input.faultCategory === "water_damage";

  const requiresPriorTamperNote = input.previouslyAttempted;

  const recommendedDiagnosticFeeBdt =
    tier === "critical" ? 300 : tier === "high" ? 200 : tier === "moderate" ? 100 : 0;

  const consentChecklist: string[] = [];
  if (requiresDeadRiskWaiver) {
    consentChecklist.push("Board-level heat/reballing may leave an already damaged motherboard permanently dead.");
  }
  if (requiresDataLossWaiver) {
    consentChecklist.push("Customer informed that board/storage work carries data-loss risk; no data guarantee.");
  }
  if (requiresPriorTamperNote) {
    consentChecklist.push("Prior repair attempt recorded with intake photos before opening.");
  }
  if (input.liquidCorrosionVisible) {
    consentChecklist.push("Liquid/corrosion damage noted; no long-term motherboard warranty applies.");
  }

  return {
    tier,
    riskScore: clampedScore,
    requiresDeadRiskWaiver,
    requiresDataLossWaiver,
    requiresPriorTamperNote,
    recommendedDiagnosticFeeBdt,
    consentChecklist,
  };
}

export interface QuoteInput {
  channel: CustomerChannel;
  partsCostBdt: number;
  consumablesBdt: number;
  laborFeeBdt: number;
  riskTier: RiskTier;
  b2bDiscountPct?: number;
  minProfitBdt?: number;
}

export interface RepairQuoteResult {
  channel: CustomerChannel;
  directCostBdt: number;
  riskBufferBdt: number;
  grossBeforeDiscountBdt: number;
  discountBdt: number;
  finalQuoteBdt: number;
  estimatedNetProfitBdt: number;
  requiredAdvanceBdt: number;
  marginFloorProtected: boolean;
}

const RISK_BUFFER_PCT: Record<RiskTier, number> = {
  low: 0,
  moderate: 0.05,
  high: 0.12,
  critical: 0.2,
};

export function calculateRepairQuote(input: QuoteInput): RepairQuoteResult {
  const parts = Math.max(0, Math.round(input.partsCostBdt));
  const consumables = Math.max(0, Math.round(input.consumablesBdt));
  const labor = Math.max(0, Math.round(input.laborFeeBdt));
  const minProfit = Math.max(0, Math.round(input.minProfitBdt ?? 200));

  const directCostBdt = parts + consumables;
  const riskBufferBdt = Math.round(labor * RISK_BUFFER_PCT[input.riskTier]);
  const grossBeforeDiscountBdt = directCostBdt + labor + riskBufferBdt;

  const requestedDiscountPct =
    input.channel === "b2b_partner"
      ? Math.min(30, Math.max(0, input.b2bDiscountPct ?? 15))
      : 0;
  const rawDiscount = Math.round((labor + riskBufferBdt) * (requestedDiscountPct / 100));

  let finalQuoteBdt = grossBeforeDiscountBdt - rawDiscount;
  let marginFloorProtected = false;

  if (finalQuoteBdt - directCostBdt < minProfit) {
    finalQuoteBdt = directCostBdt + minProfit;
    marginFloorProtected = true;
  }

  const discountBdt = Math.max(0, grossBeforeDiscountBdt - finalQuoteBdt);
  const estimatedNetProfitBdt = finalQuoteBdt - directCostBdt;

  // Require full parts coverage as advance for expensive parts (>= 1000 BDT) on walk-in jobs
  const requiredAdvanceBdt =
    input.channel === "walk_in" && parts >= 1000
      ? Math.min(finalQuoteBdt, parts)
      : input.riskTier === "critical"
      ? Math.min(finalQuoteBdt, 300)
      : 0;

  return {
    channel: input.channel,
    directCostBdt,
    riskBufferBdt,
    grossBeforeDiscountBdt,
    discountBdt,
    finalQuoteBdt,
    estimatedNetProfitBdt,
    requiredAdvanceBdt,
    marginFloorProtected,
  };
}

export function buildConsentSummaryBn(
  deviceModel: string,
  risk: IcRiskAssessment,
  quote: RepairQuoteResult
): string {
  const model = deviceModel.trim() || "ডিভাইস";
  const channelLabel = quote.channel === "b2b_partner" ? "B2B পার্টনার" : "কাস্টমার";
  const waivers: string[] = [];
  if (risk.requiresDeadRiskWaiver) waivers.push("ডেড-রিস্ক সম্মতি");
  if (risk.requiresDataLossWaiver) waivers.push("ডেটা-লস সম্মতি");
  if (risk.requiresPriorTamperNote) waivers.push("পূর্বের খোলা/কাজের নোট");

  const waiverText = waivers.length > 0 ? waivers.join(", ") : "সাধারণ সার্ভিস শর্ত";
  return `${model} (${channelLabel}) — সম্ভাব্য বিল ৳${quote.finalQuoteBdt} (অগ্রিম ৳${quote.requiredAdvanceBdt}), ঝুঁকি স্তর: ${risk.tier.toUpperCase()} (${waiverText})।`;
}

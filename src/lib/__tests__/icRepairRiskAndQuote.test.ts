import { describe, expect, it } from "vitest";
import {
  buildConsentSummaryBn,
  calculateRepairQuote,
  evaluateIcRepairRisk,
} from "../icRepairRiskAndQuote";

describe("icRepairRiskAndQuote", () => {
  it("classifies CPU reball with prior attempt as critical with mandatory waivers", () => {
    const risk = evaluateIcRepairRisk({
      faultCategory: "cpu_reball",
      previouslyAttempted: true,
      liquidCorrosionVisible: false,
      powersOnAtIntake: false,
      customerNeedsDataPreserved: true,
    });

    expect(risk.tier).toBe("critical");
    expect(risk.riskScore).toBe(100);
    expect(risk.requiresDeadRiskWaiver).toBe(true);
    expect(risk.requiresDataLossWaiver).toBe(true);
    expect(risk.requiresPriorTamperNote).toBe(true);
    expect(risk.recommendedDiagnosticFeeBdt).toBe(300);
    expect(risk.consentChecklist.length).toBeGreaterThanOrEqual(3);
  });

  it("keeps clean basic part replacement at low risk with zero diagnostic fee", () => {
    const risk = evaluateIcRepairRisk({
      faultCategory: "basic_part",
      previouslyAttempted: false,
      liquidCorrosionVisible: false,
      powersOnAtIntake: true,
      customerNeedsDataPreserved: false,
    });

    expect(risk.tier).toBe("low");
    expect(risk.requiresDeadRiskWaiver).toBe(false);
    expect(risk.recommendedDiagnosticFeeBdt).toBe(0);
  });

  it("applies B2B wholesale discount while enforcing minimum profit floor", () => {
    const b2b = calculateRepairQuote({
      channel: "b2b_partner",
      partsCostBdt: 800,
      consumablesBdt: 100,
      laborFeeBdt: 1000,
      riskTier: "high",
      b2bDiscountPct: 15,
      minProfitBdt: 250,
    });

    expect(b2b.directCostBdt).toBe(900);
    expect(b2b.riskBufferBdt).toBe(120);
    expect(b2b.discountBdt).toBeGreaterThan(0);
    expect(b2b.estimatedNetProfitBdt).toBeGreaterThanOrEqual(250);
    expect(b2b.marginFloorProtected).toBe(false);

    const floorProtected = calculateRepairQuote({
      channel: "b2b_partner",
      partsCostBdt: 500,
      consumablesBdt: 50,
      laborFeeBdt: 200,
      riskTier: "low",
      b2bDiscountPct: 30,
      minProfitBdt: 200,
    });
    expect(floorProtected.marginFloorProtected).toBe(true);
    expect(floorProtected.estimatedNetProfitBdt).toBe(200);
  });

  it("requires parts advance for walk-in high-value parts and builds Bengali summary", () => {
    const risk = evaluateIcRepairRisk({
      faultCategory: "water_damage",
      previouslyAttempted: false,
      liquidCorrosionVisible: true,
      powersOnAtIntake: false,
      customerNeedsDataPreserved: true,
    });
    const quote = calculateRepairQuote({
      channel: "walk_in",
      partsCostBdt: 1800,
      consumablesBdt: 100,
      laborFeeBdt: 900,
      riskTier: risk.tier,
    });

    expect(quote.requiredAdvanceBdt).toBe(1800);
    const summary = buildConsentSummaryBn("Redmi Note 12", risk, quote);
    expect(summary).toContain("Redmi Note 12");
    expect(summary).toContain("ডেড-রিস্ক সম্মতি");
    expect(summary).toContain(`৳${quote.finalQuoteBdt}`);
  });
});

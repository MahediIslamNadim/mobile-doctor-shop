import { describe, expect, it } from "vitest";
import {
  buildB2BSettlementReceiptText,
  buildB2BSettlementWhatsAppUrl,
  computeFifoSettlementPlan,
} from "../b2bSettlement";
import { createDefaultSettings } from "../seed";
import { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-2026-001",
    customer_name: "মা টেলিকম",
    customer_phone: "01711223344",
    customer_type: "B2B",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2000,
    parts_cost: 1200,
    paid_amount: 0,
    due_amount: 2000,
    net_profit: 800,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    created_at: "2026-12-01T10:00:00.000Z",
    delivered_at: "2026-12-01T14:00:00.000Z",
    ...overrides,
  };
}

describe("b2bSettlement FIFO engine", () => {
  const jobs: RepairJob[] = [
    makeJob({
      id: "MD-2026-003",
      device_model: "Samsung A14",
      due_amount: 1500,
      created_at: "2026-12-10T10:00:00.000Z",
    }),
    makeJob({
      id: "MD-2026-001",
      device_model: "Redmi Note 11",
      due_amount: 2000,
      created_at: "2026-12-01T10:00:00.000Z",
    }),
    makeJob({
      id: "MD-2026-002",
      device_model: "Vivo Y21",
      due_amount: 1000,
      created_at: "2026-12-05T10:00:00.000Z",
    }),
    makeJob({
      id: "MD-2026-004",
      device_model: "iPhone 11",
      due_amount: 0,
      paid_amount: 3000,
      created_at: "2026-12-02T10:00:00.000Z",
    }),
  ];

  it("allocates lump-sum payments strictly oldest-first (FIFO)", () => {
    const plan = computeFifoSettlementPlan(jobs, 2600);

    expect(plan.totalPartnerDue).toBe(4500);
    expect(plan.dueJobCount).toBe(3);
    expect(plan.appliedAmount).toBe(2600);
    expect(plan.excessAmount).toBe(0);
    expect(plan.remainingPartnerDue).toBe(1900);
    expect(plan.fullySettledCount).toBe(1);
    expect(plan.partiallySettledCount).toBe(1);
    expect(plan.allocations).toHaveLength(2);

    expect(plan.allocations[0].jobId).toBe("MD-2026-001");
    expect(plan.allocations[0].allocateAmount).toBe(2000);
    expect(plan.allocations[0].willBeFullyPaid).toBe(true);

    expect(plan.allocations[1].jobId).toBe("MD-2026-002");
    expect(plan.allocations[1].allocateAmount).toBe(600);
    expect(plan.allocations[1].remainingDueAfter).toBe(400);
    expect(plan.allocations[1].willBeFullyPaid).toBe(false);
  });

  it("caps overpayment at totalPartnerDue and reports excessAmount", () => {
    const plan = computeFifoSettlementPlan(jobs, 5000);

    expect(plan.appliedAmount).toBe(4500);
    expect(plan.excessAmount).toBe(500);
    expect(plan.remainingPartnerDue).toBe(0);
    expect(plan.fullySettledCount).toBe(3);
    expect(plan.partiallySettledCount).toBe(0);
  });

  it("handles zero or negative amounts safely", () => {
    const plan = computeFifoSettlementPlan(jobs, -300);

    expect(plan.requestedAmount).toBe(0);
    expect(plan.appliedAmount).toBe(0);
    expect(plan.allocations).toHaveLength(0);
    expect(plan.remainingPartnerDue).toBe(4500);
  });

  it("builds Bengali WhatsApp receipt text and BD phone URL", () => {
    const settings = createDefaultSettings();
    const plan = computeFifoSettlementPlan(jobs, 2600);
    const text = buildB2BSettlementReceiptText(
      "মা টেলিকম",
      plan,
      settings,
      "বিকাশ (bKash)",
      "TrxID: ABC123"
    );

    expect(text).toContain("মা টেলিকম");
    expect(text).toContain("বিকাশ (bKash)");
    expect(text).toContain("TrxID: ABC123");
    expect(text).toContain("MD-2026-001");
    expect(text).toContain("MD-2026-002");

    const url = buildB2BSettlementWhatsAppUrl(
      "মা টেলিকম",
      "01711223344",
      plan,
      settings,
      "বিকাশ (bKash)"
    );
    expect(url.startsWith("https://wa.me/8801711223344?text=")).toBe(true);
  });
});

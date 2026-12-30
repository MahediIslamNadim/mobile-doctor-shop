import { describe, expect, it } from "vitest";
import {
  buildIntakeTokenModel,
  buildIntakeWhatsAppMessage,
  buildIntakeWhatsAppUrl,
  inferDefaultIntakeChecklist,
  STANDARD_INTAKE_TERMS,
} from "../intakeToken";
import { RepairJob } from "../types";

const SHOP = {
  shop_name: "Mobile Doctor",
  shop_location: "কদমচাল বাজার",
  shop_phone: "01711000000",
};

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-1050",
    created_at: "2026-12-30T08:00:00.000Z",
    delivered_at: null,
    customer_name: "জামাল উদ্দিন",
    customer_phone: "01719887766",
    customer_type: "Retail",
    device_model: "Poco X3 Pro",
    problem: "CPU Reballing (IC Repair)",
    imei: "",
    seal_code: "MD-1050",
    device_color_mark: "ব্যাক শেল স্ক্র্যাচ আছে",
    photo_url: "",
    status: "Pending",
    service_charge: 3000,
    parts_cost: 400,
    paid_amount: 500,
    due_amount: 2500,
    net_profit: 2600,
    warranty_days: 15,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("inferDefaultIntakeChecklist", () => {
  it("auto-flags dead/IC/water risk and physical marks", () => {
    const flags = inferDefaultIntakeChecklist(makeJob());
    expect(flags.simTrayRemoved).toBe(true);
    expect(flags.backCoverOrCase).toBe(true);
    expect(flags.deadOrNoPowerRisk).toBe(true);
    expect(flags.screenCrackNoted).toBe(true);
  });

  it("keeps dead risk false for routine battery swaps with no marks", () => {
    const flags = inferDefaultIntakeChecklist(
      makeJob({
        problem: "Battery Change",
        device_color_mark: "",
      })
    );
    expect(flags.deadOrNoPowerRisk).toBe(false);
    expect(flags.screenCrackNoted).toBe(false);
  });
});

describe("buildIntakeTokenModel", () => {
  it("computes token fields, financial estimates, and high-risk flag", () => {
    const token = buildIntakeTokenModel(makeJob());
    expect(token.tokenNumber).toBe("MD-1050");
    expect(token.sealCode).toBe("MD-1050");
    expect(token.estimatedBill).toBe(3000);
    expect(token.advancePaid).toBe(500);
    expect(token.estimatedDue).toBe(2500);
    expect(token.imei).toBe("নেই / ডেড ফোন");
    expect(token.physicalMark).toBe("ব্যাক শেল স্ক্র্যাচ আছে");
    expect(token.isHighRiskJob).toBe(true);
    expect(token.activeCheckItems.length).toBe(4);
    expect(token.terms).toEqual(STANDARD_INTAKE_TERMS);
  });

  it("respects manual checklist overrides", () => {
    const token = buildIntakeTokenModel(
      makeJob({ problem: "Battery Change", device_color_mark: "" }),
      { simTrayRemoved: false, backCoverOrCase: true }
    );
    expect(token.activeCheckItems.length).toBe(1);
    expect(token.isHighRiskJob).toBe(false);
  });
});

describe("buildIntakeWhatsAppMessage & buildIntakeWhatsAppUrl", () => {
  it("formats drop-off confirmation message with token id, advance, and risk warning", () => {
    const msg = buildIntakeWhatsAppMessage(makeJob(), SHOP);
    expect(msg).toContain("জামাল উদ্দিন");
    expect(msg).toContain("MD-1050");
    expect(msg).toContain("Poco X3 Pro");
    expect(msg).toContain("৳3,000");
    expect(msg).toContain("৳500");
    expect(msg).toContain("৳2,500");
    expect(msg).toContain("সতর্কতা:");
  });

  it("builds normalized BD WhatsApp URL", () => {
    const url = buildIntakeWhatsAppUrl(makeJob(), SHOP);
    expect(url.startsWith("https://wa.me/8801719887766?text=")).toBe(true);
  });
});

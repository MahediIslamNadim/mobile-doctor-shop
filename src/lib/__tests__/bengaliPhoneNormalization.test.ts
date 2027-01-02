import { describe, expect, it } from "vitest";
import { computeCustomerRetentionReport } from "../customerRetention";
import { runDataHealthAudit } from "../dataHealthAudit";
import { computeFollowUpQueue, normalizeBangladeshPhone } from "../followUpQueue";
import { buildIntakeWhatsAppUrl, IntakeShopContact } from "../intakeToken";
import { computeRepairQualityAudit } from "../qualityAudit";
import { DEFAULT_WARRANTY_CONDITION, RepairJob } from "../types";

const SHOP_CONTACT: IntakeShopContact = {
  shop_name: "Mobile Doctor",
  shop_location: "Kodomchal Bazar, Austagram, Kishoreganj",
  shop_phone: "01700000000",
};

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-10T06:00:00.000Z",
    delivered_at: "2026-12-11T06:00:00.000Z",
    customer_name: "রহিম মিয়া",
    customer_phone: "০১৭১১-২২৩৩৪৪",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 1800,
    parts_cost: 900,
    paid_amount: 1800,
    due_amount: 0,
    net_profit: 900,
    warranty_days: 30,
    warranty_expires_at: "2027-01-10T06:00:00.000Z",
    warranty_condition: DEFAULT_WARRANTY_CONDITION,
    notes: "",
    ...overrides,
  };
}

describe("Bengali numeral phone normalization across core customer & audit modules", () => {
  it("normalizes Bengali mobile numbers for WhatsApp and tel: links in followUpQueue and intakeToken", () => {
    expect(normalizeBangladeshPhone("০১৭১১-২২৩৩৪৪")).toBe("8801711223344");
    expect(normalizeBangladeshPhone("+৮৮০১৭১১ ২২৩৩৪৪")).toBe("8801711223344");

    const readyJob = makeJob({
      id: "MD-1050",
      status: "Ready",
      delivered_at: null,
      customer_phone: "০১৭১১-২২৩৩৪৪",
    });

    const queue = computeFollowUpQueue([readyJob], SHOP_CONTACT, {
      now: new Date("2026-12-12T06:00:00.000Z"),
    });
    expect(queue.items[0]?.whatsappUrl?.startsWith("https://wa.me/8801711223344?text=")).toBe(true);
    expect(queue.items[0]?.telHref).toBe("tel:01711223344");

    const intakeUrl = buildIntakeWhatsAppUrl(readyJob, SHOP_CONTACT);
    expect(intakeUrl.startsWith("https://wa.me/8801711223344?text=")).toBe(true);
  });

  it("deduplicates Bengali and English phone numbers in customerRetention, qualityAudit, and avoids false phone warnings in dataHealthAudit", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1001",
        created_at: "2026-12-01T06:00:00.000Z",
        delivered_at: "2026-12-02T06:00:00.000Z",
        customer_phone: "০১৭১১-২২৩৩৪৪",
      }),
      makeJob({
        id: "MD-1002",
        created_at: "2026-12-15T06:00:00.000Z",
        delivered_at: "2026-12-16T06:00:00.000Z",
        customer_phone: "+8801711223344",
      }),
    ];

    const retention = computeCustomerRetentionReport(jobs);
    expect(retention.uniqueCustomerCount).toBe(1);
    expect(retention.repeatCustomerCount).toBe(1);

    const qa = computeRepairQualityAudit(jobs, "ALL");
    expect(qa.comebackCount).toBe(1);

    const health = runDataHealthAudit(jobs, [], []);
    const phoneIssues = health.issues.filter((i) =>
      i.id.toLowerCase().includes("phone")
    );
    expect(phoneIssues.length).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildB2BWhatsAppReminderText,
  buildB2BWhatsAppUrl,
  computeB2BLedger,
  filterAndSortB2BPartners,
  formatWhatsAppPhoneBD,
  getAvailableB2BMonths,
  normalizePartnerKey,
} from "../b2b";
import { DEFAULT_BUDGET_RULES, DEFAULT_WARRANTY_CONDITION, RepairJob, ShopSettings } from "../types";

const sampleSettings: ShopSettings = {
  rules: DEFAULT_BUDGET_RULES,
  microscope_goal: 25000,
  microscope_starting_fund: 0,
  next_job_number: 1010,
  next_tx_number: 2010,
  shop_name: "Mobile Doctor",
  shop_location: "Kodomchal Bazar, Austagram, Kishoreganj",
  shop_phone: "01700000000",
  default_warranty_condition: DEFAULT_WARRANTY_CONDITION,
};

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-10T06:00:00.000Z",
    delivered_at: null,
    customer_name: "মালেক টেলিকম",
    customer_phone: "01711-223344",
    customer_type: "B2B",
    device_model: "Redmi Note 11",
    problem: "Charging IC Repair",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 1500,
    parts_cost: 400,
    paid_amount: 500,
    due_amount: 1000,
    net_profit: 1100,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: DEFAULT_WARRANTY_CONDITION,
    notes: "",
    ...overrides,
  };
}

describe("B2B partner ledger helpers", () => {
  it("normalizes Bangladesh phone formats including Bengali numerals to the same partner key", () => {
    expect(normalizePartnerKey("+8801711-223344", "A")).toBe("01711223344");
    expect(normalizePartnerKey("01711 223344", "B")).toBe("01711223344");
    expect(normalizePartnerKey("০১৭১১-২২৩৩৪৪", "C")).toBe("01711223344");
    expect(normalizePartnerKey("+৮৮০১৭১১ ২২৩৩৪৪", "D")).toBe("01711223344");
    expect(formatWhatsAppPhoneBD("01711-223344")).toBe("8801711223344");
    expect(formatWhatsAppPhoneBD("০১৭১১-২২৩৩৪৪")).toBe("8801711223344");
  });

  it("groups B2B jobs by partner, ignores Retail jobs, and sorts by highest due", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1001",
        customer_name: "মালেক টেলিকম",
        customer_phone: "01711223344",
        service_charge: 1500,
        paid_amount: 500,
        due_amount: 1000,
      }),
      makeJob({
        id: "MD-1002",
        customer_name: "মালেক টেলিকম",
        customer_phone: "+৮৮০১৭১১-২২৩৩৪৪",
        service_charge: 2000,
        paid_amount: 1000,
        due_amount: 1000,
        status: "Working",
      }),
      makeJob({
        id: "MD-1003",
        customer_name: "ভাই ভাই মোবাইল",
        customer_phone: "01812000000",
        service_charge: 3000,
        paid_amount: 3000,
        due_amount: 0,
      }),
      makeJob({
        id: "MD-1004",
        customer_type: "Retail",
        customer_name: "রফিকুল ইসলাম",
        customer_phone: "01911000000",
        service_charge: 1200,
        paid_amount: 0,
        due_amount: 1200,
      }),
    ];

    const overview = computeB2BLedger(jobs);
    expect(overview.totalPartners).toBe(2);
    expect(overview.partnersWithDue).toBe(1);
    expect(overview.totalB2BJobs).toBe(3);
    expect(overview.totalB2BBilled).toBe(6500);
    expect(overview.totalB2BPaid).toBe(4500);
    expect(overview.totalB2BDue).toBe(2000);
    expect(overview.partners[0].shopName).toBe("মালেক টেলিকম");
    expect(overview.partners[0].activeJobs).toBe(1);
    expect(overview.partners[0].totalDue).toBe(2000);
  });

  it("filters B2B ledger by month and lists available months newest first", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-1001", created_at: "2026-11-15T06:00:00.000Z", due_amount: 500 }),
      makeJob({ id: "MD-1002", created_at: "2026-12-20T06:00:00.000Z", due_amount: 800 }),
    ];

    expect(getAvailableB2BMonths(jobs)).toEqual(["2026-12", "2026-11"]);
    const dec = computeB2BLedger(jobs, "2026-12");
    expect(dec.totalB2BJobs).toBe(1);
    expect(dec.totalB2BDue).toBe(800);
  });

  it("generates WhatsApp reminder text and wa.me URL with unpaid jobs", () => {
    const overview = computeB2BLedger([makeJob({ id: "MD-1005", due_amount: 1250 })]);
    const partner = overview.partners[0];
    const msg = buildB2BWhatsAppReminderText(partner, sampleSettings, "2026-12");
    expect(msg).toContain("মালেক টেলিকম");
    expect(msg).toContain("MD-1005");
    expect(msg).toContain("2026-12");

    const url = buildB2BWhatsAppUrl(partner, sampleSettings, "2026-12");
    expect(url.startsWith("https://wa.me/8801711223344?text=")).toBe(true);
  });

  it("filters by Bengali numerals, seal code, problem, onlyDue, and sorts across all 5 modes", () => {
    const overview = computeB2BLedger([
      makeJob({
        id: "MD-1001",
        seal_code: "SL-B2B-91",
        created_at: "2026-12-05T06:00:00.000Z",
        customer_name: "কদমচাল মোবাইল",
        customer_phone: "01711-223344",
        problem: "EMMC Reball",
        service_charge: 1800,
        paid_amount: 300,
        due_amount: 1500,
      }),
      makeJob({
        id: "MD-1002",
        seal_code: "SL-B2B-92",
        created_at: "2026-12-20T06:00:00.000Z",
        customer_name: "ভাই ভাই টেলিকম",
        customer_phone: "01812-556677",
        problem: "Display Change",
        service_charge: 4000,
        paid_amount: 4000,
        due_amount: 0,
      }),
      makeJob({
        id: "MD-1003",
        seal_code: "SL-B2B-93",
        created_at: "2026-12-18T06:00:00.000Z",
        customer_name: "ভাই ভাই টেলিকম",
        customer_phone: "01812-556677",
        problem: "Network IC",
        service_charge: 1500,
        paid_amount: 1500,
        due_amount: 0,
      }),
    ]);

    // Bengali numeral phone search
    const byBnPhone = filterAndSortB2BPartners(overview.partners, {
      query: "০১৭১১",
    });
    expect(byBnPhone.map((p) => p.shopName)).toEqual(["কদমচাল মোবাইল"]);

    // Bengali numeral job ID search
    const byBnJobId = filterAndSortB2BPartners(overview.partners, {
      query: "১০০২",
    });
    expect(byBnJobId.map((p) => p.shopName)).toEqual(["ভাই ভাই টেলিকম"]);

    // Seal code & problem search
    expect(
      filterAndSortB2BPartners(overview.partners, { query: "SL-B2B-91" }).length
    ).toBe(1);
    expect(
      filterAndSortB2BPartners(overview.partners, { query: "network ic" }).map(
        (p) => p.shopName
      )
    ).toEqual(["ভাই ভাই টেলিকম"]);

    // onlyDue filter
    expect(
      filterAndSortB2BPartners(overview.partners, { onlyDue: true }).map(
        (p) => p.shopName
      )
    ).toEqual(["কদমচাল মোবাইল"]);

    // Sort modes
    expect(
      filterAndSortB2BPartners(overview.partners, { sortBy: "due_desc" })[0]
        .shopName
    ).toBe("কদমচাল মোবাইল");
    expect(
      filterAndSortB2BPartners(overview.partners, { sortBy: "recent_desc" })[0]
        .shopName
    ).toBe("ভাই ভাই টেলিকম");
    expect(
      filterAndSortB2BPartners(overview.partners, { sortBy: "billed_desc" })[0]
        .shopName
    ).toBe("ভাই ভাই টেলিকম");
    expect(
      filterAndSortB2BPartners(overview.partners, { sortBy: "jobs_desc" })[0]
        .shopName
    ).toBe("ভাই ভাই টেলিকম");
    expect(
      filterAndSortB2BPartners(overview.partners, { sortBy: "name_asc" })[0]
        .shopName
    ).toBe("কদমচাল মোবাইল");
  });
});

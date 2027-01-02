import { describe, expect, it } from "vitest";
import { computeCustomerDirectory } from "../customerDirectory";
import { normalizePhoneDigits as normalizeHistoryPhone } from "../customerHistory";
import {
  getLastFourDigits,
  normalizePhoneDigits,
  toWhatsAppNumber,
} from "../format";
import {
  extractAsciiDigits,
  matchesNormalizedSearch,
  normalizeBengaliDigits,
  normalizeSearchText,
} from "../textNormalize";
import { RepairJob } from "../types";
import { matchJobQuery } from "../warranty";
import {
  buildWarrantyRegister,
  filterWarrantyRegister,
} from "../warrantyRegister";

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: overrides.id ?? "MD-1001",
    created_at: overrides.created_at ?? "2026-12-28T06:00:00.000Z",
    delivered_at: overrides.delivered_at ?? "2026-12-29T06:00:00.000Z",
    customer_name: overrides.customer_name ?? "Rahim Mia",
    customer_phone: overrides.customer_phone ?? "01711223344",
    customer_type: overrides.customer_type ?? "Retail",
    device_model: overrides.device_model ?? "Redmi Note 13",
    problem: overrides.problem ?? "Display Change",
    imei: overrides.imei ?? "356789012345678",
    seal_code: overrides.seal_code ?? "MD-1001",
    device_color_mark: overrides.device_color_mark ?? "",
    photo_url: overrides.photo_url ?? "",
    status: overrides.status ?? "Delivered",
    service_charge: overrides.service_charge ?? 2500,
    parts_cost: overrides.parts_cost ?? 1500,
    paid_amount: overrides.paid_amount ?? 2500,
    due_amount: overrides.due_amount ?? 0,
    net_profit: overrides.net_profit ?? 1000,
    warranty_days: overrides.warranty_days ?? 30,
    warranty_expires_at: overrides.warranty_expires_at ?? null,
    warranty_condition: overrides.warranty_condition ?? "Standard",
    notes: overrides.notes ?? "",
  };
}

describe("textNormalize", () => {
  it("converts Bengali numerals to ASCII digits while preserving other text", () => {
    expect(normalizeBengaliDigits("০১২৩৪৫৬৭৮৯")).toBe("0123456789");
    expect(normalizeBengaliDigits("MD-১০০১ (রহিম)")).toBe("MD-1001 (রহিম)");
    expect(normalizeSearchText("  MD-১০০১  ")).toBe("md-1001");
    expect(extractAsciiDigits("+৮৮০১৭১১-২২৩৩৪৪")).toBe("8801711223344");
  });

  it("normalizes Bengali phone numbers across format, WhatsApp, and customerHistory", () => {
    expect(normalizePhoneDigits("+৮৮০১৭১১২২৩৩৪৪")).toBe("01711223344");
    expect(toWhatsAppNumber("০১৭১১২২৩৩৪৪")).toBe("8801711223344");
    expect(getLastFourDigits("০১৭১১২২৩৩৪৪")).toBe("3344");
    expect(normalizeHistoryPhone("+৮৮০১৭১১২২৩৩৪৪")).toBe("01711223344");
  });

  it("matches Bengali numerals in Warranty Checker, Repair Register, and WarrantyLookupModal", () => {
    const job = makeJob();

    expect(matchJobQuery(job, "০১৭১১২২৩৩৪৪")).not.toBeNull();
    expect(matchJobQuery(job, "৩৩৪৪")).not.toBeNull();
    expect(matchJobQuery(job, "MD-১০০১")).not.toBeNull();
    expect(matchJobQuery(job, "৫৬৭৮")).not.toBeNull();

    const reg = buildWarrantyRegister([job], {});
    expect(filterWarrantyRegister(reg.items, "MD-১০০১", "all")).toHaveLength(1);
    expect(filterWarrantyRegister(reg.items, "০১৭১১২২৩৩৪৪", "all")).toHaveLength(
      1
    );
  });

  it("deduplicates CRM customer directory entries across Bengali and English phone digits", () => {
    const dir = computeCustomerDirectory([
      makeJob({ id: "MD-1001", customer_phone: "01711223344" }),
      makeJob({ id: "MD-1002", customer_phone: "০১৭১১২২৩৩৪৪" }),
    ]);

    expect(dir.entries).toHaveLength(1);
    expect(dir.entries[0].totalJobs).toBe(2);
  });

  it("matches Bengali numerals, formatted phone numbers, and mixed-case fields via matchesNormalizedSearch", () => {
    const fields = [
      "MD-1042",
      "Karim Telecom",
      "01711223344",
      "Samsung Galaxy A54 5G",
      "356789012345678",
    ];

    expect(matchesNormalizedSearch(fields, "")).toBe(true);
    expect(matchesNormalizedSearch(fields, "   ")).toBe(true);

    expect(matchesNormalizedSearch(fields, "MD-১০৪২")).toBe(true);
    expect(matchesNormalizedSearch(fields, "০১৭১১২২৩৩৪৪")).toBe(true);
    expect(matchesNormalizedSearch(fields, "০১৭১১-২২৩৩৪৪")).toBe(true);
    expect(matchesNormalizedSearch(fields, "+৮৮০১৭১১-২২৩৩৪৪")).toBe(true);
    expect(matchesNormalizedSearch(["+8801711223344"], "০১৭১১-২২৩৩৪৪")).toBe(
      true
    );
    expect(matchesNormalizedSearch(fields, "A৫৪")).toBe(true);
    expect(matchesNormalizedSearch(fields, "৫৬৭৮")).toBe(true);

    expect(matchesNormalizedSearch(fields, "০১৮৯৯৯৯৯৯৯৯")).toBe(false);
    expect(matchesNormalizedSearch([null, undefined, ""], "md-1042")).toBe(
      false
    );
  });

  it("validates Bengali phone digit count and last-4 extraction for JobFormModal and ReceiptModal", () => {
    expect(extractAsciiDigits("০১৭১১-২২৩৩৪৪").length).toBeGreaterThanOrEqual(4);
    expect(extractAsciiDigits("০১৭১১-২২৩৩৪৪").slice(-4)).toBe("3344");
    expect(extractAsciiDigits("১২৩").length).toBeLessThan(4);
  });
});

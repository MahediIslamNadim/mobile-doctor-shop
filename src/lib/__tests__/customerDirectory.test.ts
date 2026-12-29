import { describe, expect, it } from "vitest";
import {
  buildCustomerDirectoryCsv,
  buildCustomerGreetingWhatsAppUrl,
  computeCustomerDirectory,
} from "../customerDirectory";
import { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-3001",
    created_at: "2026-12-20T06:00:00.000Z",
    delivered_at: "2026-12-21T06:00:00.000Z",
    customer_name: "আরিফ",
    customer_phone: "01711223344",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-3001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2000,
    parts_cost: 1200,
    paid_amount: 2000,
    due_amount: 0,
    net_profit: 800,
    warranty_days: 30,
    warranty_expires_at: "2027-01-20T06:00:00.000Z",
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("customerDirectory helpers", () => {
  it("groups repeat customers across phone formats and computes lifetime stats", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1",
        customer_name: "আরিফ",
        customer_phone: "01711-223344",
        device_model: "Redmi Note 12",
        service_charge: 2000,
        net_profit: 800,
        due_amount: 0,
      }),
      makeJob({
        id: "MD-2",
        customer_name: "আরিফ হোসেন",
        customer_phone: "+8801711223344",
        created_at: "2026-12-28T06:00:00.000Z",
        device_model: "Samsung A52",
        service_charge: 1500,
        net_profit: 600,
        due_amount: 500,
      }),
      makeJob({
        id: "MD-3",
        customer_name: "বিকাশ টেলিকম",
        customer_phone: "01899887766",
        customer_type: "B2B",
        service_charge: 4000,
        net_profit: 2000,
        due_amount: 1000,
      }),
      makeJob({
        id: "MD-4",
        customer_name: "বিকাশ টেলিকম",
        customer_phone: "01899887766",
        customer_type: "B2B",
        status: "Returned",
        service_charge: 3000, // excluded from revenue because Returned
        due_amount: 3000, // excluded from due
      }),
    ];

    const summary = computeCustomerDirectory(jobs, "spent");
    expect(summary.totalCustomers).toBe(2);
    expect(summary.repeatCustomers).toBe(2);
    expect(summary.repeatRatePct).toBe(100);
    expect(summary.b2bCount).toBe(1);
    expect(summary.retailCount).toBe(1);
    expect(summary.totalLifetimeRevenue).toBe(7500);
    expect(summary.totalOutstandingDue).toBe(1500);

    // Highest spender first
    expect(summary.entries[0].customer_name).toBe("বিকাশ টেলিকম");
    expect(summary.entries[0].totalSpent).toBe(4000);
    expect(summary.entries[0].returnedJobs).toBe(1);

    expect(summary.entries[1].customer_name).toBe("আরিফ হোসেন");
    expect(summary.entries[1].devices).toEqual(["Redmi Note 12", "Samsung A52"]);
  });

  it("exports UTF-8 BOM CSV with formula-injection protection and builds WhatsApp greeting URL", () => {
    const summary = computeCustomerDirectory([
      makeJob({
        customer_name: "=SUM(A1:A2)",
        customer_phone: "01711223344",
        device_model: "iPhone 11, Pro",
      }),
    ]);

    const csv = buildCustomerDirectoryCsv(summary.entries);
    expect(csv.startsWith("\uFEFFCustomer Name,Phone,Type")).toBe(true);
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain('"iPhone 11, Pro"');

    const waUrl = buildCustomerGreetingWhatsAppUrl(summary.entries[0], {
      shop_name: "Mobile Doctor",
      shop_location: "কদমচাল বাজার",
      shop_phone: "01700000000",
    });
    expect(waUrl).toContain("https://wa.me/8801711223344?text=");
    expect(decodeURIComponent(waUrl || "")).toContain("Mobile Doctor");
  });
});

import { describe, expect, it } from "vitest";
import { RepairJob } from "../types";
import {
  buildCustomerRetentionCsv,
  computeCustomerRetentionReport,
} from "../customerRetention";

function makeJob(
  id: string,
  customer_name: string,
  customer_phone: string,
  service_charge: number,
  parts_cost: number,
  options?: {
    status?: RepairJob["status"];
    customer_type?: RepairJob["customer_type"];
    created_at?: string;
  }
): RepairJob {
  const status = options?.status ?? "Delivered";
  return {
    id,
    seal_code: id,
    customer_name,
    customer_phone,
    customer_type: options?.customer_type ?? "Retail",
    device_model: "Samsung A14",
    problem: "Display",
    imei: "",
    device_color_mark: "",
    photo_url: "",
    status,
    service_charge,
    parts_cost,
    paid_amount: service_charge,
    due_amount: 0,
    net_profit: service_charge - parts_cost,
    warranty_days: 7,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    created_at: options?.created_at ?? "2026-12-20T10:00:00.000Z",
    delivered_at: status === "Delivered" ? "2026-12-20T12:00:00.000Z" : null,
  };
}

describe("customerRetention analytics engine", () => {
  it("groups repeat customers by normalized phone, computes retention & revenue share, and excludes Returned jobs", () => {
    const jobs: RepairJob[] = [
      // Customer 1: 4 visits (VIP, B2B) -> revenue 4000, profit 2800
      makeJob("MD-1", "Bhai Bhai Telecom", "01711-000111", 1000, 300, {
        customer_type: "B2B",
        created_at: "2026-12-01T10:00:00.000Z",
      }),
      makeJob("MD-2", "Bhai Bhai Telecom", "+8801711000111", 1000, 300, {
        customer_type: "B2B",
        created_at: "2026-12-05T10:00:00.000Z",
      }),
      makeJob("MD-3", "Bhai Bhai Telecom", "01711000111", 1000, 300, {
        customer_type: "B2B",
        created_at: "2026-12-10T10:00:00.000Z",
      }),
      makeJob("MD-4", "Bhai Bhai Telecom", "01711000111", 1000, 300, {
        customer_type: "B2B",
        created_at: "2026-12-29T10:00:00.000Z",
      }),
      // Customer 2: 2 visits (Regular) -> revenue 2000, profit 1400
      makeJob("MD-5", "Karim Mia", "01812000222", 1200, 400),
      makeJob("MD-6", "Karim Mia", "01812000222", 800, 200),
      // Customer 3: 1 visit (Once) -> revenue 1000, profit 700
      makeJob("MD-7", "Rahim", "01913000333", 1000, 300),
      // Returned job -> excluded
      makeJob("MD-8", "Returned User", "01614000444", 3000, 0, {
        status: "Returned",
      }),
    ];

    const report = computeCustomerRetentionReport(jobs, 5);
    expect(report.uniqueCustomerCount).toBe(3);
    expect(report.repeatCustomerCount).toBe(2);
    expect(report.repeatRatePct).toBe(67);
    expect(report.totalRevenue).toBe(7000);
    expect(report.repeatRevenue).toBe(6000);
    expect(report.repeatRevenueSharePct).toBe(86);
    expect(report.repeatProfit).toBe(4200);

    const vip = report.cohorts.find((c) => c.key === "vip");
    expect(vip?.customerCount).toBe(1);
    expect(vip?.jobCount).toBe(4);

    expect(report.topRepeatCustomers).toHaveLength(2);
    expect(report.topRepeatCustomers[0].name).toBe("Bhai Bhai Telecom");
    expect(report.topRepeatCustomers[0].lastVisitDate).toBe("2026-12-29");
  });

  it("handles empty job lists gracefully", () => {
    const report = computeCustomerRetentionReport([]);
    expect(report.uniqueCustomerCount).toBe(0);
    expect(report.repeatRatePct).toBe(0);
    expect(report.avgVisitsPerCustomer).toBe(0);
    expect(report.cohorts).toHaveLength(3);
  });

  it("exports UTF-8 BOM CSV with cohort breakdown", () => {
    const report = computeCustomerRetentionReport([
      makeJob("MD-1", "Test", "01700000000", 1500, 500),
    ]);
    const csv = buildCustomerRetentionCsv(report);
    expect(csv.startsWith("\uFEFFCohort,Visits Range,Customers,")).toBe(true);
    expect(csv).toContain("1,100,1,1500,1000,100");
  });
});

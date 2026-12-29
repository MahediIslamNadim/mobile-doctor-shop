import { describe, expect, it } from "vitest";
import {
  computeDeviceProfitability,
  detectDeviceBrand,
} from "../deviceAnalytics";
import { JobEvent, RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-4001",
    created_at: "2026-12-25T06:00:00.000Z",
    delivered_at: "2026-12-26T06:00:00.000Z",
    customer_name: "নাদিম",
    customer_phone: "01711223344",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-4001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge: 2400,
    parts_cost: 1400,
    paid_amount: 2400,
    due_amount: 0,
    net_profit: 1000,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("deviceAnalytics helpers", () => {
  it("detects common Bangladesh smartphone brands accurately", () => {
    expect(detectDeviceBrand("Redmi Note 12 Pro")).toBe("Xiaomi / Redmi");
    expect(detectDeviceBrand("Samsung Galaxy A52")).toBe("Samsung");
    expect(detectDeviceBrand("iPhone 13 Pro Max")).toBe("iPhone / Apple");
    expect(detectDeviceBrand("Poco X3 Pro")).toBe("Poco");
    expect(detectDeviceBrand("Infinix Hot 30i")).toBe("Tecno / Infinix / Itel");
    expect(detectDeviceBrand("Realme C55")).toBe("Oppo / Realme");
    expect(detectDeviceBrand("Vivo Y22")).toBe("Vivo");
    expect(detectDeviceBrand("Symphony Z60")).toBe("Symphony / Walton");
    expect(detectDeviceBrand("Custom Feature Phone")).toBe("অন্যান্য (Other)");
  });

  it("computes brand/model profitability, return rates, and warranty claims with period filtering", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-1",
        device_model: "Redmi Note 12",
        service_charge: 2400,
        parts_cost: 1400,
        net_profit: 1000,
      }),
      makeJob({
        id: "MD-2",
        device_model: "Redmi Note 12",
        status: "Returned",
        service_charge: 2000, // excluded from revenue & profit
        net_profit: 800,
      }),
      makeJob({
        id: "MD-3",
        device_model: "Samsung A52",
        service_charge: 3500,
        parts_cost: 2000,
        net_profit: 1500,
      }),
      makeJob({
        id: "MD-4",
        created_at: "2026-11-10T06:00:00.000Z", // different month
        device_model: "iPhone 11",
        service_charge: 5000,
        parts_cost: 2500,
        net_profit: 2500,
      }),
    ];

    const events: Record<string, JobEvent[]> = {
      "MD-1": [
        {
          id: "ev-1",
          job_id: "MD-1",
          created_at: "2026-12-28T06:00:00.000Z",
          type: "warranty_claim",
          note: "Touch issue checked",
        },
      ],
    };

    const decReport = computeDeviceProfitability(jobs, events, "2026-12", "2026-12-30");
    expect(decReport.totalJobs).toBe(3);
    expect(decReport.deliveredCount).toBe(2);
    expect(decReport.returnedCount).toBe(1);
    expect(decReport.warrantyClaimCount).toBe(1);
    expect(decReport.successRatePct).toBe(66.7);
    expect(decReport.returnRatePct).toBe(33.3);
    expect(decReport.warrantyClaimRatePct).toBe(50);

    // Samsung highest net profit in Dec (1500 vs Redmi 1000)
    expect(decReport.topBrand?.brand).toBe("Samsung");
    expect(decReport.brands[0].netProfit).toBe(1500);
    expect(decReport.brands[1].brand).toBe("Xiaomi / Redmi");
    expect(decReport.brands[1].returnRatePct).toBe(50);
    expect(decReport.brands[1].warrantyClaims).toBe(1);

    // All-time includes Nov iPhone 11
    const allReport = computeDeviceProfitability(jobs, events, "ALL", "2026-12-30");
    expect(allReport.totalJobs).toBe(4);
    expect(allReport.topBrand?.brand).toBe("iPhone / Apple");
  });
});

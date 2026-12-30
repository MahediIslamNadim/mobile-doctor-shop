import { describe, expect, it } from "vitest";
import {
  buildBenchBoardState,
  computeJobAgeDays,
  getStageTransitions,
} from "../benchBoard";
import { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-30T10:00:00.000Z",
    delivered_at: null,
    customer_name: "রহিম উদ্দিন",
    customer_phone: "01711000001",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Pending",
    service_charge: 2200,
    parts_cost: 1400,
    paid_amount: 500,
    due_amount: 1700,
    net_profit: 800,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("benchBoard engine", () => {
  it("computes calendar age days and stage transitions accurately", () => {
    expect(computeJobAgeDays("2026-12-28T09:00:00.000Z", "2026-12-31")).toBe(3);
    expect(computeJobAgeDays("2026-12-31T08:00:00.000Z", "2026-12-31")).toBe(0);
    expect(getStageTransitions("Pending")).toEqual({
      prevStage: null,
      nextStage: "Working",
    });
    expect(getStageTransitions("Working")).toEqual({
      prevStage: "Pending",
      nextStage: "Ready",
    });
    expect(getStageTransitions("Ready")).toEqual({
      prevStage: "Working",
      nextStage: "Delivered",
    });
  });

  it("groups active jobs by stage oldest-first and computes KPIs", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-1001", status: "Pending", created_at: "2026-12-30T10:00:00.000Z" }),
      makeJob({ id: "MD-1002", status: "Pending", created_at: "2026-12-27T10:00:00.000Z", customer_type: "B2B" }),
      makeJob({ id: "MD-1003", status: "Working", created_at: "2026-12-28T10:00:00.000Z", service_charge: 3000 }),
      makeJob({ id: "MD-1004", status: "Ready", created_at: "2026-12-29T10:00:00.000Z", due_amount: 1500, service_charge: 2000 }),
      makeJob({ id: "MD-1005", status: "Delivered", delivered_at: "2026-12-31T04:00:00.000Z" }),
      makeJob({ id: "MD-1006", status: "Returned" }),
    ];

    const state = buildBenchBoardState(jobs, "2026-12-31", {
      query: "",
      customerType: "ALL",
      onlyUrgent: false,
    });

    expect(state.totalActiveCount).toBe(4);
    expect(state.columns.Pending.map((c) => c.job.id)).toEqual(["MD-1002", "MD-1001"]);
    expect(state.columns.Working.map((c) => c.job.id)).toEqual(["MD-1003"]);
    expect(state.columns.Ready.map((c) => c.job.id)).toEqual(["MD-1004"]);
    expect(state.urgentCount).toBe(3); // MD-1002 (4d), MD-1003 (3d), MD-1004 (2d)
    expect(state.readyReceivableTotal).toBe(1500);
    expect(state.deliveredToday.map((j) => j.id)).toEqual(["MD-1005"]);
  });

  it("applies customerType, onlyUrgent, and search query filters", () => {
    const jobs: RepairJob[] = [
      makeJob({ id: "MD-2001", status: "Pending", customer_type: "B2B", device_model: "iPhone 13", created_at: "2026-12-27T08:00:00.000Z" }),
      makeJob({ id: "MD-2002", status: "Working", customer_type: "Retail", device_model: "Samsung A12", created_at: "2026-12-31T08:00:00.000Z" }),
    ];

    const b2bOnly = buildBenchBoardState(jobs, "2026-12-31", {
      query: "iphone",
      customerType: "B2B",
      onlyUrgent: true,
    });
    expect(b2bOnly.totalActiveCount).toBe(1);
    expect(b2bOnly.columns.Pending[0].job.id).toBe("MD-2001");
  });
});

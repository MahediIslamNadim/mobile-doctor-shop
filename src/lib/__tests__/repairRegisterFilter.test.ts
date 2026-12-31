import { describe, expect, it } from "vitest";
import {
  buildRepairRegisterCsv,
  computeRepairRegisterTotals,
  filterAndSortRepairJobs,
  resolveRepairDateRange,
} from "../repairRegisterFilter";
import { RepairJob } from "../types";

function makeJob(overrides: Partial<RepairJob>): RepairJob {
  const service_charge = overrides.service_charge ?? 2000;
  const parts_cost = overrides.parts_cost ?? 800;
  const paid_amount = overrides.paid_amount ?? 2000;
  return {
    id: "MD-1001",
    created_at: "2026-12-31T06:00:00.000Z",
    delivered_at: "2026-12-31T10:00:00.000Z",
    customer_name: "করিম মিয়া",
    customer_phone: "01711000111",
    customer_type: "Retail",
    device_model: "Redmi Note 11",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Delivered",
    service_charge,
    parts_cost,
    paid_amount,
    due_amount: Math.max(0, service_charge - paid_amount),
    net_profit: service_charge - parts_cost,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

const SAMPLE_JOBS: RepairJob[] = [
  makeJob({
    id: "MD-1001",
    created_at: "2026-11-20T06:00:00.000Z",
    delivered_at: "2026-11-20T10:00:00.000Z",
    customer_name: "ভাই ভাই টেলিকম",
    customer_type: "B2B",
    service_charge: 4000,
    parts_cost: 1500,
    paid_amount: 1000,
    status: "Delivered",
  }),
  makeJob({
    id: "MD-1002",
    created_at: "2026-12-27T06:00:00.000Z",
    delivered_at: null,
    customer_name: "রহিম",
    customer_type: "Retail",
    service_charge: 1500,
    parts_cost: 500,
    paid_amount: 1000,
    status: "Working",
  }),
  makeJob({
    id: "MD-1003",
    created_at: "2026-12-31T08:00:00.000Z",
    delivered_at: "2026-12-31T10:00:00.000Z",
    customer_name: "=SUM(A1:A2) সেলিম",
    customer_type: "Retail",
    service_charge: 2500,
    parts_cost: 700,
    paid_amount: 2500,
    status: "Delivered",
  }),
];

describe("repairRegisterFilter", () => {
  it("resolves TODAY, LAST_7_DAYS, THIS_MONTH, LAST_MONTH, and reversed CUSTOM ranges", () => {
    expect(resolveRepairDateRange("TODAY", "", "", "2026-12-31")).toEqual({
      from: "2026-12-31",
      to: "2026-12-31",
    });
    expect(resolveRepairDateRange("LAST_7_DAYS", "", "", "2026-12-31")).toEqual(
      {
        from: "2026-12-25",
        to: "2026-12-31",
      }
    );
    expect(resolveRepairDateRange("THIS_MONTH", "", "", "2026-12-31")).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(resolveRepairDateRange("LAST_MONTH", "", "", "2026-12-31")).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(
      resolveRepairDateRange("CUSTOM", "2026-12-31", "2026-12-10", "2026-12-31")
    ).toEqual({
      from: "2026-12-10",
      to: "2026-12-31",
    });
  });

  it("filters by date preset, status, type, and dueOnly", () => {
    const todayJobs = filterAndSortRepairJobs(SAMPLE_JOBS, {
      periodPreset: "TODAY",
      today: "2026-12-31",
    });
    expect(todayJobs.map((j) => j.id)).toEqual(["MD-1003"]);

    const last7Jobs = filterAndSortRepairJobs(SAMPLE_JOBS, {
      periodPreset: "LAST_7_DAYS",
      today: "2026-12-31",
    });
    expect(last7Jobs.map((j) => j.id)).toEqual(["MD-1003", "MD-1002"]);

    const b2bDue = filterAndSortRepairJobs(SAMPLE_JOBS, {
      typeFilter: "B2B",
      dueOnly: true,
      today: "2026-12-31",
    });
    expect(b2bDue.map((j) => j.id)).toEqual(["MD-1001"]);
  });

  it("sorts jobs by newest, oldest, highest_due, highest_bill, and highest_profit", () => {
    expect(
      filterAndSortRepairJobs(SAMPLE_JOBS, { sortBy: "newest" }).map((j) => j.id)
    ).toEqual(["MD-1003", "MD-1002", "MD-1001"]);

    expect(
      filterAndSortRepairJobs(SAMPLE_JOBS, { sortBy: "oldest" }).map((j) => j.id)
    ).toEqual(["MD-1001", "MD-1002", "MD-1003"]);

    expect(
      filterAndSortRepairJobs(SAMPLE_JOBS, { sortBy: "highest_due" }).map(
        (j) => j.id
      )
    ).toEqual(["MD-1001", "MD-1002", "MD-1003"]);

    expect(
      filterAndSortRepairJobs(SAMPLE_JOBS, { sortBy: "highest_bill" }).map(
        (j) => j.id
      )
    ).toEqual(["MD-1001", "MD-1003", "MD-1002"]);

    expect(
      filterAndSortRepairJobs(SAMPLE_JOBS, { sortBy: "highest_profit" }).map(
        (j) => j.id
      )
    ).toEqual(["MD-1001", "MD-1003", "MD-1002"]);
  });

  it("computes register totals and exports sanitized UTF-8 BOM CSV", () => {
    const totals = computeRepairRegisterTotals(SAMPLE_JOBS);
    expect(totals).toEqual({
      bill: 8000,
      parts: 2700,
      paid: 4500,
      due: 3500,
      profit: 5300,
    });

    const csv = buildRepairRegisterCsv(SAMPLE_JOBS, "2026-12-31T12:00:00.000Z");
    expect(csv.startsWith("\uFEFFJob ID,Seal Code,Created Date,")).toBe(true);
    expect(csv).toContain("'=SUM(A1:A2) সেলিম");
  });
});

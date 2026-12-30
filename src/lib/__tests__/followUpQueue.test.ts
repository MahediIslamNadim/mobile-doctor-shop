import { describe, expect, it } from "vitest";
import {
  buildFollowUpQueueCsv,
  buildFollowUpWhatsAppMessage,
  computeFollowUpQueue,
  normalizeBangladeshPhone,
} from "../followUpQueue";
import { RepairJob } from "../types";

const SHOP_CONTACT = {
  shop_name: "Mobile Doctor",
  shop_location: "কদমচাল বাজার",
  shop_phone: "01711000000",
};

function makeJob(overrides: Partial<RepairJob> = {}): RepairJob {
  return {
    id: "MD-1001",
    created_at: "2026-12-28T10:00:00.000Z",
    delivered_at: null,
    customer_name: "রহিম মিয়া",
    customer_phone: "01712345678",
    customer_type: "Retail",
    device_model: "Redmi Note 12",
    problem: "Display Change",
    imei: "",
    seal_code: "MD-1001",
    device_color_mark: "",
    photo_url: "",
    status: "Ready",
    service_charge: 2200,
    parts_cost: 1200,
    paid_amount: 500,
    due_amount: 1700,
    net_profit: 1000,
    warranty_days: 30,
    warranty_expires_at: null,
    warranty_condition: "",
    notes: "",
    ...overrides,
  };
}

describe("normalizeBangladeshPhone", () => {
  it("normalizes local 01X, +8801X, and spaced BD numbers", () => {
    expect(normalizeBangladeshPhone("01712-345 678")).toBe("8801712345678");
    expect(normalizeBangladeshPhone("+880 1811 223344")).toBe("8801811223344");
    expect(normalizeBangladeshPhone("1911223344")).toBe("8801911223344");
  });

  it("returns null for empty or too-short numbers", () => {
    expect(normalizeBangladeshPhone("")).toBeNull();
    expect(normalizeBangladeshPhone("01712")).toBeNull();
  });
});

describe("computeFollowUpQueue", () => {
  const now = new Date("2026-12-30T12:00:00.000Z");

  it("categorizes Ready, Unclaimed Stale, Expiring Warranty, and Returned jobs accurately", () => {
    const jobs: RepairJob[] = [
      // Ready 2 days ago -> READY_PICKUP (HIGH due to due_amount > 0)
      makeJob({
        id: "MD-2001",
        status: "Ready",
        created_at: "2026-12-28T10:00:00.000Z",
        due_amount: 1200,
      }),
      // Ready 10 days ago -> UNCLAIMED_STALE (HIGH)
      makeJob({
        id: "MD-2002",
        status: "Ready",
        created_at: "2026-12-20T08:00:00.000Z",
        due_amount: 800,
      }),
      // Delivered, warranty expires in 2 days -> WARRANTY_EXPIRING (MEDIUM)
      makeJob({
        id: "MD-2003",
        status: "Delivered",
        delivered_at: "2026-12-02T10:00:00.000Z",
        warranty_days: 30,
        warranty_expires_at: "2027-01-01T10:00:00.000Z",
        due_amount: 0,
      }),
      // Delivered, warranty expires in 20 days -> excluded
      makeJob({
        id: "MD-2004",
        status: "Delivered",
        delivered_at: "2026-12-20T10:00:00.000Z",
        warranty_days: 30,
        warranty_expires_at: "2027-01-19T10:00:00.000Z",
        due_amount: 0,
      }),
      // Returned 3 days ago -> RETURNED_PICKUP (LOW)
      makeJob({
        id: "MD-2005",
        status: "Returned",
        created_at: "2026-12-27T10:00:00.000Z",
        due_amount: 0,
      }),
      // Working on bench -> excluded (handled by Bench Monitor)
      makeJob({
        id: "MD-2006",
        status: "Working",
        created_at: "2026-12-25T10:00:00.000Z",
        due_amount: 1500,
      }),
    ];

    const summary = computeFollowUpQueue(jobs, SHOP_CONTACT, { now });

    expect(summary.totalCount).toBe(4);
    expect(summary.unclaimedStaleCount).toBe(1);
    expect(summary.readyPickupCount).toBe(1);
    expect(summary.warrantyExpiringCount).toBe(1);
    expect(summary.returnedPickupCount).toBe(1);
    expect(summary.totalPendingDueOnReady).toBe(2000);

    // Ordering: UNCLAIMED_STALE first, then READY_PICKUP, then WARRANTY_EXPIRING, then RETURNED_PICKUP
    expect(summary.items.map((i) => i.job.id)).toEqual([
      "MD-2002",
      "MD-2001",
      "MD-2003",
      "MD-2005",
    ]);
    expect(summary.items[0].whatsappUrl).toContain("https://wa.me/8801712345678?text=");
    expect(summary.items[0].telHref).toBe("tel:01712345678");
  });

  it("excludes expired warranties and old returned jobs beyond lookback window", () => {
    const jobs: RepairJob[] = [
      makeJob({
        id: "MD-3001",
        status: "Delivered",
        warranty_days: 7,
        warranty_expires_at: "2026-12-28T00:00:00.000Z",
      }),
      makeJob({
        id: "MD-3002",
        status: "Returned",
        created_at: "2026-12-10T00:00:00.000Z",
      }),
    ];

    const summary = computeFollowUpQueue(jobs, SHOP_CONTACT, { now });
    expect(summary.totalCount).toBe(0);
    expect(summary.items).toEqual([]);
  });
});

describe("buildFollowUpWhatsAppMessage & buildFollowUpQueueCsv", () => {
  it("formats WhatsApp message with shop info, job id, and due amount", () => {
    const job = makeJob({
      id: "MD-4001",
      customer_name: "করিম সাহেব",
      device_model: "Samsung A54",
      due_amount: 1500,
      service_charge: 2500,
    });

    const msg = buildFollowUpWhatsAppMessage(job, "READY_PICKUP", 2, SHOP_CONTACT);
    expect(msg).toContain("করিম সাহেব");
    expect(msg).toContain("MD-4001");
    expect(msg).toContain("Samsung A54");
    expect(msg).toContain("৳1,500");
    expect(msg).toContain("Mobile Doctor");
  });

  it("exports UTF-8 BOM CSV with escaped values", () => {
    const job = makeJob({
      id: "MD-5001",
      customer_name: 'Karim, "VIP"',
      due_amount: 950,
    });
    const summary = computeFollowUpQueue([job], SHOP_CONTACT, {
      now: new Date("2026-12-30T12:00:00.000Z"),
    });
    const csv = buildFollowUpQueueCsv(summary.items);

    expect(csv.startsWith("\uFEFFJob ID,Customer,Phone")).toBe(true);
    expect(csv).toContain('"Karim, ""VIP"""');
    expect(csv).toContain("MD-5001");
    expect(csv).toContain("950");
  });
});

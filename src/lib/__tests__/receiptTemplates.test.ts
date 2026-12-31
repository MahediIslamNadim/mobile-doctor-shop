import { describe, expect, it } from "vitest";
import {
  buildReceiptWhatsAppUrl,
  buildSealQrPayload,
  generateSealMatrix,
  renderWhatsAppTemplate,
} from "../receiptTemplates";
import {
  DEFAULT_BUDGET_RULES,
  DEFAULT_WARRANTY_CONDITION,
  RepairJob,
  ShopSettings,
} from "../types";

const baseSettings: ShopSettings = {
  rules: DEFAULT_BUDGET_RULES,
  microscope_goal: 25000,
  microscope_starting_fund: 0,
  next_job_number: 1020,
  next_tx_number: 2020,
  shop_name: "Mobile Doctor",
  shop_location: "Kodomchal Bazar, Austagram, Kishoreganj",
  shop_map_url: "https://maps.app.goo.gl/P89XnwHCfN6ReppS7",
  shop_phone: "01700000000",
  default_warranty_condition: DEFAULT_WARRANTY_CONDITION,
  thermal_paper_width: "58mm",
};

const baseJob: RepairJob = {
  id: "MD-1015",
  created_at: "2026-12-20T06:00:00.000Z",
  delivered_at: "2026-12-21T06:00:00.000Z",
  customer_name: "কামরুল হাসান",
  customer_phone: "01712-345678",
  customer_type: "Retail",
  device_model: "Redmi Note 12",
  problem: "Display Change",
  imei: "",
  seal_code: "SEAL-1015",
  device_color_mark: "",
  photo_url: "",
  status: "Delivered",
  service_charge: 3200,
  parts_cost: 2000,
  paid_amount: 2500,
  due_amount: 700,
  net_profit: 1200,
  warranty_days: 30,
  warranty_expires_at: "2027-01-20T06:00:00.000Z",
  warranty_condition: DEFAULT_WARRANTY_CONDITION,
  notes: "",
};

describe("Thermal sticker & WhatsApp template helpers", () => {
  it("renders default WhatsApp receipt template with job and shop values", () => {
    const rendered = renderWhatsAppTemplate(undefined, baseJob, baseSettings);
    expect(rendered).toContain("কামরুল হাসান");
    expect(rendered).toContain("MD-1015");
    expect(rendered).toContain("SEAL-1015");
    expect(rendered).toContain("Redmi Note 12");
    expect(rendered).toContain("30 দিন");
    expect(rendered).toContain("2026-12-21");
    expect(rendered).toContain("https://maps.app.goo.gl/P89XnwHCfN6ReppS7");
  });

  it("supports custom WhatsApp receipt templates", () => {
    const custom = "হ্যালো {{customer_name}} — {{job_id}} ({{seal_code}}) বাকি {{due_amount}}";
    const rendered = renderWhatsAppTemplate(custom, baseJob, baseSettings);
    expect(rendered).toContain("হ্যালো কামরুল হাসান — MD-1015 (SEAL-1015)");
    expect(rendered).not.toContain("{{");
  });

  it("builds a valid Bangladesh wa.me URL", () => {
    const url = buildReceiptWhatsAppUrl(baseJob, baseSettings);
    expect(url.startsWith("https://wa.me/8801712345678?text=")).toBe(true);
  });

  it("generates a deterministic 21x21 seal matrix with corner finder squares", () => {
    const payloadA = buildSealQrPayload(baseJob, baseSettings);
    const payloadB = buildSealQrPayload({ ...baseJob, id: "MD-9999" }, baseSettings);

    const m1 = generateSealMatrix(payloadA);
    const m2 = generateSealMatrix(payloadA);
    const m3 = generateSealMatrix(payloadB);

    expect(m1.length).toBe(21);
    expect(m1[0].length).toBe(21);
    expect(m1[0][0]).toBe(true);
    expect(m1[3][3]).toBe(true);
    expect(m1).toEqual(m2);
    expect(m1).not.toEqual(m3);
  });
});

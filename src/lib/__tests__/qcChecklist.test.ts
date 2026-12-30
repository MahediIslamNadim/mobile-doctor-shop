import { describe, expect, it } from "vitest";
import {
  QC_CHECKPOINTS,
  applyQcPreset,
  buildQcPrintHtml,
  buildQcWhatsAppText,
  buildQcWhatsAppUrl,
  computeQcSummary,
  copyIntakeToDelivery,
  createEmptyQcRecord,
  normalizeBdPhoneForWhatsApp,
} from "../qcChecklist";
import { RepairJob } from "../types";

const sampleJob: RepairJob = {
  id: "MD-2026-0412",
  created_at: "2026-12-30T10:00:00.000Z",
  delivered_at: null,
  customer_name: "রাশেদ মিয়া",
  customer_phone: "01712345678",
  customer_type: "Retail",
  device_model: "Redmi Note 11",
  problem: "Display Broken & Charging Slow",
  imei: "",
  seal_code: "MD-412A",
  device_color_mark: "Black frame, minor scratch",
  photo_url: "",
  status: "Ready",
  service_charge: 2800,
  parts_cost: 1600,
  paid_amount: 1000,
  due_amount: 1800,
  net_profit: 1200,
  warranty_days: 7,
  warranty_expires_at: null,
  warranty_condition: "ডিসপ্লে ভাঙা বা পানির ক্ষতি বাদে ৭ দিন",
  notes: "",
};

describe("qcChecklist engine", () => {
  it("initializes all 12 checkpoints as unchecked", () => {
    const rec = createEmptyQcRecord(sampleJob.id, "2026-12-30T10:00:00.000Z");
    const summary = computeQcSummary(rec);
    expect(summary.totalCheckpoints).toBe(QC_CHECKPOINTS.length);
    expect(summary.intakeChecked).toBe(0);
    expect(summary.deliveryChecked).toBe(0);
    expect(summary.readyForDelivery).toBe(false);
  });

  it("applies all_pass and dead_phone presets accurately", () => {
    const base = createEmptyQcRecord(sampleJob.id);
    const dead = applyQcPreset(base, "intake", "dead_phone");
    expect(dead.intake.power_battery).toBe("fail");
    expect(dead.intake.display_touch).toBe("fail");
    expect(dead.intake.body_sim_tray).toBe("pass");
    expect(dead.intake.cameras_flash).toBe("na");

    const allPass = applyQcPreset(dead, "delivery", "all_pass");
    const summary = computeQcSummary(allPass);
    expect(summary.deliveryPass).toBe(QC_CHECKPOINTS.length);
    expect(summary.fixedItems.map((i) => i.id)).toEqual([
      "display_touch",
      "power_battery",
    ]);
    expect(summary.regressions).toHaveLength(0);
    expect(summary.readyForDelivery).toBe(true);
  });

  it("copies intake to delivery and flags regressions when an intake-pass item fails at delivery", () => {
    const base = applyQcPreset(createEmptyQcRecord(sampleJob.id), "intake", "all_pass");
    const copied = copyIntakeToDelivery(base);
    copied.delivery.mic_call = "fail";

    const summary = computeQcSummary(copied);
    expect(summary.regressions).toHaveLength(1);
    expect(summary.regressions[0].id).toBe("mic_call");
    expect(summary.readyForDelivery).toBe(false);
  });

  it("normalizes Bangladesh phone numbers and builds WhatsApp URL and message", () => {
    expect(normalizeBdPhoneForWhatsApp("01712-345678")).toBe("8801712345678");
    expect(normalizeBdPhoneForWhatsApp("+8801812345678")).toBe("8801812345678");

    const rec = applyQcPreset(createEmptyQcRecord(sampleJob.id), "delivery", "all_pass");
    rec.intake.display_touch = "fail";
    rec.deliveryNote = "অরিজিনাল ডিসপ্লে ও সিল লাগানো হয়েছে।";

    const shop = {
      shop_name: "Mobile Doctor",
      shop_location: "কদমচাল বাজার",
      shop_phone: "01700000000",
    };

    const text = buildQcWhatsAppText(sampleJob, rec, shop);
    expect(text).toContain("MD-2026-0412");
    expect(text).toContain("MD-412A");
    expect(text).toContain("অরিজিনাল ডিসপ্লে ও সিল লাগানো হয়েছে।");

    const url = buildQcWhatsAppUrl(sampleJob, rec, shop);
    expect(url).toContain("https://wa.me/8801712345678?text=");
  });

  it("builds HTML-escaped printable QC slip with signature sections", () => {
    const rec = applyQcPreset(createEmptyQcRecord(sampleJob.id), "delivery", "all_pass");
    rec.intakeNote = "<script>alert(1)</script> স্ক্র্যাচ আছে";
    const html = buildQcPrintHtml(sampleJob, rec, {
      shop_name: "Mobile Doctor",
      shop_location: "কদমচাল বাজার",
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("MD-412A");
    expect(html).toContain("টেকনিশিয়ান QC স্বাক্ষর");
  });
});

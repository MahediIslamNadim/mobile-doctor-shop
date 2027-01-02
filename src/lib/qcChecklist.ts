import { extractAsciiDigits } from "./textNormalize";
import { RepairJob } from "./types";
import { todayDateKey } from "./format";

export type QcStatus = "pass" | "fail" | "na" | "unchecked";
export type QcStage = "intake" | "delivery";

export interface QcCheckpoint {
  id: string;
  group: string;
  labelBn: string;
  labelEn: string;
}

export interface JobQcRecord {
  jobId: string;
  intake: Record<string, QcStatus>;
  delivery: Record<string, QcStatus>;
  intakeNote: string;
  deliveryNote: string;
  technicianName: string;
  updatedAt: string;
}

export interface QcSummary {
  totalCheckpoints: number;
  intakeChecked: number;
  intakePass: number;
  intakeFail: number;
  intakeNa: number;
  intakeCompletionPct: number;
  deliveryChecked: number;
  deliveryPass: number;
  deliveryFail: number;
  deliveryNa: number;
  deliveryCompletionPct: number;
  regressions: QcCheckpoint[];
  fixedItems: QcCheckpoint[];
  readyForDelivery: boolean;
}

export interface ShopQcIdentity {
  shop_name: string;
  shop_location?: string;
  shop_phone?: string;
}

export const QC_STORAGE_KEY = "mobile_doctor_qc_checklists_v1";

export const QC_STATUS_LABELS: Record<QcStatus, string> = {
  pass: "ভালো",
  fail: "নষ্ট",
  na: "চেক সম্ভব নয়",
  unchecked: "চেক বাকি",
};

export const QC_CHECKPOINTS: QcCheckpoint[] = [
  {
    id: "display_touch",
    group: "ডিসপ্লে ও পাওয়ার",
    labelBn: "ডিসপ্লে, কালার ও টাচ রেসপন্স",
    labelEn: "Display & Touch",
  },
  {
    id: "power_battery",
    group: "ডিসপ্লে ও পাওয়ার",
    labelBn: "পাওয়ার অন ও ব্যাটারি ব্যাকআপ",
    labelEn: "Power & Battery",
  },
  {
    id: "charging_port",
    group: "ডিসপ্লে ও পাওয়ার",
    labelBn: "চার্জিং পোর্ট ও ফাস্ট চার্জিং",
    labelEn: "Charging Port",
  },
  {
    id: "ear_loud_speaker",
    group: "অডিও ও ক্যামেরা",
    labelBn: "ইয়ারপিস ও লাউডস্পিকার সাউন্ড",
    labelEn: "Earpiece & Speaker",
  },
  {
    id: "mic_call",
    group: "অডিও ও ক্যামেরা",
    labelBn: "মাইক্রোফোন ও কল কোয়ালিটি",
    labelEn: "Microphone & Call",
  },
  {
    id: "cameras_flash",
    group: "অডিও ও ক্যামেরা",
    labelBn: "ফ্রন্ট/ব্যাক ক্যামেরা ও ফ্ল্যাশ",
    labelEn: "Cameras & Flash",
  },
  {
    id: "network_sim",
    group: "নেটওয়ার্ক ও সেন্সর",
    labelBn: "সিম রিডার ও মোবাইল নেটওয়ার্ক",
    labelEn: "SIM & Network",
  },
  {
    id: "wifi_bt",
    group: "নেটওয়ার্ক ও সেন্সর",
    labelBn: "ওয়াই-ফাই, ব্লুটুথ ও হটস্পট",
    labelEn: "Wi-Fi & Bluetooth",
  },
  {
    id: "biometric",
    group: "নেটওয়ার্ক ও সেন্সর",
    labelBn: "ফিঙ্গারপ্রিন্ট / ফেস আইডি ও প্রক্সিমিটি",
    labelEn: "Biometric & Sensors",
  },
  {
    id: "buttons_vibrate",
    group: "বডি ও ফিনিশিং",
    labelBn: "পাওয়ার/ভলিউম বাটন ও ভাইব্রেশন",
    labelEn: "Buttons & Vibration",
  },
  {
    id: "body_sim_tray",
    group: "বডি ও ফিনিশিং",
    labelBn: "ব্যাক শেল, ফ্রেম ও সিম ট্রে",
    labelEn: "Frame, Back & SIM Tray",
  },
  {
    id: "screws_seal",
    group: "বডি ও ফিনিশিং",
    labelBn: "সব স্ক্রু, গ্লু ফিনিশিং ও ওয়ারেন্টি সিল",
    labelEn: "Screws, Glue & Seal",
  },
];

function buildBlankMap(status: QcStatus = "unchecked"): Record<string, QcStatus> {
  const map: Record<string, QcStatus> = {};
  for (const cp of QC_CHECKPOINTS) {
    map[cp.id] = status;
  }
  return map;
}

export function createEmptyQcRecord(
  jobId: string,
  nowIso: string = new Date().toISOString()
): JobQcRecord {
  return {
    jobId,
    intake: buildBlankMap("unchecked"),
    delivery: buildBlankMap("unchecked"),
    intakeNote: "",
    deliveryNote: "",
    technicianName: "",
    updatedAt: nowIso,
  };
}

export function applyQcPreset(
  record: JobQcRecord,
  stage: QcStage,
  preset: "all_pass" | "dead_phone" | "clear",
  nowIso: string = new Date().toISOString()
): JobQcRecord {
  const nextStage: Record<string, QcStatus> = {};
  for (const cp of QC_CHECKPOINTS) {
    if (preset === "all_pass") {
      nextStage[cp.id] = "pass";
    } else if (preset === "clear") {
      nextStage[cp.id] = "unchecked";
    } else {
      // dead_phone: power & display marked fail, body/sim tray left unchecked, rest untestable (na)
      if (cp.id === "power_battery" || cp.id === "display_touch") {
        nextStage[cp.id] = "fail";
      } else if (cp.id === "body_sim_tray") {
        nextStage[cp.id] = "pass";
      } else {
        nextStage[cp.id] = "na";
      }
    }
  }
  return {
    ...record,
    [stage]: nextStage,
    updatedAt: nowIso,
  };
}

export function copyIntakeToDelivery(
  record: JobQcRecord,
  nowIso: string = new Date().toISOString()
): JobQcRecord {
  const nextDelivery: Record<string, QcStatus> = {};
  for (const cp of QC_CHECKPOINTS) {
    nextDelivery[cp.id] = record.intake[cp.id] ?? "unchecked";
  }
  return {
    ...record,
    delivery: nextDelivery,
    updatedAt: nowIso,
  };
}

export function computeQcSummary(record: JobQcRecord): QcSummary {
  const totalCheckpoints = QC_CHECKPOINTS.length;
  let intakePass = 0;
  let intakeFail = 0;
  let intakeNa = 0;
  let deliveryPass = 0;
  let deliveryFail = 0;
  let deliveryNa = 0;
  const regressions: QcCheckpoint[] = [];
  const fixedItems: QcCheckpoint[] = [];

  for (const cp of QC_CHECKPOINTS) {
    const inVal = record.intake[cp.id] ?? "unchecked";
    const delVal = record.delivery[cp.id] ?? "unchecked";

    if (inVal === "pass") intakePass += 1;
    else if (inVal === "fail") intakeFail += 1;
    else if (inVal === "na") intakeNa += 1;

    if (delVal === "pass") deliveryPass += 1;
    else if (delVal === "fail") deliveryFail += 1;
    else if (delVal === "na") deliveryNa += 1;

    if (inVal === "pass" && delVal === "fail") {
      regressions.push(cp);
    }
    if (inVal === "fail" && delVal === "pass") {
      fixedItems.push(cp);
    }
  }

  const intakeChecked = intakePass + intakeFail + intakeNa;
  const deliveryChecked = deliveryPass + deliveryFail + deliveryNa;

  return {
    totalCheckpoints,
    intakeChecked,
    intakePass,
    intakeFail,
    intakeNa,
    intakeCompletionPct: Math.round((intakeChecked / totalCheckpoints) * 100),
    deliveryChecked,
    deliveryPass,
    deliveryFail,
    deliveryNa,
    deliveryCompletionPct: Math.round((deliveryChecked / totalCheckpoints) * 100),
    regressions,
    fixedItems,
    readyForDelivery:
      deliveryChecked === totalCheckpoints && regressions.length === 0,
  };
}

export function loadAllQcRecords(): Record<string, JobQcRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(QC_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, JobQcRecord>;
  } catch {
    return {};
  }
}

export function saveAllQcRecords(records: Record<string, JobQcRecord>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QC_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function normalizeBdPhoneForWhatsApp(raw: string): string {
  const digits = extractAsciiDigits(raw);
  if (!digits) return "";
  if (digits.startsWith("880") && digits.length >= 13) return digits;
  if (digits.startsWith("01") && digits.length === 11) return `88${digits}`;
  if (digits.startsWith("1") && digits.length === 10) return `880${digits}`;
  return digits;
}

export function buildQcWhatsAppText(
  job: RepairJob,
  record: JobQcRecord,
  shop: ShopQcIdentity
): string {
  const summary = computeQcSummary(record);
  const lines: string[] = [
    `*${shop.shop_name} — ডিভাইস QC রিপোর্ট*`,
    `জব আইডি: ${job.id}`,
    `কাস্টমার: ${job.customer_name}`,
    `মডেল: ${job.device_model} (${job.problem})`,
    job.seal_code ? `সিল কোড: ${job.seal_code}` : "",
    `তারিখ: ${todayDateKey()}`,
    "",
    `ডেলিভারি QC: ${summary.deliveryPass}/${summary.totalCheckpoints} ভালো · ${summary.deliveryFail} নষ্ট · ${summary.deliveryNa} চেক সম্ভব নয়`,
  ].filter(Boolean);

  if (summary.fixedItems.length > 0) {
    lines.push(
      `রিপেয়ারে ঠিক হয়েছে: ${summary.fixedItems.map((c) => c.labelBn).join(", ")}`
    );
  }

  const remainingFails = QC_CHECKPOINTS.filter(
    (cp) => record.delivery[cp.id] === "fail"
  );
  if (remainingFails.length > 0) {
    lines.push(
      `বর্তমানে নষ্ট/অকার্যকর: ${remainingFails.map((c) => c.labelBn).join(", ")}`
    );
  }

  if (record.deliveryNote.trim()) {
    lines.push(`টেকনিশিয়ান নোট: ${record.deliveryNote.trim()}`);
  }

  lines.push("");
  lines.push(
    summary.readyForDelivery
      ? "আপনার ফোনটি সম্পূর্ণ QC চেক শেষে ডেলিভারির জন্য প্রস্তুত।"
      : "ডিভাইসটির QC স্ট্যাটাস সংরক্ষিত হয়েছে।"
  );
  if (shop.shop_phone) {
    lines.push(`যোগাযোগ: ${shop.shop_phone}`);
  }
  return lines.join("\n");
}

export function buildQcWhatsAppUrl(
  job: RepairJob,
  record: JobQcRecord,
  shop: ShopQcIdentity
): string | null {
  const phone = normalizeBdPhoneForWhatsApp(job.customer_phone || "");
  if (phone.length < 11) return null;
  const text = buildQcWhatsAppText(job, record, shop);
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function statusBadgeHtml(status: QcStatus): string {
  if (status === "pass") {
    return `<span style="color:#15803d;font-weight:700;">✓ ভালো</span>`;
  }
  if (status === "fail") {
    return `<span style="color:#b91c1c;font-weight:700;">✗ নষ্ট</span>`;
  }
  if (status === "na") {
    return `<span style="color:#6b7280;">— সম্ভব নয়</span>`;
  }
  return `<span style="color:#9ca3af;">বাকি</span>`;
}

export function buildQcPrintHtml(
  job: RepairJob,
  record: JobQcRecord,
  shop: ShopQcIdentity
): string {
  const summary = computeQcSummary(record);
  const rows = QC_CHECKPOINTS.map((cp, index) => {
    const inStatus = record.intake[cp.id] ?? "unchecked";
    const delStatus = record.delivery[cp.id] ?? "unchecked";
    const isRegression = inStatus === "pass" && delStatus === "fail";
    const isFixed = inStatus === "fail" && delStatus === "pass";
    const rowBg = isRegression
      ? "#fef2f2"
      : isFixed
      ? "#f0fdf4"
      : index % 2 === 0
      ? "#ffffff"
      : "#f9fafb";
    return `<tr style="background:${rowBg};">
      <td style="padding:6px 8px;border:1px solid #d1d5db;font-variant-numeric:tabular-nums;">${index + 1}</td>
      <td style="padding:6px 8px;border:1px solid #d1d5db;">
        <div style="font-weight:600;color:#111827;">${escapeHtml(cp.labelBn)}</div>
        <div style="font-size:10px;color:#6b7280;">${escapeHtml(cp.labelEn)}</div>
      </td>
      <td style="padding:6px 8px;border:1px solid #d1d5db;text-align:center;">${statusBadgeHtml(inStatus)}</td>
      <td style="padding:6px 8px;border:1px solid #d1d5db;text-align:center;">${statusBadgeHtml(delStatus)}</td>
    </tr>`;
  }).join("");

  const regressionHtml =
    summary.regressions.length > 0
      ? `<div style="margin-top:10px;padding:8px 10px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;font-size:12px;border-radius:4px;">
          <strong>রিগ্রেশন সতর্কতা:</strong> ইনটেকে ভালো ছিল কিন্তু ডেলিভারিতে নষ্ট — ${escapeHtml(
            summary.regressions.map((r) => r.labelBn).join(", ")
          )}
        </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>QC স্লিপ - ${escapeHtml(job.id)}</title>
  <style>
    @page { size: A5 portrait; margin: 10mm; }
    body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #111827; margin: 0; padding: 14px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #f3f4f6; border: 1px solid #d1d5db; padding: 6px 8px; font-size: 11px; text-align: left; }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f766e;padding-bottom:8px;">
    <div>
      <div style="font-size:16px;font-weight:800;color:#0f766e;">${escapeHtml(shop.shop_name)}</div>
      <div style="font-size:11px;color:#4b5563;">${escapeHtml(shop.shop_location || "")}${shop.shop_phone ? ` · ${escapeHtml(shop.shop_phone)}` : ""}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:12px;font-weight:700;">ডিভাইস ইনটেক ও ডেলিভারি QC স্লিপ</div>
      <div style="font-family:monospace;font-size:11px;color:#0f766e;font-weight:700;">${escapeHtml(job.id)}</div>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;padding:8px;border:1px solid #d1d5db;background:#f9fafb;border-radius:4px;font-size:11px;">
    <div><strong>কাস্টমার:</strong> ${escapeHtml(job.customer_name)} (${escapeHtml(job.customer_phone || "—")})</div>
    <div><strong>তারিখ:</strong> ${escapeHtml(todayDateKey())}</div>
    <div><strong>মডেল:</strong> ${escapeHtml(job.device_model)}</div>
    <div><strong>সমস্যা:</strong> ${escapeHtml(job.problem)}</div>
    <div><strong>সিল কোড:</strong> ${escapeHtml(job.seal_code || "—")}</div>
    <div><strong>টেকনিশিয়ান:</strong> ${escapeHtml(record.technicianName || "—")}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:28px;">#</th>
        <th>হার্ডওয়্যার চেকপয়েন্ট</th>
        <th style="width:92px;text-align:center;">ইনটেক চেক</th>
        <th style="width:92px;text-align:center;">ডেলিভারি QC</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  ${regressionHtml}

  <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:11px;">
    <div style="border:1px solid #d1d5db;padding:6px 8px;border-radius:4px;">
      <strong>ইনটেক নোট:</strong> ${escapeHtml(record.intakeNote || "—")}
    </div>
    <div style="border:1px solid #d1d5db;padding:6px 8px;border-radius:4px;">
      <strong>ডেলিভারি QC নোট:</strong> ${escapeHtml(record.deliveryNote || "—")}
    </div>
  </div>

  <div style="margin-top:26px;display:flex;justify-content:space-between;font-size:11px;color:#374151;">
    <div style="border-top:1px solid #9ca3af;padding-top:4px;width:42%;text-align:center;">কাস্টমারের স্বাক্ষর (ইনটেক/রিসিভ)</div>
    <div style="border-top:1px solid #9ca3af;padding-top:4px;width:42%;text-align:center;">টেকনিশিয়ান QC স্বাক্ষর</div>
  </div>
</body>
</html>`;
}

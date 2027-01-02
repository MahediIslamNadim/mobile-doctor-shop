"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  ClipboardList,
  Copy,
  MessageCircle,
  Printer,
  QrCode,
  ReceiptText,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT, toShopDateKey } from "@/lib/format";
import { extractAsciiDigits } from "@/lib/textNormalize";
import {
  buildIntakeTokenModel,
  buildIntakeWhatsAppMessage,
  buildIntakeWhatsAppUrl,
  inferDefaultIntakeChecklist,
  INTAKE_CHECKLIST_LABELS,
  IntakeChecklistFlags,
} from "@/lib/intakeToken";
import {
  buildReceiptWhatsAppUrl,
  buildSealQrPayload,
  generateSealMatrix,
  renderWhatsAppTemplate,
} from "@/lib/receiptTemplates";
import {
  JOB_STATUS_SHORT_LABELS,
  RepairJob,
  ThermalPaperWidth,
} from "@/lib/types";

interface ReceiptModalProps {
  job: RepairJob | null;
  onClose: () => void;
}

type PrintMode = "receipt" | "intake" | "sticker";

function SealMatrixSvg({
  matrix,
  pixelSize = 68,
}: {
  matrix: boolean[][];
  pixelSize?: number;
}) {
  const n = matrix.length;
  return (
    <svg
      width={pixelSize}
      height={pixelSize}
      viewBox={`0 0 ${n + 2} ${n + 2}`}
      className="bg-white border border-[#111827] shrink-0"
      aria-label="Job Seal QR Matrix"
    >
      <rect x={0} y={0} width={n + 2} height={n + 2} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c + 1}
              y={r + 1}
              width={1}
              height={1}
              fill="#111827"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function ReceiptModal({ job, onClose }: ReceiptModalProps) {
  const { settings, showToast } = useLedger();
  const [printMode, setPrintMode] = useState<PrintMode>("receipt");
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(
    settings.thermal_paper_width || "58mm"
  );
  const [copied, setCopied] = useState(false);
  const [intakeChecklist, setIntakeChecklist] = useState<IntakeChecklistFlags>(
    () =>
      job
        ? inferDefaultIntakeChecklist(job)
        : {
            simTrayRemoved: true,
            backCoverOrCase: true,
            deadOrNoPowerRisk: false,
            screenCrackNoted: false,
          }
  );

  useEffect(() => {
    if (job) {
      setIntakeChecklist(inferDefaultIntakeChecklist(job));
      setPrintMode(job.status === "Pending" ? "intake" : "receipt");
    }
  }, [job]);

  const sealPayload = useMemo(
    () => (job ? buildSealQrPayload(job, settings) : ""),
    [job, settings]
  );

  const sealMatrix = useMemo(
    () => (sealPayload ? generateSealMatrix(sealPayload, 21) : []),
    [sealPayload]
  );

  const intakeToken = useMemo(
    () => (job ? buildIntakeTokenModel(job, intakeChecklist) : null),
    [job, intakeChecklist]
  );

  if (!job || !intakeToken) return null;

  const receiptWhatsappText = renderWhatsAppTemplate(
    settings.whatsapp_receipt_template,
    job,
    settings
  );
  const receiptWhatsappUrl = buildReceiptWhatsAppUrl(job, settings);

  const intakeWhatsappText = buildIntakeWhatsAppMessage(
    job,
    settings,
    intakeChecklist
  );
  const intakeWhatsappUrl = buildIntakeWhatsAppUrl(
    job,
    settings,
    intakeChecklist
  );

  const activeShareText =
    printMode === "intake" ? intakeWhatsappText : receiptWhatsappText;
  const activeShareUrl =
    printMode === "intake" ? intakeWhatsappUrl : receiptWhatsappUrl;

  const sealCode = job.seal_code || job.id;
  const dateLabel = job.delivered_at
    ? toShopDateKey(job.delivered_at)
    : toShopDateKey(job.created_at);
  const phoneLast4 = extractAsciiDigits(job.customer_phone).slice(-4);
  const widthClass = paperWidth === "80mm" ? "w-[302px]" : "w-[220px]";

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(activeShareText);
      setCopied(true);
      showToast(
        printMode === "intake"
          ? "জমা টোকেন টেক্সট কপি হয়েছে"
          : "রিসিপ্ট টেক্সট কপি হয়েছে"
      );
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("কপি করা যায়নি", "error");
    }
  };

  const toggleChecklistFlag = (key: keyof IntakeChecklistFlags) => {
    setIntakeChecklist((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-6 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden print:border-0 print:rounded-none print:max-w-none print:w-auto print:overflow-visible">
        {/* Modal Toolbar (hidden during print) */}
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 space-y-2.5 no-print">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="receipt-modal-title"
                className="text-sm font-bold text-[#111827]"
              >
                রিসিপ্ট, জমা টোকেন ও থার্মাল স্টিকার — {job.id}
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                {job.customer_name} · {job.device_model}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#4b5563] hover:text-[#111827] rounded-[4px] cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode + Paper Width + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-[4px] border border-[#d1d5db] bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPrintMode("receipt")}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] font-semibold cursor-pointer ${
                  printMode === "receipt"
                    ? "bg-[#0f766e] text-white"
                    : "text-[#4b5563] hover:text-[#111827]"
                }`}
                id="receipt-mode-btn"
              >
                <ReceiptText className="w-3.5 h-3.5" />
                রিসিপ্ট
              </button>
              <button
                type="button"
                onClick={() => setPrintMode("intake")}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] font-semibold cursor-pointer ${
                  printMode === "intake"
                    ? "bg-[#0f766e] text-white"
                    : "text-[#4b5563] hover:text-[#111827]"
                }`}
                id="intake-mode-btn"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                জমা টোকেন
              </button>
              <button
                type="button"
                onClick={() => setPrintMode("sticker")}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] font-semibold cursor-pointer ${
                  printMode === "sticker"
                    ? "bg-[#0f766e] text-white"
                    : "text-[#4b5563] hover:text-[#111827]"
                }`}
                id="sticker-mode-btn"
              >
                <QrCode className="w-3.5 h-3.5" />
                QR স্টিকার
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={paperWidth}
                onChange={(e) =>
                  setPaperWidth(e.target.value as ThermalPaperWidth)
                }
                className="ledger-select text-xs py-1 num"
                aria-label="থার্মাল পেপার প্রস্থ"
              >
                <option value="58mm">58mm</option>
                <option value="80mm">80mm</option>
              </select>
              <button
                type="button"
                onClick={handleCopyText}
                className="ledger-btn-secondary text-xs py-1"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#15803d]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                কপি
              </button>
              <a
                href={activeShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ledger-btn-secondary text-xs py-1"
                title={
                  printMode === "intake"
                    ? "WhatsApp-এ ফোন জমার টোকেন কনফার্মেশন পাঠান"
                    : "WhatsApp-এ রিসিপ্ট পাঠান"
                }
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#15803d]" />
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="ledger-btn-primary text-xs py-1"
                id="receipt-print-btn"
              >
                <Printer className="w-3.5 h-3.5" />
                প্রিন্ট
              </button>
            </div>
          </div>

          {/* Interactive Intake Checklist Controls (only in Intake Token mode, hidden during print) */}
          {printMode === "intake" && (
            <div
              className="border border-[#d1d5db] bg-white rounded-[4px] p-2.5 space-y-1.5"
              id="intake-checklist-controls"
            >
              <div className="text-[11px] font-bold text-[#111827]">
                জমা নেওয়ার সময় কন্ডিশন চেকলিস্ট (টোকেনে প্রিন্ট হবে):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {(
                  Object.keys(INTAKE_CHECKLIST_LABELS) as Array<
                    keyof IntakeChecklistFlags
                  >
                ).map((key) => (
                  <label
                    key={key}
                    className="flex items-start gap-1.5 text-[11px] text-[#374151] cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={intakeChecklist[key]}
                      onChange={() => toggleChecklistFlag(key)}
                      className="mt-0.5 accent-[#0f766e] cursor-pointer"
                    />
                    <span>{INTAKE_CHECKLIST_LABELS[key]}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Printable Preview Stage */}
        <div className="p-5 bg-[#f3f4f6] flex justify-center print:bg-white print:p-0 print:block">
          <div id="thermal-print-area" data-paper={paperWidth} className="print:block">
          {printMode === "sticker" ? (
            /* Compact Thermal QR / Seal Sticker Label (for inside phone or packet) */
            <div
              id="thermal-sticker-preview"
              className={`${widthClass} bg-white border border-dashed border-[#111827] p-2.5 text-[#111827] font-mono text-[10px] leading-snug print:w-full print:border-dashed`}
            >
              <div className="flex items-center justify-between border-b border-[#111827] pb-1 mb-1.5">
                <span className="font-bold uppercase truncate">
                  {settings.shop_name}
                </span>
                <span className="font-bold border border-[#111827] px-1 text-[9px]">
                  SEAL
                </span>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-extrabold tracking-tight">
                    {job.id}
                  </div>
                  <div className="font-bold text-[10px]">
                    Seal: {sealCode}
                  </div>
                  <div className="truncate font-sans font-semibold text-[10px]">
                    {job.device_model}
                  </div>
                  <div className="truncate font-sans text-[9px] text-[#374151]">
                    {job.problem}
                  </div>
                  <div className="text-[9px] num pt-0.5">
                    {job.delivered_at ? "Del:" : "In:"} {dateLabel}
                  </div>
                  <div className="text-[9px] font-bold">
                    W:{" "}
                    {job.warranty_days > 0
                      ? `${job.warranty_days}D`
                      : "NO WTY"}
                    {phoneLast4 ? ` · *${phoneLast4}` : ""}
                  </div>
                </div>
                <SealMatrixSvg
                  matrix={sealMatrix}
                  pixelSize={paperWidth === "80mm" ? 76 : 62}
                />
              </div>

              <div className="mt-1.5 pt-1 border-t border-dotted border-[#6b7280] flex items-center justify-between text-[8px] font-sans">
                <span className="truncate">{job.customer_name}</span>
                <span className="font-mono shrink-0">
                  {job.due_amount > 0 ? `DUE ${job.due_amount}` : "PAID"}
                </span>
              </div>
            </div>
          ) : printMode === "intake" ? (
            /* 58mm / 80mm Customer Drop-Off / Intake Claim Token Slip */
            <div
              id="thermal-intake-preview"
              className={`${widthClass} bg-white border border-[#d1d5db] p-3.5 text-[#111827] text-[11px] leading-snug print:w-full print:border-0 print:p-1`}
            >
              <div className="text-center border-b border-dashed border-[#9ca3af] pb-2 mb-2">
                <div className="text-sm font-bold">{settings.shop_name}</div>
                <div className="text-[10px] text-[#4b5563]">
                  {settings.shop_location}
                </div>
                {settings.shop_phone && (
                  <div className="text-[10px] num text-[#4b5563]">
                    ফোন: {settings.shop_phone}
                  </div>
                )}
                <div className="mt-1.5 inline-block bg-[#111827] text-white font-bold text-[10px] px-2 py-0.5 tracking-wide">
                  জমা টোকেন · DROP-OFF TOKEN
                </div>
              </div>

              <div className="flex items-center justify-between font-mono text-xs font-extrabold border-b border-dashed border-[#9ca3af] pb-1.5 mb-2">
                <span>#{intakeToken.tokenNumber}</span>
                <span className="text-[10px] font-semibold">
                  {intakeToken.intakeDate}
                </span>
              </div>

              <div className="space-y-1 text-[11px] border-b border-dashed border-[#9ca3af] pb-2 mb-2">
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">গ্রাহক:</span>
                  <span className="font-semibold text-right">
                    {job.customer_name}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">ফোন:</span>
                  <span className="num text-right">{job.customer_phone}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">মডেল:</span>
                  <span className="font-semibold text-right">
                    {job.device_model}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">সমস্যা:</span>
                  <span className="text-right">{job.problem}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">IMEI:</span>
                  <span className="font-mono text-[10px] text-right">
                    {intakeToken.imei}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">বডি/দাগ:</span>
                  <span className="text-right text-[10px]">
                    {intakeToken.physicalMark}
                  </span>
                </div>
              </div>

              <div className="space-y-1 text-[11px] num border-b border-dashed border-[#9ca3af] pb-2 mb-2">
                <div className="flex justify-between">
                  <span>আনুমানিক বিল:</span>
                  <span className="font-bold">
                    {formatBDT(intakeToken.estimatedBill)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>অগ্রিম জমা:</span>
                  <span>{formatBDT(intakeToken.advancePaid)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>আনুমানিক বাকি:</span>
                  <span>{formatBDT(intakeToken.estimatedDue)}</span>
                </div>
              </div>

              {intakeToken.activeCheckItems.length > 0 && (
                <div className="border-b border-dashed border-[#9ca3af] pb-2 mb-2 space-y-0.5">
                  <div className="text-[10px] font-bold">জমা কন্ডিশন:</div>
                  {intakeToken.activeCheckItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="text-[9px] text-[#374151] leading-tight"
                    >
                      ✓ {item}
                    </div>
                  ))}
                </div>
              )}

              {intakeToken.isHighRiskJob && (
                <div className="border border-[#111827] px-1.5 py-1 mb-2 text-[9px] font-bold leading-tight">
                  রিস্ক নোট: ডেড/IC/পানি-লাগা ফোনে ডেটা বা পূর্ণ-ডেড ঝুঁকি জেনে জমা দেওয়া হয়েছে।
                </div>
              )}

              <div className="flex items-start justify-between gap-2 border-b border-dashed border-[#9ca3af] pb-2 mb-1.5">
                <div className="text-[9px] text-[#374151] space-y-0.5 leading-tight">
                  <div className="font-bold text-[#111827]">শর্তাবলি:</div>
                  {intakeToken.terms.map((term, idx) => (
                    <div key={idx}>• {term}</div>
                  ))}
                </div>
                <SealMatrixSvg matrix={sealMatrix} pixelSize={48} />
              </div>

              <div className="pt-1 text-center text-[9px] text-[#4b5563]">
                ফোন নেওয়ার সময় এই টোকেনটি সাথে আনুন · Seal: {intakeToken.sealCode}
              </div>
            </div>
          ) : (
            /* Full 58mm / 80mm Customer Thermal Receipt */
            <div
              id="thermal-receipt-preview"
              className={`${widthClass} bg-white border border-[#d1d5db] p-3.5 text-[#111827] text-[11px] leading-snug print:w-full print:border-0 print:p-1`}
            >
              <div className="text-center border-b border-dashed border-[#9ca3af] pb-2 mb-2">
                <div className="text-sm font-bold">{settings.shop_name}</div>
                <div className="text-[10px] text-[#4b5563]">
                  {settings.shop_location}
                </div>
                {settings.shop_phone && (
                  <div className="text-[10px] num text-[#4b5563]">
                    ফোন: {settings.shop_phone}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between font-mono text-[11px] font-bold border-b border-dashed border-[#9ca3af] pb-1.5 mb-2">
                <span>ID: {job.id}</span>
                <span>Seal: {sealCode}</span>
              </div>

              <div className="space-y-1 text-[11px] border-b border-dashed border-[#9ca3af] pb-2 mb-2">
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">কাস্টমার:</span>
                  <span className="font-semibold text-right">
                    {job.customer_name}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">ফোন:</span>
                  <span className="num text-right">{job.customer_phone}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">মডেল:</span>
                  <span className="font-semibold text-right">
                    {job.device_model}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">সমস্যা:</span>
                  <span className="text-right">{job.problem}</span>
                </div>
                {job.imei && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#4b5563]">IMEI:</span>
                    <span className="font-mono text-[10px] text-right">
                      {job.imei}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">স্ট্যাটাস:</span>
                  <span className="font-semibold text-right">
                    {JOB_STATUS_SHORT_LABELS[job.status]}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4b5563]">
                    {job.delivered_at ? "ডেলিভারি:" : "জমা তারিখ:"}
                  </span>
                  <span className="num text-right">{dateLabel}</span>
                </div>
              </div>

              <div className="space-y-1 text-[11px] num border-b border-dashed border-[#9ca3af] pb-2 mb-2">
                <div className="flex justify-between">
                  <span>মোট বিল:</span>
                  <span className="font-bold">
                    {formatBDT(job.service_charge)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>নগদ জমা:</span>
                  <span>{formatBDT(job.paid_amount)}</span>
                </div>
                <div className="flex justify-between font-bold text-xs">
                  <span>বাকি (Due):</span>
                  <span>{formatBDT(job.due_amount)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-[#9ca3af]">
                <div className="text-[10px] space-y-0.5">
                  <div className="font-bold">
                    ওয়ারেন্টি:{" "}
                    {job.warranty_days > 0
                      ? `${job.warranty_days} দিন`
                      : "নেই"}
                  </div>
                  <div className="text-[9px] text-[#4b5563]">
                    {job.warranty_condition ||
                      settings.default_warranty_condition}
                  </div>
                </div>
                <SealMatrixSvg matrix={sealMatrix} pixelSize={52} />
              </div>

              <div className="text-center text-[9px] text-[#4b5563] pt-1.5">
                ওয়ারেন্টির জন্য রিসিপ্ট বা ভেতরের Seal অক্ষত রাখুন। ধন্যবাদ!
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}

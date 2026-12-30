"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  MessageCircle,
  Printer,
  RotateCcw,
  Search,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  JobQcRecord,
  QC_CHECKPOINTS,
  QC_STATUS_LABELS,
  QcStage,
  QcStatus,
  applyQcPreset,
  buildQcPrintHtml,
  buildQcWhatsAppText,
  buildQcWhatsAppUrl,
  computeQcSummary,
  copyIntakeToDelivery,
  createEmptyQcRecord,
  loadAllQcRecords,
  saveAllQcRecords,
} from "@/lib/qcChecklist";

interface QcChecklistModalProps {
  open: boolean;
  onClose: () => void;
  initialJobId?: string | null;
}

export function QcChecklistModal({
  open,
  onClose,
  initialJobId = null,
}: QcChecklistModalProps) {
  const { jobs, settings, showToast } = useLedger();

  const [recordsMap, setRecordsMap] = useState<Record<string, JobQcRecord>>({});
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [jobSearch, setJobSearch] = useState("");
  const [onlyActiveJobs, setOnlyActiveJobs] = useState(true);
  const [viewMode, setViewMode] = useState<QcStage | "compare">("intake");

  useEffect(() => {
    if (!open) return;
    setRecordsMap(loadAllQcRecords());
  }, [open]);

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return jobs.filter((job) => {
      if (
        onlyActiveJobs &&
        job.status !== "Pending" &&
        job.status !== "Working" &&
        job.status !== "Ready"
      ) {
        return false;
      }
      if (!q) return true;
      return (
        job.id.toLowerCase().includes(q) ||
        job.customer_name.toLowerCase().includes(q) ||
        (job.customer_phone || "").toLowerCase().includes(q) ||
        job.device_model.toLowerCase().includes(q) ||
        (job.seal_code || "").toLowerCase().includes(q)
      );
    });
  }, [jobs, jobSearch, onlyActiveJobs]);

  useEffect(() => {
    if (!open) return;
    if (initialJobId && jobs.some((j) => j.id === initialJobId)) {
      setSelectedJobId(initialJobId);
      return;
    }
    if (selectedJobId && jobs.some((j) => j.id === selectedJobId)) {
      return;
    }
    const first = filteredJobs[0] || jobs[0];
    if (first) setSelectedJobId(first.id);
  }, [open, initialJobId, jobs, filteredJobs, selectedJobId]);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId]
  );

  const currentRecord: JobQcRecord | null = useMemo(() => {
    if (!selectedJob) return null;
    return recordsMap[selectedJob.id] || createEmptyQcRecord(selectedJob.id);
  }, [selectedJob, recordsMap]);

  const summary = useMemo(
    () => (currentRecord ? computeQcSummary(currentRecord) : null),
    [currentRecord]
  );

  const groupedCheckpoints = useMemo(() => {
    const groups = new Map<string, typeof QC_CHECKPOINTS>();
    for (const cp of QC_CHECKPOINTS) {
      const list = groups.get(cp.group) || [];
      list.push(cp);
      groups.set(cp.group, list);
    }
    return Array.from(groups.entries());
  }, []);

  if (!open) return null;

  const persistRecord = (next: JobQcRecord) => {
    setRecordsMap((prev) => {
      const updated = { ...prev, [next.jobId]: next };
      saveAllQcRecords(updated);
      return updated;
    });
  };

  const handleToggleCheckpoint = (
    stage: QcStage,
    checkpointId: string,
    status: QcStatus
  ) => {
    if (!currentRecord) return;
    const currentStatus = currentRecord[stage][checkpointId] ?? "unchecked";
    const nextStatus: QcStatus = currentStatus === status ? "unchecked" : status;
    persistRecord({
      ...currentRecord,
      [stage]: {
        ...currentRecord[stage],
        [checkpointId]: nextStatus,
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const handlePreset = (
    stage: QcStage,
    preset: "all_pass" | "dead_phone" | "clear"
  ) => {
    if (!currentRecord) return;
    persistRecord(applyQcPreset(currentRecord, stage, preset));
  };

  const handleCopyIntakeToDelivery = () => {
    if (!currentRecord) return;
    persistRecord(copyIntakeToDelivery(currentRecord));
    showToast("ইনটেক চেকলিস্ট ডেলিভারি QC-তে কপি হয়েছে।");
  };

  const handleCopyWhatsApp = async () => {
    if (!selectedJob || !currentRecord) return;
    const text = buildQcWhatsAppText(selectedJob, currentRecord, {
      shop_name: settings.shop_name,
      shop_location: settings.shop_location,
      shop_phone: settings.shop_phone,
    });
    try {
      await navigator.clipboard.writeText(text);
      showToast("QC রিপোর্ট ক্লিপবোর্ডে কপি হয়েছে।");
    } catch {
      showToast("কপি করতে সমস্যা হয়েছে।", "error");
    }
  };

  const handleOpenWhatsApp = () => {
    if (!selectedJob || !currentRecord) return;
    const url = buildQcWhatsAppUrl(selectedJob, currentRecord, {
      shop_name: settings.shop_name,
      shop_location: settings.shop_location,
      shop_phone: settings.shop_phone,
    });
    if (!url) {
      showToast("কাস্টমারের সঠিক ফোন নম্বর নেই।", "error");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handlePrintSlip = () => {
    if (!selectedJob || !currentRecord) return;
    const html = buildQcPrintHtml(selectedJob, currentRecord, {
      shop_name: settings.shop_name,
      shop_location: settings.shop_location,
      shop_phone: settings.shop_phone,
    });
    const win = window.open("", "_blank", "width=720,height=900");
    if (!win) {
      showToast("পপ-আপ ব্লকড — ব্রাউজারে পপ-আপ অনুমতি দিন।", "error");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="ডিভাইস ইনটেক ও ডেলিভারি QC চেকলিস্ট"
    >
      <div className="w-full max-w-4xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-sm font-bold text-[#111827]">
                ডিভাইস ইনটেক ও ডেলিভারি QC ইন্সপেকশন চেকলিস্ট
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                কাজ শুরুর আগে (Intake) ও ডেলিভারির আগে (Delivery) ১২-পয়েন্ট হার্ডওয়্যার যাচাই ও প্রিন্টেবল স্লিপ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#4b5563] hover:text-[#111827] cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {/* Job Selector Bar */}
          <div className="bg-[#f9fafb] border border-[#d1d5db] rounded-[4px] p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
            <div className="md:col-span-4 relative">
              <Search className="w-3.5 h-3.5 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                className="ledger-input pl-8 text-xs bg-white"
                placeholder="জব ID, মডেল বা ফোন খুঁজুন..."
                value={jobSearch}
                onChange={(e) => setJobSearch(e.target.value)}
              />
            </div>
            <div className="md:col-span-5">
              <select
                className="ledger-select w-full text-xs bg-white"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
              >
                {filteredJobs.length === 0 ? (
                  <option value="">কোনো জব পাওয়া যায়নি</option>
                ) : (
                  filteredJobs.map((job) => {
                    const rec = recordsMap[job.id];
                    const sum = rec ? computeQcSummary(rec) : null;
                    const tag = sum
                      ? sum.readyForDelivery
                        ? "✓ QC রেডি"
                        : `QC ${sum.deliveryChecked}/${sum.totalCheckpoints}`
                      : "QC বাকি";
                    return (
                      <option key={job.id} value={job.id}>
                        {job.id} · {job.device_model} ({job.customer_name}) [{tag}]
                      </option>
                    );
                  })
                )}
              </select>
            </div>
            <div className="md:col-span-3 flex items-center justify-end">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyActiveJobs}
                  onChange={(e) => setOnlyActiveJobs(e.target.checked)}
                  className="accent-[#0f766e]"
                />
                শুধু চলমান/রেডি জব
              </label>
            </div>
          </div>

          {!selectedJob || !currentRecord || !summary ? (
            <div className="border border-[#d1d5db] rounded-[4px] py-10 text-center text-[#6b7280]">
              QC চেক করার জন্য উপরে একটি জব নির্বাচন করুন (অথবা &ldquo;শুধু চলমান/রেডি জব&rdquo; আনচেক করুন)।
            </div>
          ) : (
            <>
              {/* Selected Job Context + 4 KPI Strip */}
              <div className="border border-[#d1d5db] rounded-[4px] overflow-hidden">
                <div className="bg-[#f9fafb] px-3 py-2 border-b border-[#d1d5db] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#0f766e]">
                      {selectedJob.id}
                    </span>
                    <span className="font-semibold text-[#111827]">
                      {selectedJob.device_model}
                    </span>
                    <span className="text-[#4b5563]">
                      · {selectedJob.customer_name} ({selectedJob.customer_phone || "নম্বর নেই"})
                    </span>
                    {selectedJob.seal_code && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] font-semibold">
                        সিল: {selectedJob.seal_code}
                      </span>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-[3px] border text-[11px] font-bold ${
                      summary.regressions.length > 0
                        ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                        : summary.readyForDelivery
                        ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
                        : "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                    }`}
                  >
                    {summary.regressions.length > 0
                      ? `রিগ্রেশন সতর্কতা (${summary.regressions.length}টি)`
                      : summary.readyForDelivery
                      ? "ডেলিভারি QC পাস"
                      : "QC অসম্পূর্ণ"}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e5e7eb] bg-white">
                  <div className="p-2.5">
                    <div className="text-[10px] text-[#4b5563]">ইনটেক চেক</div>
                    <div className="num text-sm font-bold text-[#111827]">
                      {summary.intakeChecked}/{summary.totalCheckpoints}{" "}
                      <span className="text-[11px] font-normal text-[#4b5563]">
                        ({summary.intakeCompletionPct}%)
                      </span>
                    </div>
                  </div>
                  <div className="p-2.5">
                    <div className="text-[10px] text-[#4b5563]">ডেলিভারি QC</div>
                    <div className="num text-sm font-bold text-[#0f766e]">
                      {summary.deliveryChecked}/{summary.totalCheckpoints}{" "}
                      <span className="text-[11px] font-normal text-[#4b5563]">
                        (ভালো: {summary.deliveryPass})
                      </span>
                    </div>
                  </div>
                  <div className="p-2.5">
                    <div className="text-[10px] text-[#4b5563]">রিপেয়ারে ঠিক হয়েছে</div>
                    <div className="num text-sm font-bold text-[#15803d]">
                      {summary.fixedItems.length}টি আইটেম
                    </div>
                  </div>
                  <div className="p-2.5">
                    <div className="text-[10px] text-[#4b5563]">রিগ্রেশন (ভালো → নষ্ট)</div>
                    <div
                      className={`num text-sm font-bold ${
                        summary.regressions.length > 0
                          ? "text-[#b91c1c]"
                          : "text-[#15803d]"
                      }`}
                    >
                      {summary.regressions.length}টি
                    </div>
                  </div>
                </div>
              </div>

              {/* Regression Alert Banner */}
              {summary.regressions.length > 0 && (
                <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>সতর্কতা — ডেলিভারির আগে পুনরায় চেক করুন:</strong>{" "}
                    ইনটেকে ভালো ছিল কিন্তু ডেলিভারি QC-তে নষ্ট পাওয়া গেছে:{" "}
                    <strong>
                      {summary.regressions.map((r) => r.labelBn).join(", ")}
                    </strong>
                    ।
                  </div>
                </div>
              )}

              {/* Stage Tabs & Quick Presets */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] pb-2">
                <div className="inline-flex border border-[#d1d5db] rounded-[4px] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setViewMode("intake")}
                    className={`px-3 py-1.5 font-semibold cursor-pointer ${
                      viewMode === "intake"
                        ? "bg-[#0f766e] text-white"
                        : "bg-white text-[#374151] hover:bg-[#f9fafb]"
                    }`}
                  >
                    ১. ইনটেক চেক ({summary.intakeChecked}/{summary.totalCheckpoints})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("delivery")}
                    className={`px-3 py-1.5 font-semibold border-l border-[#d1d5db] cursor-pointer ${
                      viewMode === "delivery"
                        ? "bg-[#0f766e] text-white"
                        : "bg-white text-[#374151] hover:bg-[#f9fafb]"
                    }`}
                  >
                    ২. ডেলিভারি QC ({summary.deliveryChecked}/{summary.totalCheckpoints})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("compare")}
                    className={`px-3 py-1.5 font-semibold border-l border-[#d1d5db] cursor-pointer ${
                      viewMode === "compare"
                        ? "bg-[#0f766e] text-white"
                        : "bg-white text-[#374151] hover:bg-[#f9fafb]"
                    }`}
                  >
                    ৩. তুলনা (Intake vs Delivery)
                  </button>
                </div>

                {viewMode !== "compare" && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePreset(viewMode, "all_pass")}
                      className="ledger-btn-secondary py-1 px-2 text-[11px]"
                    >
                      <CheckCircle2 className="w-3 h-3 text-[#15803d]" />
                      সব ভালো
                    </button>
                    {viewMode === "intake" ? (
                      <button
                        type="button"
                        onClick={() => handlePreset("intake", "dead_phone")}
                        className="ledger-btn-secondary py-1 px-2 text-[11px]"
                      >
                        <Wrench className="w-3 h-3 text-[#b45309]" />
                        ডেড ফোন ইনটেক
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCopyIntakeToDelivery}
                        className="ledger-btn-secondary py-1 px-2 text-[11px]"
                      >
                        <Copy className="w-3 h-3 text-[#0f766e]" />
                        ইনটেক → ডেলিভারি কপি
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handlePreset(viewMode, "clear")}
                      className="ledger-btn-secondary py-1 px-2 text-[11px] text-[#6b7280]"
                      title="রিসেট"
                    >
                      <RotateCcw className="w-3 h-3" />
                      রিসেট
                    </button>
                  </div>
                )}
              </div>

              {/* Checklist Grid or Side-by-Side Comparison */}
              {viewMode === "compare" ? (
                <div className="border border-[#d1d5db] rounded-[4px] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f9fafb] border-b border-[#d1d5db] text-[11px] text-[#4b5563]">
                        <th className="py-2 px-3">হার্ডওয়্যার চেকপয়েন্ট</th>
                        <th className="py-2 px-3 text-center">ইনটেক চেক</th>
                        <th className="py-2 px-3 text-center">ডেলিভারি QC</th>
                        <th className="py-2 px-3 text-right">পরিবর্তন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e7eb]">
                      {QC_CHECKPOINTS.map((cp) => {
                        const inVal = currentRecord.intake[cp.id] ?? "unchecked";
                        const delVal = currentRecord.delivery[cp.id] ?? "unchecked";
                        const isRegression = inVal === "pass" && delVal === "fail";
                        const isFixed = inVal === "fail" && delVal === "pass";
                        return (
                          <tr
                            key={cp.id}
                            className={
                              isRegression
                                ? "bg-[#fef2f2]"
                                : isFixed
                                ? "bg-[#f0fdf4]"
                                : "hover:bg-[#f9fafb]"
                            }
                          >
                            <td className="py-2 px-3">
                              <span className="font-semibold text-[#111827]">
                                {cp.labelBn}
                              </span>{" "}
                              <span className="text-[10px] text-[#6b7280]">
                                ({cp.labelEn})
                              </span>
                            </td>
                            <td className="py-2 px-3 text-center font-medium">
                              {QC_STATUS_LABELS[inVal]}
                            </td>
                            <td className="py-2 px-3 text-center font-medium">
                              {QC_STATUS_LABELS[delVal]}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold">
                              {isRegression ? (
                                <span className="text-[#b91c1c]">রিগ্রেশন!</span>
                              ) : isFixed ? (
                                <span className="text-[#15803d]">ঠিক হয়েছে ✓</span>
                              ) : (
                                <span className="text-[#6b7280]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {groupedCheckpoints.map(([groupName, items]) => (
                    <div
                      key={groupName}
                      className="border border-[#d1d5db] rounded-[4px] overflow-hidden"
                    >
                      <div className="bg-[#f9fafb] border-b border-[#d1d5db] px-3 py-1.5 text-[11px] font-bold text-[#374151]">
                        {groupName}
                      </div>
                      <div className="divide-y divide-[#e5e7eb]">
                        {items.map((cp) => {
                          const status =
                            currentRecord[viewMode][cp.id] ?? "unchecked";
                          const isRegression =
                            viewMode === "delivery" &&
                            currentRecord.intake[cp.id] === "pass" &&
                            status === "fail";
                          return (
                            <div
                              key={cp.id}
                              className={`px-3 py-2 flex items-center justify-between gap-2 ${
                                isRegression ? "bg-[#fef2f2]" : "bg-white"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-[#111827] truncate">
                                  {cp.labelBn}
                                </div>
                                <div className="text-[10px] text-[#6b7280]">
                                  {cp.labelEn}
                                  {viewMode === "delivery" &&
                                    currentRecord.intake[cp.id] !== "unchecked" && (
                                      <span className="ml-1.5 text-[#4b5563]">
                                        · ইনটেক:{" "}
                                        {QC_STATUS_LABELS[currentRecord.intake[cp.id]]}
                                      </span>
                                    )}
                                </div>
                              </div>
                              <div className="inline-flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleCheckpoint(viewMode, cp.id, "pass")
                                  }
                                  className={`px-2 py-1 rounded-[3px] border text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer ${
                                    status === "pass"
                                      ? "bg-[#15803d] text-white border-[#15803d]"
                                      : "bg-white text-[#374151] border-[#d1d5db] hover:bg-[#f0fdf4]"
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                  ভালো
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleCheckpoint(viewMode, cp.id, "fail")
                                  }
                                  className={`px-2 py-1 rounded-[3px] border text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer ${
                                    status === "fail"
                                      ? "bg-[#b91c1c] text-white border-[#b91c1c]"
                                      : "bg-white text-[#374151] border-[#d1d5db] hover:bg-[#fef2f2]"
                                  }`}
                                >
                                  <XCircle className="w-3 h-3" />
                                  নষ্ট
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleCheckpoint(viewMode, cp.id, "na")
                                  }
                                  className={`px-2 py-1 rounded-[3px] border text-[11px] font-semibold cursor-pointer ${
                                    status === "na"
                                      ? "bg-[#4b5563] text-white border-[#4b5563]"
                                      : "bg-white text-[#6b7280] border-[#d1d5db] hover:bg-[#f3f4f6]"
                                  }`}
                                  title="চেক সম্ভব নয় / ডেড"
                                >
                                  N/A
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Notes & Technician Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                    ইনটেক নোট (ফিজিক্যাল কন্ডিশন)
                  </label>
                  <input
                    type="text"
                    className="ledger-input text-xs"
                    placeholder="যেমন: ব্যাক গ্লাস ফাটা, পানি ঢোকার দাগ"
                    value={currentRecord.intakeNote}
                    onChange={(e) =>
                      persistRecord({
                        ...currentRecord,
                        intakeNote: e.target.value,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                    ডেলিভারি QC নোট
                  </label>
                  <input
                    type="text"
                    className="ledger-input text-xs"
                    placeholder="যেমন: সব ফাংশন টেস্টেড, সিল লাগানো হয়েছে"
                    value={currentRecord.deliveryNote}
                    onChange={(e) =>
                      persistRecord({
                        ...currentRecord,
                        deliveryNote: e.target.value,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#374151] mb-1">
                    টেকনিশিয়ানের নাম
                  </label>
                  <input
                    type="text"
                    className="ledger-input text-xs"
                    placeholder="যেমন: নাদিম"
                    value={currentRecord.technicianName}
                    onChange={(e) =>
                      persistRecord({
                        ...currentRecord,
                        technicianName: e.target.value,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#4b5563]">
            প্রতিটি ক্লিকেই এই ব্রাউজারে অটো-সেভ হচ্ছে।
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyWhatsApp()}
              disabled={!selectedJob}
              className="ledger-btn-secondary text-xs py-1.5 disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />
              রিপোর্ট কপি
            </button>
            <button
              type="button"
              onClick={handleOpenWhatsApp}
              disabled={!selectedJob}
              className="ledger-btn-secondary text-xs py-1.5 text-[#15803d] border-[#bbf7d0] bg-[#f0fdf4] disabled:opacity-50"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp QC
            </button>
            <button
              type="button"
              onClick={handlePrintSlip}
              disabled={!selectedJob}
              className="ledger-btn-primary text-xs py-1.5 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              QC স্লিপ প্রিন্ট
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-secondary text-xs py-1.5"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

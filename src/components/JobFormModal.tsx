"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, AlertTriangle, Clock, History, Package, ShieldAlert, Tag } from "lucide-react";
import { JobInput, useLedger } from "@/context/LedgerContext";
import { compressImageForUpload } from "@/lib/imageCompress";
import { computeJobFinancials } from "@/lib/calculations";
import { lookupCustomerHistory } from "@/lib/customerHistory";
import { findDuplicateImeiJobs, validateImei } from "@/lib/imeiValidator";
import { computeJobPricingSuggestions } from "@/lib/jobPricingSuggester";
import { extractAsciiDigits } from "@/lib/textNormalize";
import { formatBDT, formatDateTime, toShopDateKey } from "@/lib/format";
import {
  COMMON_PROBLEMS,
  CustomerType,
  JOB_STATUSES,
  JobStatus,
  RepairJob,
  WARRANTY_OPTIONS,
  WarrantyDays,
} from "@/lib/types";

interface JobFormModalProps {
  open: boolean;
  editingJob: RepairJob | null;
  onClose: () => void;
  onSaved?: (job: RepairJob) => void;
}

export function JobFormModal({
  open,
  editingJob,
  onClose,
  onSaved,
}: JobFormModalProps) {
  const { jobs, settings, inventoryParts, createJob, updateJob, jobEvents } =
    useLedger();

  const nextJobId = `MD-${settings.next_job_number || 1001}`;

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerType, setCustomerType] = useState<CustomerType>("Retail");
  const [deviceModel, setDeviceModel] = useState("");
  const [problem, setProblem] = useState("");
  const [imei, setImei] = useState("");
  const [sealCode, setSealCode] = useState(nextJobId);
  const [deviceColorMark, setDeviceColorMark] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const fileToUpload = await compressImageForUpload(rawFile);
      const fd = new FormData();
      fd.append("file", fileToUpload, fileToUpload.name || "phone-photo.jpg");
      const res = await fetch("/api/uploads", {
        method: "POST",
        body: fd,
        credentials: "same-origin",
      });
      const text = await res.text();
      let data: { ok?: boolean; url?: string; error?: string } = {};
      try {
        data = JSON.parse(text) as { ok?: boolean; url?: string; error?: string };
      } catch {
        data = {};
      }
      if (!res.ok || !data.url) {
        if (res.status === 413) {
          setPhotoError("ছবির সাইজ বেশি বড় (HTTP 413)। ছোট ছবি নির্বাচন করুন।");
        } else if (res.status === 401) {
          setPhotoError("লগইন সেশন শেষ হয়েছে (HTTP 401)। পেজ রিলোড করে আবার লগইন করুন।");
        } else {
          setPhotoError(
            data.error || `ছবি আপলোড ব্যর্থ হয়েছে (HTTP ${res.status})`
          );
        }
      } else {
        setPhotoUrl(data.url);
      }
    } catch {
      setPhotoError("নেটওয়ার্ক বা সার্ভার সমস্যার কারণে ছবি আপলোড করা যায়নি।");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };
  const [status, setStatus] = useState<JobStatus>("Pending");
  const [serviceCharge, setServiceCharge] = useState("0");
  const [partsCost, setPartsCost] = useState("0");
  const [paidAmount, setPaidAmount] = useState("0");
  const [warrantyDays, setWarrantyDays] = useState<WarrantyDays>(30);
  const [warrantyCondition, setWarrantyCondition] = useState(
    settings.default_warranty_condition
  );
  const [usedPartId, setUsedPartId] = useState("");
  const [usedPartQty, setUsedPartQty] = useState("1");
  const [notes, setNotes] = useState("");
  const [recordPartsExpense, setRecordPartsExpense] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (editingJob) {
      setCustomerName(editingJob.customer_name);
      setCustomerPhone(editingJob.customer_phone);
      setCustomerType(editingJob.customer_type);
      setDeviceModel(editingJob.device_model);
      setProblem(editingJob.problem);
      setImei(editingJob.imei || "");
      setSealCode(editingJob.seal_code || editingJob.id);
      setDeviceColorMark(editingJob.device_color_mark || "");
      setPhotoUrl(editingJob.photo_url || "");
      setStatus(editingJob.status);
      setServiceCharge(String(editingJob.service_charge));
      setPartsCost(String(editingJob.parts_cost));
      setPaidAmount(String(editingJob.paid_amount));
      setWarrantyDays(editingJob.warranty_days);
      setWarrantyCondition(
        editingJob.warranty_condition || settings.default_warranty_condition
      );
      setUsedPartId(editingJob.used_part_id || "");
      setUsedPartQty(String(editingJob.used_part_qty || 1));
      setNotes(editingJob.notes || "");
      setRecordPartsExpense(false); // Avoid duplicate expense on edits unless explicitly checked
    } else {
      const id = `MD-${settings.next_job_number || 1001}`;
      setCustomerName("");
      setCustomerPhone("");
      setCustomerType("Retail");
      setDeviceModel("");
      setProblem("");
      setImei("");
      setSealCode(id);
      setDeviceColorMark("");
      setPhotoUrl("");
      setStatus("Pending");
      setServiceCharge("");
      setPartsCost("0");
      setPaidAmount("0");
      setWarrantyDays(30);
      setWarrantyCondition(settings.default_warranty_condition);
      setUsedPartId("");
      setUsedPartQty("1");
      setNotes("");
      setRecordPartsExpense(true);
    }
  }, [
    open,
    editingJob,
    settings.next_job_number,
    settings.default_warranty_condition,
  ]);

  const customerHistory = useMemo(
    () =>
      lookupCustomerHistory(
        jobs,
        customerPhone,
        deviceModel,
        imei,
        editingJob?.id
      ),
    [jobs, customerPhone, deviceModel, imei, editingJob?.id]
  );

  const imeiCheck = useMemo(() => validateImei(imei), [imei]);
  const duplicateImeiJobs = useMemo(
    () => findDuplicateImeiJobs(jobs, imei, editingJob?.id),
    [jobs, imei, editingJob?.id]
  );

  const pricingSuggestions = useMemo(
    () =>
      computeJobPricingSuggestions(
        deviceModel,
        problem,
        jobs,
        inventoryParts,
        editingJob?.id
      ),
    [deviceModel, problem, jobs, inventoryParts, editingJob?.id]
  );

  if (!open) return null;

  const parsedCharge = Number(serviceCharge) || 0;
  const parsedParts = Number(partsCost) || 0;
  const parsedPaid = Number(paidAmount) || 0;
  const financials = computeJobFinancials(parsedCharge, parsedParts, parsedPaid);
  const events = editingJob ? jobEvents[editingJob.id] || [] : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim()) {
      setError("কাস্টমারের নাম দিন।");
      return;
    }
    if (!customerPhone.trim() || extractAsciiDigits(customerPhone).length < 4) {
      setError("সঠিক ফোন নম্বর দিন (কমপক্ষে শেষ ৪ ডিজিট)।");
      return;
    }
    if (!deviceModel.trim()) {
      setError("মোবাইল মডেল লিখুন।");
      return;
    }
    if (!problem.trim()) {
      setError("সমস্যার বিবরণ লিখুন।");
      return;
    }
    // Mandatory seal_code on warranty jobs per AGENTS.md & PRD Section 4
    const finalSeal =
      sealCode.trim() || (editingJob ? editingJob.id : nextJobId);
    if (warrantyDays > 0 && !finalSeal) {
      setError("ওয়ারেন্টি জবে Seal / Marker Code বাধ্যতামূলক।");
      return;
    }
    if (parsedCharge < 0 || parsedParts < 0 || parsedPaid < 0) {
      setError("টাকার পরিমাণ ঋণাত্মক হতে পারবে না।");
      return;
    }

    setSaving(true);
    const input: JobInput = {
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_type: customerType,
      device_model: deviceModel,
      problem,
      imei,
      seal_code: finalSeal,
      device_color_mark: deviceColorMark,
      photo_url: photoUrl,
      status,
      service_charge: parsedCharge,
      parts_cost: parsedParts,
      paid_amount: parsedPaid,
      warranty_days: warrantyDays,
      warranty_condition: warrantyCondition,
      notes,
      recordPartsExpense,
      used_part_id: usedPartId || null,
      used_part_qty: usedPartId ? Math.max(1, Number(usedPartQty) || 1) : 0,
    };

    try {
      const saved = editingJob
        ? await updateJob(editingJob.id, input)
        : await createJob(input);
      if (saved && onSaved) onSaved(saved);
      onClose();
    } catch {
      setError("জব সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 sm:p-6 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-modal-title"
    >
      <div className="w-full max-w-2xl bg-white border border-[#d1d5db] rounded-[6px] my-auto overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2">
            <h2
              id="job-modal-title"
              className="text-sm font-bold text-[#111827]"
            >
              {editingJob
                ? `জব এডিট — ${editingJob.id}`
                : "নতুন রিপেয়ার জব এন্ট্রি"}
            </h2>
            <span className="font-mono text-xs border border-[#d1d5db] bg-white px-1.5 py-0.5 rounded-[4px] text-[#0f766e] font-semibold">
              {editingJob ? editingJob.id : nextJobId}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#4b5563] hover:text-[#111827] rounded-[4px]"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {error && (
            <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2 text-xs flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Customer info */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                কাস্টমার নাম <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                id="job-customer-name"
                className="ledger-input"
                placeholder="যেমন: রফিকুল ইসলাম / মালেক টেলিকম"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                ফোন নম্বর <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="tel"
                id="job-customer-phone"
                className="ledger-input num"
                placeholder="017XXXXXXXX"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                কাস্টমার ধরন
              </label>
              <select
                id="job-customer-type"
                className="ledger-select w-full"
                value={customerType}
                onChange={(e) =>
                  setCustomerType(e.target.value as CustomerType)
                }
              >
                <option value="Retail">Retail (খুচরা)</option>
                <option value="B2B">B2B (পার্টনার দোকান)</option>
              </select>
            </div>
          </div>

          {/* Device & Problem */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                মোবাইল মডেল <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                id="job-device-model"
                className="ledger-input"
                placeholder="যেমন: Redmi Note 11"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-7">
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                সমস্যা / কাজ <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                id="job-problem"
                list="common-problems-list"
                className="ledger-input"
                placeholder="যেমন: Display Change, Charging IC Repair, FRP Unlock"
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                required
              />
              <datalist id="common-problems-list">
                {COMMON_PROBLEMS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Auto Customer History & Repeat-Device / Repeat-Warranty Detection */}
          {customerHistory && (
            <div
              id="customer-history-panel"
              className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-[#0f766e]">
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    পুরোনো কাস্টমার: {customerHistory.latestCustomerName} (
                    {customerHistory.totalJobs}টি আগের জব)
                  </span>
                </div>
                {!editingJob &&
                  (customerName.trim() !== customerHistory.latestCustomerName ||
                    customerType !== customerHistory.latestCustomerType) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerName(customerHistory.latestCustomerName);
                        setCustomerType(customerHistory.latestCustomerType);
                      }}
                      className="text-[11px] font-semibold text-[#0f766e] border border-[#99f6e4] bg-[#f0fdfa] rounded-[4px] px-2 py-0.5 hover:bg-[#ccfbf1] cursor-pointer"
                    >
                      নাম ও ধরন অটো-ফিল
                    </button>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] num text-[#111827]">
                <span>
                  মোট বিল:{" "}
                  <strong>{formatBDT(customerHistory.totalSpent)}</strong>
                </span>
                <span>
                  মোট জমা:{" "}
                  <strong className="text-[#15803d]">
                    {formatBDT(customerHistory.totalPaid)}
                  </strong>
                </span>
                <span>
                  পূর্বের বাকি:{" "}
                  <strong
                    className={
                      customerHistory.totalDue > 0
                        ? "text-[#b45309]"
                        : "text-[#15803d]"
                    }
                  >
                    {formatBDT(customerHistory.totalDue)}
                  </strong>
                </span>
              </div>

              {customerHistory.repeatWarrantyAlerts.length > 0 && (
                <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-2.5 py-2 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      রিপিট ওয়ারেন্টি সতর্কতা: এই ডিভাইসটির ওয়ারেন্টি এখনো চালু
                      আছে!
                    </span>
                  </div>
                  {customerHistory.repeatWarrantyAlerts.slice(0, 2).map((a) => (
                    <div key={a.job.id} className="text-[11px] num">
                      • <strong>{a.job.id}</strong> (Seal:{" "}
                      {a.job.seal_code || a.job.id}) — {a.job.device_model} ·{" "}
                      {a.job.problem} — আরও <strong>{a.remainingDays} দিন</strong>{" "}
                      ওয়ারেন্টি বাকি
                    </div>
                  ))}
                </div>
              )}

              {customerHistory.repeatWarrantyAlerts.length === 0 &&
                customerHistory.activeWarranties.length > 0 && (
                  <div className="border border-[#fde68a] bg-[#fffbeb] text-[#b45309] rounded-[4px] px-2.5 py-1.5 text-[11px]">
                    এই কাস্টমারের {customerHistory.activeWarranties.length}টি
                    আগের জবে সক্রিয় ওয়ারেন্টি চালু আছে (
                    {customerHistory.activeWarranties
                      .slice(0, 2)
                      .map((a) => `${a.job.id}: ${a.job.device_model}`)
                      .join(", ")}
                    )।
                  </div>
                )}

              {customerHistory.repeatWarrantyAlerts.length === 0 &&
                customerHistory.repeatDeviceJobs.length > 0 && (
                  <div className="border border-[#d1d5db] bg-white text-[#111827] rounded-[4px] px-2.5 py-1.5 text-[11px]">
                    রিপিট ডিভাইস শনাক্ত: এই মডেল/IMEI আগে{" "}
                    <strong className="num">
                      {customerHistory.repeatDeviceJobs.length}বার
                    </strong>{" "}
                    রিপেয়ার করা হয়েছে (সর্বশেষ:{" "}
                    {customerHistory.repeatDeviceJobs[0].problem})।
                  </div>
                )}

              <div className="border-t border-[#e5e7eb] pt-2 space-y-1 max-h-28 overflow-y-auto ledger-scroll">
                {customerHistory.matchedJobs.slice(0, 4).map((prev) => (
                  <div
                    key={prev.id}
                    className="flex items-center justify-between gap-2 text-[11px] text-[#4b5563]"
                  >
                    <span className="truncate">
                      <strong className="font-mono text-[#0f766e]">
                        {prev.id}
                      </strong>{" "}
                      · {toShopDateKey(prev.created_at)} ·{" "}
                      <span className="text-[#111827] font-medium">
                        {prev.device_model}
                      </span>{" "}
                      ({prev.problem})
                    </span>
                    <span className="num shrink-0 font-semibold">
                      {prev.due_amount > 0 ? (
                        <span className="text-[#b45309]">
                          বাকি {formatBDT(prev.due_amount)}
                        </span>
                      ) : (
                        <span className="text-[#15803d]">{prev.status}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Anti-Dispute Warranty Verification Layer */}
          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-1">
              <span className="text-xs font-bold text-[#0f766e]">
                ওয়ারেন্টি ও শনাক্তকরণ তথ্য (Anti-Dispute Verification)
              </span>
              <span className="text-[11px] text-[#4b5563]">
                IMEI ঐচ্ছিক — ডেড ফোন হলেও Seal Code দিয়ে যাচাই হবে
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Seal / Marker Code{" "}
                  {warrantyDays > 0 && <span className="text-[#b91c1c]">*</span>}
                </label>
                <input
                  type="text"
                  id="job-seal-code"
                  className="ledger-input num font-semibold"
                  placeholder={editingJob ? editingJob.id : nextJobId}
                  value={sealCode}
                  onChange={(e) => setSealCode(e.target.value)}
                  required={warrantyDays > 0}
                />
                <p className="text-[10px] text-[#4b5563] mt-0.5">
                  ফ্লেক্স বা ভেতরের স্টিকারে এই কোড লিখুন
                </p>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  IMEI (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  id="job-imei"
                  className="ledger-input num"
                  placeholder="ফাঁকা রাখলেও হবে (*#06#)"
                  value={imei}
                  onChange={(e) => setImei(e.target.value)}
                />
                {imeiCheck.status !== "empty" && (
                  <div
                    id="job-imei-feedback"
                    className={`mt-1 flex flex-wrap items-center justify-between gap-1 text-[10px] font-medium ${
                      imeiCheck.tone === "valid"
                        ? "text-[#15803d]"
                        : imeiCheck.tone === "error"
                          ? "text-[#b91c1c]"
                          : "text-[#b45309]"
                    }`}
                  >
                    <span>{imeiCheck.labelBn}</span>
                    {imeiCheck.suggestedImei15 &&
                      (imeiCheck.status === "incomplete_14" ||
                        imeiCheck.status === "invalid_checksum") && (
                        <button
                          type="button"
                          onClick={() => setImei(imeiCheck.suggestedImei15 || imei)}
                          className="underline font-mono font-semibold text-[#0f766e] hover:text-[#115e59] cursor-pointer"
                          title={`সঠিক ১৫-ডিজিট IMEI বসাতে ক্লিক করুন: ${imeiCheck.suggestedImei15}`}
                        >
                          {imeiCheck.status === "incomplete_14"
                            ? `+${imeiCheck.expectedCheckDigit} যোগ করুন`
                            : `ঠিক করুন (${imeiCheck.expectedCheckDigit})`}
                        </button>
                      )}
                  </div>
                )}
                {duplicateImeiJobs.length > 0 && (
                  <div
                    id="job-imei-duplicate-warning"
                    className="mt-1 rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-2 py-1 text-[10px] text-[#b45309] leading-snug"
                  >
                    <strong>একই IMEI আগে ছিল:</strong>{" "}
                    {duplicateImeiJobs
                      .slice(0, 2)
                      .map((j) => `${j.id} (${j.customer_name})`)
                      .join(", ")}
                    {duplicateImeiJobs.length > 2
                      ? ` +${duplicateImeiJobs.length - 2}টি`
                      : ""}
                  </div>
                )}
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  ওয়ারেন্টি মেয়াদ (ডেলিভারি থেকে)
                </label>
                <select
                  id="job-warranty-days"
                  className="ledger-select w-full num"
                  value={warrantyDays}
                  onChange={(e) =>
                    setWarrantyDays(Number(e.target.value) as WarrantyDays)
                  }
                >
                  {WARRANTY_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d === 0 ? "0 দিন (ওয়ারেন্টি নেই)" : `${d} দিন`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7">
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  ফিজিক্যাল মার্ক / রঙ / দাগ (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  id="job-physical-mark"
                  className="ledger-input"
                  placeholder="যেমন: নীল বডি, ব্যাকগ্লাসের নিচের ডান কোণায় ফাটল"
                  value={deviceColorMark}
                  onChange={(e) => setDeviceColorMark(e.target.value)}
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  ড্যামেজ প্রুফ ছবি (VPS আপলোড বা লিংক)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    id="job-photo-url"
                    className="ledger-input flex-1 text-xs"
                    placeholder="/api/uploads/... বা URL"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                  />
                  <label className="ledger-btn-secondary px-2.5 py-1.5 text-xs cursor-pointer shrink-0">
                    {uploadingPhoto ? "আপলোড..." : "আপলোড"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handlePhotoUpload}
                      disabled={uploadingPhoto}
                    />
                  </label>
                </div>
                {photoError && (
                  <p className="text-[11px] text-[#b91c1c] mt-1">
                    {photoError}
                  </p>
                )}
                {photoUrl && (
                  <div className="mt-1.5 flex items-center gap-2 rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] p-1.5">
                    <a
                      href={photoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0"
                      title="পূর্ণ ছবি দেখুন"
                    >
                      <img
                        src={photoUrl}
                        alt="ড্যামেজ প্রুফ প্রিভিউ"
                        className="h-10 w-10 rounded-[3px] border border-[#d1d5db] object-cover bg-white"
                      />
                    </a>
                    <span className="text-[11px] text-[#0f766e] font-medium truncate flex-1">
                      ছবি যুক্ত হয়েছে
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoUrl("");
                        setPhotoError(null);
                      }}
                      className="text-[11px] text-[#b91c1c] hover:underline px-1 shrink-0"
                    >
                      মুছুন
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                ওয়ারেন্টি শর্তাবলি
              </label>
              <input
                type="text"
                id="job-warranty-condition"
                className="ledger-input text-xs"
                value={warrantyCondition}
                onChange={(e) => setWarrantyCondition(e.target.value)}
              />
            </div>
          </div>

          {/* Smart Historical Pricing & Compatible Stock Parts Suggester */}
          {(pricingSuggestions.benchmark ||
            (!editingJob && pricingSuggestions.compatibleParts.length > 0)) && (
            <div
              id="smart-pricing-panel"
              className="border border-[#99f6e4] bg-[#f0fdfa] rounded-[4px] p-3 space-y-2 text-xs"
            >
              {pricingSuggestions.benchmark && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[#0f766e]">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span className="num">
                      <strong>
                        আগের {pricingSuggestions.benchmark.matchCount}টি{" "}
                        {pricingSuggestions.benchmark.exactModelMatch
                          ? "একই মডেল"
                          : "সমজাতীয়"}{" "}
                        কাজ:
                      </strong>{" "}
                      মিডিয়ান বিল{" "}
                      <strong className="text-[#111827]">
                        {formatBDT(pricingSuggestions.benchmark.medianCharge)}
                      </strong>{" "}
                      ({formatBDT(pricingSuggestions.benchmark.minCharge)}–
                      {formatBDT(pricingSuggestions.benchmark.maxCharge)}) · গড় পার্টস{" "}
                      {formatBDT(pricingSuggestions.benchmark.avgPartsCost)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!pricingSuggestions.benchmark) return;
                      setServiceCharge(
                        String(pricingSuggestions.benchmark.medianCharge)
                      );
                      if (
                        (Number(partsCost) || 0) === 0 &&
                        pricingSuggestions.benchmark.avgPartsCost > 0
                      ) {
                        setPartsCost(
                          String(pricingSuggestions.benchmark.avgPartsCost)
                        );
                      }
                    }}
                    className="rounded-[4px] border border-[#0f766e] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer shrink-0"
                  >
                    বিল বসান
                  </button>
                </div>
              )}

              {!editingJob && pricingSuggestions.compatibleParts.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[#ccfbf1]">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#111827]">
                    <Package className="w-3.5 h-3.5 text-[#0f766e]" />
                    <span>ম্যাচিং স্টক পার্টস (১-ক্লিকে সিলেক্ট করুন):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pricingSuggestions.compatibleParts.map(({ part, inStock }) => {
                      const selected = usedPartId === part.id;
                      return (
                        <button
                          key={part.id}
                          type="button"
                          disabled={!inStock}
                          onClick={() => {
                            setUsedPartId(part.id);
                            setUsedPartQty("1");
                            setPartsCost(String(part.unit_buy_price));
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] num transition-colors ${
                            !inStock
                              ? "border-[#e5e7eb] bg-[#f3f4f6] text-[#9ca3af] cursor-not-allowed"
                              : selected
                              ? "border-[#0f766e] bg-[#0f766e] text-white font-semibold cursor-pointer"
                              : "border-[#d1d5db] bg-white text-[#111827] hover:border-[#0f766e] cursor-pointer"
                          }`}
                        >
                          <span className="font-semibold truncate max-w-[160px]">
                            {part.part_name}
                          </span>
                          <span className="opacity-80">
                            · স্টক {part.qty_in_stock} · {formatBDT(part.unit_buy_price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional Inventory Part Deduction (New Jobs) */}
          {!editingJob && inventoryParts.length > 0 && (
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-9">
                  <label className="block text-xs font-semibold text-[#111827] mb-1">
                    স্টক থেকে পার্টস ব্যবহার (ঐচ্ছিক — সেভ করলে স্টক অটো কমবে)
                  </label>
                  <select
                    id="job-used-part"
                    className="ledger-select w-full text-xs"
                    value={usedPartId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setUsedPartId(pid);
                      const matched = inventoryParts.find((p) => p.id === pid);
                      if (matched) {
                        const qty = Math.max(1, Number(usedPartQty) || 1);
                        setPartsCost(String(matched.unit_buy_price * qty));
                      }
                    }}
                  >
                    <option value="">
                      -- স্টক থেকে কোনো পার্টস নির্বাচন করা হয়নি --
                    </option>
                    {inventoryParts.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={p.qty_in_stock <= 0}
                      >
                        {p.part_name} ({p.model_compatibility}) — স্টক:{" "}
                        {p.qty_in_stock}টি · ৳{p.unit_buy_price}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[#111827] mb-1">
                    সংখ্যা (Qty)
                  </label>
                  <input
                    type="number"
                    min="1"
                    disabled={!usedPartId}
                    className="ledger-input num text-xs"
                    value={usedPartQty}
                    onChange={(e) => {
                      setUsedPartQty(e.target.value);
                      const matched = inventoryParts.find(
                        (p) => p.id === usedPartId
                      );
                      if (matched) {
                        const qty = Math.max(1, Number(e.target.value) || 1);
                        setPartsCost(String(matched.unit_buy_price * qty));
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Financials & Status */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                সার্ভিস চার্জ (৳)
              </label>
              <input
                type="number"
                id="job-service-charge"
                min="0"
                step="1"
                className="ledger-input num font-semibold"
                placeholder="0"
                value={serviceCharge}
                onChange={(e) => setServiceCharge(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                পার্টস খরচ (৳)
              </label>
              <input
                type="number"
                id="job-parts-cost"
                min="0"
                step="1"
                className="ledger-input num"
                placeholder="0"
                value={partsCost}
                onChange={(e) => setPartsCost(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                নগদ জমা (৳)
              </label>
              <input
                type="number"
                id="job-paid-amount"
                min="0"
                step="1"
                className="ledger-input num"
                placeholder="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                জব স্ট্যাটাস
              </label>
              <select
                id="job-status"
                className="ledger-select w-full"
                value={status}
                onChange={(e) => setStatus(e.target.value as JobStatus)}
              >
                {JOB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live financial summary strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-3 py-2 text-xs">
            <div className="flex items-center gap-4 flex-wrap">
              <span>
                বাকি (Due):{" "}
                <strong
                  className={`num ${
                    financials.due_amount > 0
                      ? "text-[#b45309]"
                      : "text-[#15803d]"
                  }`}
                >
                  {formatBDT(financials.due_amount)}
                </strong>
              </span>
              <span>
                নিট লাভ:{" "}
                <strong
                  className={`num ${
                    financials.net_profit >= 0
                      ? "text-[#15803d]"
                      : "text-[#b91c1c]"
                  }`}
                >
                  {formatBDT(financials.net_profit)}
                </strong>
              </span>
              {editingJob?.delivered_at && (
                <span className="text-[#4b5563] num">
                  ডেলিভারি লকড: {toShopDateKey(editingJob.delivered_at)}
                </span>
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 text-[#111827] cursor-pointer">
              <input
                type="checkbox"
                checked={recordPartsExpense}
                onChange={(e) => setRecordPartsExpense(e.target.checked)}
                className="accent-[#0f766e]"
              />
              <span className="text-[11px]">
                {editingJob
                  ? "অতিরিক্ত পার্টস খরচ ক্যাশবুকে যোগ করুন"
                  : "পার্টস খরচ ক্যাশবুকে অটো এন্ট্রি করুন"}
              </span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1">
              নোট (লক কোড / সিম ট্রে / অতিরিক্ত তথ্য)
            </label>
            <input
              type="text"
              id="job-notes"
              className="ledger-input"
              placeholder="যেমন: প্যাটার্ন L, সিম ট্রে নেই, ব্যাক কভার আলাদা"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {editingJob && events.length > 0 && (
            <div className="border-t border-[#e5e7eb] pt-3">
              <p className="text-xs font-bold text-[#111827] mb-2 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#4b5563]" />
                জব ইভেন্ট লগ (Audit History)
              </p>
              <div className="space-y-1 max-h-32 overflow-y-auto ledger-scroll pr-1">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="text-[11px] flex items-start justify-between gap-2 border-b border-[#f3f4f6] py-1"
                  >
                    <span className="text-[#111827]">{ev.note}</span>
                    <span className="font-mono text-[#4b5563] shrink-0">
                      {formatDateTime(ev.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#e5e7eb] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-secondary"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="ledger-btn-primary"
              id="job-save-btn"
            >
              {saving
                ? "সংরক্ষণ হচ্ছে..."
                : editingJob
                ? "আপডেট সংরক্ষণ করুন"
                : "জব সেভ করুন"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

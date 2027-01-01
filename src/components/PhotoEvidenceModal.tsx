"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Camera, ExternalLink, X } from "lucide-react";
import { toShopDateKey } from "@/lib/format";
import { isLocalUploadUrl, sanitizePhotoUrl } from "@/lib/photoEvidence";
import { RepairJob } from "@/lib/types";

interface PhotoEvidenceModalProps {
  job: RepairJob | null;
  onClose: () => void;
}

export function PhotoEvidenceModal({ job, onClose }: PhotoEvidenceModalProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [job?.id, job?.photo_url]);

  useEffect(() => {
    if (!job) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [job, onClose]);

  if (!job) return null;
  const safeUrl = sanitizePhotoUrl(job.photo_url);
  if (!safeUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-6 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-evidence-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-4 h-4 text-[#0f766e] shrink-0" />
            <h2
              id="photo-evidence-modal-title"
              className="text-sm font-bold text-[#111827] truncate"
            >
              ড্যামেজ প্রুফ ছবি — {job.id}
            </h2>
            <span className="font-mono text-[11px] border border-[#d1d5db] bg-white px-1.5 py-0.5 rounded-[4px] text-[#0f766e] font-semibold shrink-0">
              Seal: {job.seal_code || job.id}
            </span>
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

        <div className="p-4 space-y-3">
          {/* Job Verification Metadata Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-2.5 text-xs">
            <div>
              <div className="text-[10px] text-[#4b5563]">কাস্টমার</div>
              <div className="font-semibold text-[#111827] truncate">
                {job.customer_name}
              </div>
              <div className="num text-[11px] text-[#4b5563]">
                {job.customer_phone}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#4b5563]">ডিভাইস ও সমস্যা</div>
              <div className="font-semibold text-[#111827] truncate">
                {job.device_model}
              </div>
              <div className="text-[11px] text-[#4b5563] truncate">
                {job.problem}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#4b5563]">জমা ও ডেলিভারি</div>
              <div className="num font-semibold text-[#111827]">
                জমা: {toShopDateKey(job.created_at)}
              </div>
              <div className="num text-[11px] text-[#4b5563]">
                ডেলি:{" "}
                {job.delivered_at ? toShopDateKey(job.delivered_at) : "বাকি"}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#4b5563]">স্টোরেজ উৎস</div>
              <div className="font-semibold text-[#0f766e]">
                {isLocalUploadUrl(safeUrl) ? "VPS লোকাল ছবি" : "বাহ্যিক লিংক"}
              </div>
              <div className="text-[11px] text-[#4b5563] truncate">
                IMEI: {job.imei || "নেই"}
              </div>
            </div>
          </div>

          {job.device_color_mark && (
            <div className="border border-[#d1d5db] bg-white rounded-[4px] px-3 py-2 text-xs">
              <span className="font-semibold text-[#4b5563]">
                ফিজিক্যাল মার্ক / দাগ:{" "}
              </span>
              <span className="text-[#111827]">{job.device_color_mark}</span>
            </div>
          )}

          {/* Main Photo Canvas */}
          <div className="border border-[#d1d5db] bg-[#f3f4f6] rounded-[4px] p-2 flex items-center justify-center min-h-[240px] max-h-[60vh] overflow-auto">
            {imgFailed ? (
              <div className="text-center py-8 px-4 space-y-1.5 text-xs text-[#b91c1c]">
                <AlertTriangle className="w-6 h-6 mx-auto" />
                <div className="font-semibold">
                  ছবিটি লোড করা যায়নি।
                </div>
                <div className="text-[11px] text-[#4b5563] break-all">
                  {safeUrl}
                </div>
              </div>
            ) : (
              <img
                src={safeUrl}
                alt={`${job.id} — ${job.device_model} ড্যামেজ প্রুফ ছবি`}
                onError={() => setImgFailed(true)}
                className="max-h-[56vh] w-auto max-w-full rounded-[3px] border border-[#d1d5db] bg-white object-contain"
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ledger-btn-secondary text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              নতুন ট্যাবে পূর্ণ ছবি খুলুন
            </a>
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-primary text-xs"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

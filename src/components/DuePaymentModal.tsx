"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatBDT } from "@/lib/format";
import { RepairJob } from "@/lib/types";

interface DuePaymentModalProps {
  job: RepairJob | null;
  onClose: () => void;
}

export function DuePaymentModal({ job, onClose }: DuePaymentModalProps) {
  const { recordJobPayment } = useLedger();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (job) {
      setAmount(String(job.due_amount));
      setNote(`জব ${job.id} বাকি জমা — ${job.customer_name}`);
    }
  }, [job]);

  if (!job) return null;

  const numAmount = Number(amount) || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount <= 0) return;
    await recordJobPayment(job.id, numAmount, note);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
          <h2 className="text-sm font-bold text-[#111827]">
            বাকি পেমেন্ট জমা নিন — <span className="num text-[#0f766e]">{job.id}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#4b5563] hover:text-[#111827]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#4b5563]">কাস্টমার:</span>
              <span className="font-semibold">{job.customer_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4b5563]">মডেল:</span>
              <span>{job.device_model}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4b5563]">মোট বিল / জমা:</span>
              <span className="num">
                {formatBDT(job.service_charge)} / {formatBDT(job.paid_amount)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#e5e7eb] pt-1 font-bold">
              <span>বর্তমান বাকি (Due):</span>
              <span className="num text-[#b45309]">{formatBDT(job.due_amount)}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1">
              জমার পরিমাণ (৳)
            </label>
            <input
              type="number"
              min="1"
              step="1"
              className="ledger-input num font-semibold"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1">
              নোট / বিবরণ
            </label>
            <input
              type="text"
              className="ledger-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e5e7eb]">
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-secondary"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={numAmount <= 0}
              className="ledger-btn-primary"
            >
              ক্যাশবুকে জমা করুন
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

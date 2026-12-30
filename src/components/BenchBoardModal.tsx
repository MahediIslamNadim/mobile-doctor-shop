"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Edit3,
  Kanban,
  MessageCircle,
  Printer,
  Search,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { buildReadyPickupWhatsAppUrl } from "@/lib/dailyOps";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  BENCH_STAGE_TITLES,
  BENCH_STAGES,
  BenchStage,
  buildBenchBoardState,
} from "@/lib/benchBoard";
import { CustomerType, JobStatus, RepairJob } from "@/lib/types";
import { CustomerTypeBadge } from "./StatusBadge";

interface BenchBoardModalProps {
  open: boolean;
  onClose: () => void;
  onEditJob: (job: RepairJob) => void;
  onOpenReceipt: (job: RepairJob) => void;
}

const STAGE_ACCENTS: Record<
  BenchStage,
  { headerBg: string; badge: string; nextLabel: string; prevLabel: string }
> = {
  Pending: {
    headerBg: "bg-[#f9fafb]",
    badge: "bg-[#f3f4f6] text-[#374151] border-[#d1d5db]",
    nextLabel: "কাজ শুরু",
    prevLabel: "",
  },
  Working: {
    headerBg: "bg-[#fffbeb]",
    badge: "bg-[#fef3c7] text-[#b45309] border-[#fde68a]",
    nextLabel: "রেডি করুন",
    prevLabel: "পেন্ডিং",
  },
  Ready: {
    headerBg: "bg-[#f0fdf4]",
    badge: "bg-[#dcfce7] text-[#15803d] border-[#bbf7d0]",
    nextLabel: "ডেলিভার্ড",
    prevLabel: "কাজ চলছে",
  },
};

export function BenchBoardModal({
  open,
  onClose,
  onEditJob,
  onOpenReceipt,
}: BenchBoardModalProps) {
  const { jobs, settings, updateJobStatus, showToast } = useLedger();

  const [query, setQuery] = useState("");
  const [customerType, setCustomerType] = useState<"ALL" | CustomerType>("ALL");
  const [onlyUrgent, setOnlyUrgent] = useState(false);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [showDeliveredToday, setShowDeliveredToday] = useState(false);

  const todayKey = todayDateKey();

  const board = useMemo(
    () =>
      buildBenchBoardState(
        jobs,
        todayKey,
        { query, customerType, onlyUrgent },
        2
      ),
    [jobs, todayKey, query, customerType, onlyUrgent]
  );

  if (!open) return null;

  const handleMoveStage = async (job: RepairJob, targetStatus: JobStatus) => {
    if (
      targetStatus === "Delivered" &&
      job.due_amount > 0 &&
      !window.confirm(
        `${job.id} (${job.customer_name}) জবে এখনো ${formatBDT(
          job.due_amount
        )} বাকি আছে। বাকি রেখেই ডেলিভার্ড মার্ক করতে চান?`
      )
    ) {
      return;
    }

    setBusyJobId(job.id);
    try {
      await updateJobStatus(
        job.id,
        targetStatus,
        `বেঞ্চ বোর্ড থেকে স্ট্যাটাস পরিবর্তন: ${job.status} → ${targetStatus}`
      );
      showToast(`${job.id} → ${targetStatus} আপডেট হয়েছে।`);
    } finally {
      setBusyJobId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="ওয়ার্কশপ বেঞ্চ ক্যানবান স্ট্যাটাস বোর্ড"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Kanban className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-xs font-bold text-[#111827]">
                ওয়ার্কশপ বেঞ্চ স্ট্যাটাস বোর্ড (Pending → Working → Ready → Delivered)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                সব সক্রিয় রিপেয়ার ফোন এক স্ক্রিনে দেখুন, ১-ক্লিকে স্টেজ এগিয়ে নিন এবং রেডি হলেই WhatsApp মেসেজ পাঠান
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:bg-[#f3f4f6] cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#d1d5db] bg-white text-xs num">
          <div className="px-4 py-2.5 border-b sm:border-b-0 border-r border-[#e5e7eb]">
            <div className="text-[11px] text-[#4b5563]">মোট সক্রিয় বেঞ্চ জব</div>
            <div className="text-base font-bold text-[#111827]">
              {board.totalActiveCount}টি{" "}
              <span className="text-[11px] font-medium text-[#4b5563]">
                ({formatBDT(board.activeChargeTotal)})
              </span>
            </div>
          </div>
          <div className="px-4 py-2.5 border-b sm:border-b-0 sm:border-r border-[#e5e7eb]">
            <div className="text-[11px] text-[#4b5563]">পেন্ডিং / কাজ চলছে</div>
            <div className="text-base font-bold text-[#0f766e]">
              {board.columns.Pending.length} / {board.columns.Working.length}টি
            </div>
          </div>
          <div className="px-4 py-2.5 border-r border-[#e5e7eb]">
            <div className="text-[11px] text-[#4b5563]">ডেলিভারির জন্য রেডি</div>
            <div className="text-base font-bold text-[#15803d]">
              {board.columns.Ready.length}টি{" "}
              <span className="text-[11px] font-medium text-[#4b5563]">
                (বাকি {formatBDT(board.readyReceivableTotal)})
              </span>
            </div>
          </div>
          <div className="px-4 py-2.5">
            <div className="text-[11px] text-[#4b5563]">জরুরি / ওভারডিউ (২+ দিন)</div>
            <div
              className={`text-base font-bold ${
                board.urgentCount > 0 ? "text-[#b91c1c]" : "text-[#15803d]"
              }`}
            >
              {board.urgentCount}টি
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-[#f9fafb] flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ledger-input bg-white pl-8 py-1 text-xs"
              placeholder="Job ID, কাস্টমার, ফোন বা মডেল দিয়ে খুঁজুন..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="inline-flex rounded-[4px] border border-[#d1d5db] bg-white overflow-hidden">
            {(["ALL", "Retail", "B2B"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setCustomerType(type)}
                className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  customerType === type
                    ? "bg-[#0f766e] text-white"
                    : "text-[#374151] hover:bg-[#f3f4f6]"
                }`}
              >
                {type === "ALL" ? "সব" : type}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#d1d5db] rounded-[4px] bg-white cursor-pointer">
            <input
              type="checkbox"
              checked={onlyUrgent}
              onChange={(e) => setOnlyUrgent(e.target.checked)}
              className="accent-[#b91c1c]"
            />
            <span className="font-medium text-[#111827] text-[11px]">
              শুধু জরুরি (২+ দিন)
            </span>
          </label>
        </div>

        {/* 3-Column Bench Board */}
        <div className="flex-1 overflow-y-auto ledger-scroll p-4 bg-[#f3f4f6]">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
            {BENCH_STAGES.map((stage) => {
              const items = board.columns[stage];
              const style = STAGE_ACCENTS[stage];

              return (
                <section
                  key={stage}
                  className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
                >
                  <div
                    className={`px-3 py-2 border-b border-[#d1d5db] ${style.headerBg} flex items-center justify-between gap-2`}
                  >
                    <h3 className="text-xs font-bold text-[#111827]">
                      {BENCH_STAGE_TITLES[stage]}
                    </h3>
                    <span
                      className={`num px-1.5 py-0.5 rounded-[4px] border text-[11px] font-bold ${style.badge}`}
                    >
                      {items.length}
                    </span>
                  </div>

                  <div className="p-2.5 space-y-2 max-h-[54vh] overflow-y-auto ledger-scroll">
                    {items.length === 0 ? (
                      <div className="py-8 text-center text-[11px] text-[#6b7280]">
                        এই ধাপে কোনো জব নেই।
                      </div>
                    ) : (
                      items.map(({ job, ageDays, isUrgent, prevStage, nextStage }) => {
                        const isBusy = busyJobId === job.id;
                        const waUrl =
                          stage === "Ready"
                            ? buildReadyPickupWhatsAppUrl(job, settings)
                            : null;

                        return (
                          <article
                            key={job.id}
                            className={`border rounded-[4px] p-2.5 space-y-2 bg-white ${
                              isUrgent
                                ? "border-[#fca5a5]"
                                : "border-[#d1d5db]"
                            }`}
                          >
                            {/* Top Row: ID, Type, Age */}
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-[#0f766e]">
                                  {job.id}
                                </span>
                                <CustomerTypeBadge type={job.customer_type} />
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border text-[10px] font-semibold num ${
                                  isUrgent
                                    ? "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                                    : "bg-[#f9fafb] text-[#4b5563] border-[#e5e7eb]"
                                }`}
                              >
                                <Clock className="w-2.5 h-2.5" />
                                {ageDays === 0 ? "আজ" : `${ageDays} দিন`}
                              </span>
                            </div>

                            {/* Device & Problem */}
                            <div>
                              <div className="text-xs font-bold text-[#111827] leading-snug">
                                {job.device_model}
                              </div>
                              <div className="text-[11px] text-[#4b5563] truncate">
                                {job.problem}
                              </div>
                            </div>

                            {/* Customer & Financials */}
                            <div className="flex items-center justify-between gap-2 text-[11px] border-t border-[#f3f4f6] pt-1.5">
                              <div className="truncate text-[#374151]">
                                <span className="font-medium">
                                  {job.customer_name}
                                </span>
                                {job.customer_phone && (
                                  <span className="text-[#6b7280] num ml-1">
                                    · {job.customer_phone}
                                  </span>
                                )}
                              </div>
                              <div className="num whitespace-nowrap text-right">
                                <span className="font-bold text-[#111827]">
                                  {formatBDT(job.service_charge)}
                                </span>
                                {job.due_amount > 0 && (
                                  <span className="text-[#b91c1c] font-semibold ml-1">
                                    (বাকি {formatBDT(job.due_amount)})
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Action Row */}
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[#f3f4f6]">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onEditJob(job);
                                  }}
                                  className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:bg-[#f3f4f6] cursor-pointer"
                                  title="জব এডিট"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenReceipt(job);
                                  }}
                                  className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:bg-[#f3f4f6] cursor-pointer"
                                  title="রিসিপ্ট / টোকেন"
                                >
                                  <Printer className="w-3 h-3" />
                                </button>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] text-[10px] font-semibold hover:bg-[#dcfce7]"
                                    title="ফোন রেডি WhatsApp মেসেজ পাঠান"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    WhatsApp
                                  </a>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                {prevStage && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleMoveStage(job, prevStage)
                                    }
                                    className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#374151] text-[10px] font-semibold hover:bg-[#f3f4f6] disabled:opacity-50 cursor-pointer"
                                  >
                                    <ArrowLeft className="w-3 h-3" />
                                    {style.prevLabel}
                                  </button>
                                )}
                                {nextStage && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleMoveStage(job, nextStage)
                                    }
                                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-[4px] border border-[#0f766e] bg-[#0f766e] text-white text-[10px] font-semibold hover:bg-[#115e59] disabled:opacity-50 cursor-pointer"
                                  >
                                    {nextStage === "Delivered" ? (
                                      <CheckCircle2 className="w-3 h-3" />
                                    ) : null}
                                    {style.nextLabel}
                                    {nextStage !== "Delivered" ? (
                                      <ArrowRight className="w-3 h-3" />
                                    ) : null}
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Today's Delivered Strip */}
          <div className="mt-3 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setShowDeliveredToday((prev) => !prev)}
              className="w-full px-3.5 py-2 bg-[#f9fafb] flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#f3f4f6]"
            >
              <span className="font-semibold text-[#15803d] flex items-center gap-1.5 num">
                <CheckCircle2 className="w-3.5 h-3.5" />
                আজকে ডেলিভার্ড সম্পন্ন ({board.deliveredToday.length}টি)
              </span>
              <span className="text-[11px] text-[#4b5563]">
                {showDeliveredToday ? "লুকান" : "তালিকা দেখুন"}
              </span>
            </button>
            {showDeliveredToday && (
              <div className="border-t border-[#e5e7eb] divide-y divide-[#f3f4f6]">
                {board.deliveredToday.length === 0 ? (
                  <div className="px-3.5 py-3 text-[11px] text-[#6b7280]">
                    আজ এখনো কোনো ফোন ডেলিভার্ড হয়নি।
                  </div>
                ) : (
                  board.deliveredToday.map((job) => (
                    <div
                      key={job.id}
                      className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#0f766e]">
                          {job.id}
                        </span>
                        <span className="font-semibold text-[#111827]">
                          {job.device_model}
                        </span>
                        <span className="text-[#4b5563]">
                          ({job.customer_name})
                        </span>
                      </div>
                      <div className="num font-semibold text-[#15803d]">
                        {formatBDT(job.service_charge)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

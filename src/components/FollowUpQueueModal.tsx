"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Phone,
  Printer,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  buildFollowUpQueueCsv,
  computeFollowUpQueue,
  FollowUpCategory,
  FollowUpFilterTab,
  FollowUpItem,
} from "@/lib/followUpQueue";
import { formatBDT, todayDateKey } from "@/lib/format";
import { RepairJob } from "@/lib/types";

interface FollowUpQueueModalProps {
  open: boolean;
  onClose: () => void;
  onEditJob: (job: RepairJob) => void;
  onOpenReceipt: (job: RepairJob) => void;
}

const CATEGORY_BADGE: Record<
  FollowUpCategory,
  { label: string; className: string }
> = {
  UNCLAIMED_STALE: {
    label: "অদাবীকৃত",
    className: "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]",
  },
  READY_PICKUP: {
    label: "রেডি পিকআপ",
    className: "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]",
  },
  WARRANTY_EXPIRING: {
    label: "ওয়ারেন্টি চেক-ইন",
    className: "border-[#fde68a] bg-[#fffbeb] text-[#92400e]",
  },
  RETURNED_PICKUP: {
    label: "রিটার্নড পিকআপ",
    className: "border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]",
  },
};

export function FollowUpQueueModal({
  open,
  onClose,
  onEditJob,
  onOpenReceipt,
}: FollowUpQueueModalProps) {
  const { jobs, settings } = useLedger();
  const [filterTab, setFilterTab] = useState<FollowUpFilterTab>("ALL");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery("");
      setFilterTab("ALL");
      setCopiedId(null);
    }
  }, [open]);

  const summary = useMemo(
    () =>
      computeFollowUpQueue(jobs, {
        shop_name: settings.shop_name,
        shop_location: settings.shop_location,
        shop_phone: settings.shop_phone,
      }),
    [jobs, settings.shop_name, settings.shop_location, settings.shop_phone]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return summary.items.filter((item) => {
      if (filterTab !== "ALL" && item.category !== filterTab) return false;
      if (!q) return true;
      const haystack = [
        item.job.id,
        item.job.customer_name,
        item.job.customer_phone,
        item.job.device_model,
        item.job.problem,
        item.reasonLabel,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [summary.items, filterTab, query]);

  if (!open) return null;

  const handleCopyMessage = async (item: FollowUpItem) => {
    try {
      await navigator.clipboard.writeText(item.whatsappMessage);
      setCopiedId(item.job.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === item.job.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleExportCsv = () => {
    const csv = buildFollowUpQueueCsv(filteredItems);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mobile-doctor-followup-${todayDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: FollowUpFilterTab; label: string; count: number }> = [
    { id: "ALL", label: "সবগুলো", count: summary.totalCount },
    {
      id: "UNCLAIMED_STALE",
      label: "অদাবীকৃত (৭+ দিন)",
      count: summary.unclaimedStaleCount,
    },
    {
      id: "READY_PICKUP",
      label: "ডেলিভারি রেডি",
      count: summary.readyPickupCount,
    },
    {
      id: "WARRANTY_EXPIRING",
      label: "ওয়ারেন্টি চেক-ইন",
      count: summary.warrantyExpiringCount,
    },
    {
      id: "RETURNED_PICKUP",
      label: "রিটার্নড",
      count: summary.returnedPickupCount,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="followup-queue-title"
      id="followup-queue-modal"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="w-4 h-4 text-[#0f766e] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="followup-queue-title"
                  className="text-sm font-bold text-[#111827] truncate"
                >
                  কাস্টমার পিকআপ ও ফলো-আপ কিউ
                </h2>
                <span className="num text-[11px] font-semibold px-1.5 py-0.5 rounded-[4px] border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]">
                  {summary.totalCount}টি কাজ
                </span>
              </div>
              <p className="text-[11px] text-[#4b5563]">
                রেডি ফোন ডেলিভারি, ৭+ দিন অদাবীকৃত ডিভাইস ও ৭ দিনের মধ্যে শেষ হওয়া ওয়ারেন্টিতে ১-ক্লিক WhatsApp ফলো-আপ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredItems.length === 0}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs disabled:opacity-50"
              id="followup-export-csv-btn"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV এক্সপোর্ট</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
              aria-label="বন্ধ করুন"
              id="followup-close-btn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4 Compact KPI Strips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-4 py-3 border-b border-[#e5e7eb] bg-white">
          <div className="border border-[#d1d5db] rounded-[4px] px-3 py-2 bg-[#f9fafb]">
            <div className="text-[11px] text-[#4b5563] font-medium">
              ডেলিভারি রেডি
            </div>
            <div className="num text-base font-bold text-[#0f766e] mt-0.5">
              {summary.readyPickupCount}টি
            </div>
          </div>
          <div className="border border-[#fecaca] rounded-[4px] px-3 py-2 bg-[#fef2f2]">
            <div className="text-[11px] text-[#991b1b] font-medium flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              <span>অদাবীকৃত (৭+ দিন)</span>
            </div>
            <div className="num text-base font-bold text-[#b91c1c] mt-0.5">
              {summary.unclaimedStaleCount}টি
            </div>
          </div>
          <div className="border border-[#fde68a] rounded-[4px] px-3 py-2 bg-[#fffbeb]">
            <div className="text-[11px] text-[#92400e] font-medium flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              <span>ওয়ারেন্টি শেষ (৭ দিন)</span>
            </div>
            <div className="num text-base font-bold text-[#92400e] mt-0.5">
              {summary.warrantyExpiringCount}টি
            </div>
          </div>
          <div className="border border-[#d1d5db] rounded-[4px] px-3 py-2 bg-[#f9fafb]">
            <div className="text-[11px] text-[#4b5563] font-medium">
              রেডি জবে আদায়যোগ্য বাকি
            </div>
            <div className="num text-base font-bold text-[#111827] mt-0.5">
              {formatBDT(summary.totalPendingDueOnReady)}
            </div>
          </div>
        </div>

        {/* Filters + Search */}
        <div className="px-4 py-2.5 border-b border-[#e5e7eb] bg-[#f9fafb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((t) => {
              const active = filterTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTab(t.id)}
                  className={`px-2.5 py-1 rounded-[4px] text-xs font-medium border cursor-pointer transition-colors ${
                    active
                      ? "bg-[#0f766e] text-white border-[#0f766e]"
                      : "bg-white text-[#374151] border-[#d1d5db] hover:bg-[#f3f4f6]"
                  }`}
                >
                  {t.label}{" "}
                  <span
                    className={`num ml-1 text-[10px] ${
                      active ? "text-[#ccfbf1]" : "text-[#6b7280]"
                    }`}
                  >
                    ({t.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="নাম, ফোন, মডেল বা Job ID খুঁজুন..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#d1d5db] rounded-[4px] text-[#111827] placeholder:text-[#9ca3af] focus:outline-none focus:border-[#0f766e]"
              id="followup-search-input"
            />
          </div>
        </div>

        {/* Queue Table */}
        <div className="flex-1 overflow-auto">
          {filteredItems.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#4b5563]">
              এই ফিল্টারে কোনো ফলো-আপ জব নেই — সব কাস্টমার আপ-টু-ডেট আছে।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#f3f4f6] border-b border-[#d1d5db] sticky top-0 z-10 text-[11px] text-[#374151]">
                <tr>
                  <th className="py-2 px-3 font-semibold">Job & কাস্টমার</th>
                  <th className="py-2 px-3 font-semibold">ডিভাইস ও কাজ</th>
                  <th className="py-2 px-3 font-semibold">ফলো-আপ কারণ</th>
                  <th className="py-2 px-3 font-semibold text-right">বাকি</th>
                  <th className="py-2 px-3 font-semibold text-right">
                    দ্রুত অ্যাকশন
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filteredItems.map((item) => {
                  const badge = CATEGORY_BADGE[item.category];
                  return (
                    <tr
                      key={`${item.job.id}-${item.category}`}
                      className="hover:bg-[#f9fafb]"
                    >
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-[#111827]">
                            {item.job.id}
                          </span>
                          {item.job.customer_type === "B2B" && (
                            <span className="text-[10px] font-semibold px-1 py-0.2 rounded-[3px] border border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]">
                              B2B
                            </span>
                          )}
                        </div>
                        <div className="font-medium text-[#111827] mt-0.5">
                          {item.job.customer_name}
                        </div>
                        <div className="num text-[11px] text-[#4b5563]">
                          {item.job.customer_phone || "ফোন নেই"}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top">
                        <div className="font-semibold text-[#111827]">
                          {item.job.device_model}
                        </div>
                        <div className="text-[11px] text-[#4b5563] mt-0.5">
                          {item.job.problem}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top">
                        <span
                          className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <div className="text-[11px] text-[#374151] mt-1 font-medium">
                          {item.reasonLabel}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                        <div
                          className={`num font-bold ${
                            item.job.due_amount > 0
                              ? "text-[#b91c1c]"
                              : "text-[#15803d]"
                          }`}
                        >
                          {item.job.due_amount > 0
                            ? formatBDT(item.job.due_amount)
                            : "পরিশোধিত"}
                        </div>
                        <div className="num text-[10px] text-[#6b7280] mt-0.5">
                          বিল: {formatBDT(item.job.service_charge)}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          {item.whatsappUrl && (
                            <a
                              href={item.whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#0f766e] bg-[#0f766e] text-white text-[11px] font-semibold hover:bg-[#115e59]"
                              title="WhatsApp-এ প্রি-ফিল্ড বাংলা মেসেজ পাঠান"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                          {item.telHref && (
                            <a
                              href={item.telHref}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#111827] text-[11px] font-medium hover:bg-[#f3f4f6]"
                              title="সরাসরি কল করুন"
                            >
                              <Phone className="w-3 h-3 text-[#4b5563]" />
                              <span>কল</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#374151] text-[11px] font-medium hover:bg-[#f3f4f6] cursor-pointer"
                            title="মেসেজ কপি করুন"
                          >
                            {copiedId === item.job.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#15803d]" />
                                <span className="text-[#15803d]">কপি</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-[#4b5563]" />
                                <span>মেসেজ</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenReceipt(item.job);
                            }}
                            className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
                            title="রিসিপ্ট প্রিন্ট"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onEditJob(item.job);
                            }}
                            className="p-1 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
                            title="জব এডিট / স্ট্যাটাস আপডেট"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

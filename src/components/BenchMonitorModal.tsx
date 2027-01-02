"use client";

import { PrintPortal } from "./PrintPortal";
import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  MessageCircle,
  Pencil,
  Phone,
  Printer,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  BenchSlaCategory,
  buildBenchStatusWhatsAppUrl,
  computeBenchMonitorReport,
} from "@/lib/benchMonitor";
import { formatBDT } from "@/lib/format";
import { matchesNormalizedSearch } from "@/lib/textNormalize";
import { CustomerType, RepairJob } from "@/lib/types";
import { CustomerTypeBadge, JobStatusBadge } from "./StatusBadge";

interface BenchMonitorModalProps {
  open: boolean;
  onClose: () => void;
  onEditJob: (job: RepairJob) => void;
}

const SLA_LABELS: Record<BenchSlaCategory, string> = {
  overdue_pending: "চেক বিলম্বিত (২+ দিন)",
  stuck_working: "বেঞ্চে আটকে (৪+ দিন)",
  unclaimed_ready: "আনক্লেইমড রেডি (৭+ দিন)",
  on_track: "স্বাভাবিক (On Track)",
};

const SLA_STYLES: Record<BenchSlaCategory, string> = {
  overdue_pending: "bg-[#fffbeb] border-[#fde68a] text-[#b45309]",
  stuck_working: "bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]",
  unclaimed_ready: "bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]",
  on_track: "bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]",
};

export function BenchMonitorModal({
  open,
  onClose,
  onEditJob,
}: BenchMonitorModalProps) {
  const { jobs, settings } = useLedger();
  const [categoryFilter, setCategoryFilter] = useState<
    BenchSlaCategory | "ALL" | "OVERDUE"
  >("ALL");
  const [typeFilter, setTypeFilter] = useState<CustomerType | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const report = useMemo(() => computeBenchMonitorReport(jobs), [jobs]);

  const filteredItems = useMemo(() => {
    return report.items.filter((item) => {
      if (categoryFilter === "OVERDUE" && !item.isOverdue) return false;
      if (
        categoryFilter !== "ALL" &&
        categoryFilter !== "OVERDUE" &&
        item.slaCategory !== categoryFilter
      ) {
        return false;
      }
      if (typeFilter !== "ALL" && item.job.customer_type !== typeFilter) {
        return false;
      }
      return matchesNormalizedSearch(
        [
          item.job.id,
          item.job.customer_name,
          item.job.customer_phone,
          item.job.device_model,
          item.job.problem,
        ],
        search
      );
    });
  }, [report.items, categoryFilter, typeFilter, search]);

  if (!open) return null;

  return (
    <PrintPortal>
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bench-monitor-title"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden print:max-h-none print:max-w-none print:border-0 print:rounded-none print:overflow-visible">
        {/* Screen Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2
                id="bench-monitor-title"
                className="text-sm font-bold text-[#111827]"
              >
                ওয়ার্কবেঞ্চ SLA ও আনক্লেইমড ফোন ট্র্যাকার (Bench Monitor)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                তারিখ: <span className="num">{report.referenceDateKey}</span> · সক্রিয় জব:{" "}
                <span className="num font-semibold text-[#111827]">
                  {report.totalActive}টি
                </span>{" "}
                · SLA অ্যালার্ট:{" "}
                <span className="num font-semibold text-[#b91c1c]">
                  {report.totalOverdueCount}টি
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="ledger-btn-secondary py-1 px-2.5 text-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              বেঞ্চ শিট প্রিন্ট
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ledger-btn-secondary p-1.5"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Header */}
        <div className="hidden print:block px-4 py-3 border-b border-[#d1d5db]">
          <h1 className="text-base font-bold text-[#111827]">
            {settings.shop_name} — ওয়ার্কবেঞ্চ SLA ও সক্রিয় জব চেকলিস্ট
          </h1>
          <p className="text-xs text-[#4b5563]">
            {settings.shop_location} · তারিখ: {report.referenceDateKey} · সক্রিয়:{" "}
            {report.totalActive}টি · অ্যালার্ট: {report.totalOverdueCount}টি
          </p>
        </div>

        {/* 4 SLA Summary Cards + Filters */}
        <div className="p-3 sm:p-4 border-b border-[#e5e7eb] bg-[#f3f4f6]/60 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                key: "ALL" as const,
                label: "সব সক্রিয় জব",
                count: report.totalActive,
                accent: "text-[#0f766e]",
              },
              {
                key: "overdue_pending" as const,
                label: "চেক বিলম্বিত (Pending ২+ দিন)",
                count: report.overduePendingCount,
                accent: "text-[#b45309]",
              },
              {
                key: "stuck_working" as const,
                label: "বেঞ্চে আটকে (Working ৪+ দিন)",
                count: report.stuckWorkingCount,
                accent: "text-[#b91c1c]",
              },
              {
                key: "unclaimed_ready" as const,
                label: "আনক্লেইমড রেডি (Ready ৭+ দিন)",
                count: report.unclaimedReadyCount,
                accent: "text-[#c2410c]",
              },
            ].map((card) => {
              const active = categoryFilter === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() =>
                    setCategoryFilter((prev) =>
                      prev === card.key ? "ALL" : card.key
                    )
                  }
                  className={`text-left border rounded-[4px] px-3 py-2 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#f0fdfa] border-[#0f766e]"
                      : "bg-white border-[#d1d5db] hover:border-[#9ca3af]"
                  }`}
                >
                  <div className="text-[11px] font-semibold text-[#4b5563]">
                    {card.label}
                  </div>
                  <div className={`num text-lg font-bold mt-0.5 ${card.accent}`}>
                    {card.count}টি
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="জব আইডি, কাস্টমার, ফোন বা মডেল খুঁজুন..."
                className="ledger-input pl-8 py-1.5 text-xs w-full"
              />
            </div>
            <div className="flex items-center gap-1">
              {(["ALL", "Retail", "B2B"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1.5 rounded-[4px] border text-xs font-semibold cursor-pointer ${
                    typeFilter === t
                      ? "bg-[#0f766e] text-white border-[#0f766e]"
                      : "bg-white text-[#4b5563] border-[#d1d5db] hover:bg-[#f9fafb]"
                  }`}
                >
                  {t === "ALL" ? "সব" : t}
                </button>
              ))}
              {report.totalOverdueCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCategoryFilter((prev) =>
                      prev === "OVERDUE" ? "ALL" : "OVERDUE"
                    )
                  }
                  className={`px-2.5 py-1.5 rounded-[4px] border text-xs font-semibold cursor-pointer ${
                    categoryFilter === "OVERDUE"
                      ? "bg-[#b91c1c] text-white border-[#b91c1c]"
                      : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                  }`}
                >
                  শুধু অ্যালার্ট ({report.totalOverdueCount})
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bench Table */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 ledger-scroll">
          {report.unclaimedReadyCount > 0 && (
            <div className="border border-[#fed7aa] bg-[#fff7ed] rounded-[4px] px-3 py-2 text-xs text-[#c2410c] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>{report.unclaimedReadyCount}টি রেডি ফোন</strong> ৭ দিনের বেশি সময় ধরে দোকানে জমা আছে — কাস্টমারকে পিকআপ রিমাইন্ডার দিন।
              </span>
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="border border-[#d1d5db] rounded-[4px] py-10 text-center text-xs text-[#6b7280] bg-[#f9fafb]">
              এই ফিল্টারে কোনো সক্রিয় ওয়ার্কবেঞ্চ জব পাওয়া যায়নি।
            </div>
          ) : (
            <div className="border border-[#d1d5db] rounded-[4px] overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                    <th className="px-3 py-2 font-semibold">Job ID</th>
                    <th className="px-3 py-2 font-semibold">কাস্টমার</th>
                    <th className="px-3 py-2 font-semibold">মডেল ও সমস্যা</th>
                    <th className="px-3 py-2 font-semibold">স্ট্যাটাস</th>
                    <th className="px-3 py-2 font-semibold">বেঞ্চে সময় / SLA</th>
                    <th className="px-3 py-2 font-semibold text-right">বাকি</th>
                    <th className="px-3 py-2 font-semibold text-right no-print">
                      অ্যাকশন
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {filteredItems.map((item) => {
                    const waUrl = buildBenchStatusWhatsAppUrl(item, settings);
                    return (
                      <tr key={item.job.id} className="hover:bg-[#f9fafb]">
                        <td className="px-3 py-2 font-mono font-semibold text-[#0f766e] whitespace-nowrap">
                          <div>{item.job.id}</div>
                          <div className="text-[10px] font-normal text-[#6b7280]">
                            {item.dateKey}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#111827]">
                              {item.job.customer_name}
                            </span>
                            <CustomerTypeBadge type={item.job.customer_type} />
                          </div>
                          <div className="num text-[11px] text-[#4b5563]">
                            {item.job.customer_phone || "ফোন নেই"}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-[#111827]">
                            {item.job.device_model}
                          </div>
                          <div className="text-[11px] text-[#4b5563]">
                            {item.job.problem}
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <JobStatusBadge status={item.job.status} />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 num text-[10px] font-bold px-2 py-0.5 border rounded-[3px] ${SLA_STYLES[item.slaCategory]}`}
                          >
                            {item.ageDays} দিন · {SLA_LABELS[item.slaCategory]}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right num font-semibold text-[#b45309] whitespace-nowrap">
                          {item.job.due_amount > 0
                            ? formatBDT(item.job.due_amount)
                            : "০"}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            {item.job.customer_phone && (
                              <a
                                href={`tel:${item.job.customer_phone}`}
                                className="inline-flex items-center rounded-[4px] border border-[#d1d5db] bg-white p-1 text-[#111827] hover:bg-[#f3f4f6]"
                                title="কল করুন"
                              >
                                <Phone className="w-3 h-3" />
                              </a>
                            )}
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#dcfce7]"
                                title="WhatsApp আপডেট পাঠান"
                              >
                                <MessageCircle className="w-3 h-3" />
                                আপডেট
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onEditJob(item.job);
                              }}
                              className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] font-semibold text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              খুলুন
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
    </PrintPortal>
  );
}

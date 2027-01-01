"use client";

import { PrintPortal } from "./PrintPortal";
import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Clock,
  MessageCircle,
  Phone,
  Printer,
  Search,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  buildCustomerTotalDueWhatsAppUrl,
  computeDueAgingReport,
  DueAgingBucketKey,
} from "@/lib/dueAging";
import { formatBDT } from "@/lib/format";
import { CustomerType, RepairJob } from "@/lib/types";
import { CustomerTypeBadge } from "./StatusBadge";

interface DueAgingModalProps {
  open: boolean;
  onClose: () => void;
  onCollectDue: (job: RepairJob) => void;
}

const BUCKET_BADGE_STYLES: Record<DueAgingBucketKey, string> = {
  "0-7": "bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]",
  "8-15": "bg-[#fffbeb] border-[#fde68a] text-[#b45309]",
  "16-30": "bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]",
  "30+": "bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]",
};

export function DueAgingModal({
  open,
  onClose,
  onCollectDue,
}: DueAgingModalProps) {
  const { jobs, settings } = useLedger();
  const [bucketFilter, setBucketFilter] = useState<DueAgingBucketKey | "ALL">("ALL");
  const [typeFilter, setTypeFilter] = useState<CustomerType | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const report = useMemo(() => computeDueAgingReport(jobs), [jobs]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.groups.filter((g) => {
      if (bucketFilter !== "ALL" && g.highestBucket !== bucketFilter) {
        return false;
      }
      if (typeFilter !== "ALL" && g.customer_type !== typeFilter) {
        return false;
      }
      if (q) {
        const matchHeader =
          g.customer_name.toLowerCase().includes(q) ||
          g.customer_phone.toLowerCase().includes(q);
        const matchJob = g.jobs.some(
          (item) =>
            item.job.id.toLowerCase().includes(q) ||
            item.job.device_model.toLowerCase().includes(q)
        );
        if (!matchHeader && !matchJob) return false;
      }
      return true;
    });
  }, [report.groups, bucketFilter, typeFilter, search]);

  if (!open) return null;

  return (
    <PrintPortal>
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="due-aging-modal-title"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden print:max-h-none print:max-w-none print:border-0 print:rounded-none print:overflow-visible">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#b45309]" />
            <div>
              <h2
                id="due-aging-modal-title"
                className="text-sm font-bold text-[#111827]"
              >
                বকেয়া আদায় ও ফলো-আপ খাতা (Due Aging Hub)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                তারিখ: <span className="num">{report.referenceDateKey}</span> · মোট বাকি:{" "}
                <span className="num font-semibold text-[#b91c1c]">
                  {formatBDT(report.totalDue)}
                </span>{" "}
                ({report.totalDueCustomers} জন কাস্টমার / {report.totalDueJobs}টি জব)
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
              প্রিন্ট শিট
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
            {settings.shop_name} — বকেয়া আদায় ও ফলো-আপ রিপোর্ট
          </h1>
          <p className="text-xs text-[#4b5563]">
            {settings.shop_location} · তারিখ: {report.referenceDateKey} · মোট বকেয়া:{" "}
            {formatBDT(report.totalDue)} ({report.totalDueCustomers} জন)
          </p>
        </div>

        {/* Aging Bucket Cards */}
        <div className="p-3 sm:p-4 border-b border-[#e5e7eb] bg-[#f3f4f6]/60 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {report.buckets.map((bucket) => {
              const active = bucketFilter === bucket.key;
              return (
                <button
                  key={bucket.key}
                  type="button"
                  onClick={() =>
                    setBucketFilter((prev) =>
                      prev === bucket.key ? "ALL" : bucket.key
                    )
                  }
                  className={`text-left border rounded-[4px] px-3 py-2 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#f0fdfa] border-[#0f766e]"
                      : "bg-white border-[#d1d5db] hover:border-[#9ca3af]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-[#4b5563]">
                      {bucket.shortLabel}
                    </span>
                    <span
                      className={`num text-[10px] font-bold px-1.5 py-0.2 border rounded-[3px] ${BUCKET_BADGE_STYLES[bucket.key]}`}
                    >
                      {bucket.jobCount}টি
                    </span>
                  </div>
                  <div className="num text-sm font-bold text-[#111827] mt-1">
                    {formatBDT(bucket.totalDue)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Search & Type Filter */}
          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, ফোন, জব আইডি বা মডেল খুঁজুন..."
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
              {bucketFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setBucketFilter("ALL")}
                  className="px-2 py-1.5 rounded-[4px] border border-[#d1d5db] bg-white text-[11px] text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
                >
                  ফিল্টার ক্লিয়ার
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Grouped Customer List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 ledger-scroll">
          {report.criticalCount > 0 && bucketFilter === "ALL" && (
            <div className="border border-[#fecaca] bg-[#fef2f2] rounded-[4px] px-3 py-2 text-xs text-[#b91c1c] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                ৩০ দিনের বেশি পুরোনো ঝুঁকিপূর্ণ বাকি:{" "}
                <strong className="num">{report.criticalCount}টি জব</strong> (
                <strong className="num">{formatBDT(report.criticalDue)}</strong>) — আজই ফলো-আপ করুন।
              </span>
            </div>
          )}

          {filteredGroups.length === 0 ? (
            <div className="border border-[#d1d5db] rounded-[4px] py-10 text-center text-xs text-[#6b7280] bg-[#f9fafb]">
              এই ফিল্টারে কোনো বকেয়া কাস্টমার পাওয়া যায়নি।
            </div>
          ) : (
            filteredGroups.map((group) => {
              const waUrl = buildCustomerTotalDueWhatsAppUrl(group, settings);
              return (
                <div
                  key={group.key}
                  className="border border-[#d1d5db] rounded-[4px] overflow-hidden bg-white"
                >
                  <div className="px-3 py-2 bg-[#f9fafb] border-b border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-[#111827] truncate">
                        {group.customer_name}
                      </span>
                      <CustomerTypeBadge type={group.customer_type} />
                      <span
                        className={`num text-[10px] font-bold px-1.5 py-0.5 border rounded-[3px] ${BUCKET_BADGE_STYLES[group.highestBucket]}`}
                      >
                        সর্বোচ্চ {group.maxAgeDays} দিন
                      </span>
                      {group.customer_phone && (
                        <span className="num text-[11px] text-[#4b5563]">
                          {group.customer_phone}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="num text-xs font-bold text-[#b91c1c] mr-1">
                        মোট বাকি: {formatBDT(group.totalDue)}
                      </span>
                      {group.customer_phone && (
                        <a
                          href={`tel:${group.customer_phone}`}
                          className="no-print inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] font-semibold text-[#111827] hover:bg-[#f3f4f6]"
                          title="কল করুন"
                        >
                          <Phone className="w-3 h-3" />
                          কল
                        </a>
                      )}
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="no-print inline-flex items-center gap-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#dcfce7]"
                          title="WhatsApp-এ বকেয়া রিমাইন্ডার পাঠান"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <tbody className="divide-y divide-[#e5e7eb]">
                        {group.jobs.map((item) => (
                          <tr key={item.job.id} className="hover:bg-[#f9fafb]">
                            <td className="px-3 py-1.5 font-mono text-[11px] font-semibold text-[#0f766e] whitespace-nowrap">
                              {item.job.id}
                            </td>
                            <td className="px-3 py-1.5 text-[#111827]">
                              {item.job.device_model}
                              <span className="text-[#6b7280] ml-1">
                                ({item.job.problem})
                              </span>
                            </td>
                            <td className="px-3 py-1.5 num text-[11px] text-[#4b5563] whitespace-nowrap">
                              {item.dateKey} ({item.ageDays} দিন)
                            </td>
                            <td className="px-3 py-1.5 num text-right font-bold text-[#b45309] whitespace-nowrap">
                              {formatBDT(item.job.due_amount)}
                            </td>
                            <td className="px-3 py-1.5 text-right whitespace-nowrap no-print">
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onCollectDue(item.job);
                                }}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#0f766e] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0f766e] hover:bg-[#f0fdfa] cursor-pointer"
                              >
                                <Banknote className="w-3 h-3" />
                                আদায়
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
    </PrintPortal>
  );
}

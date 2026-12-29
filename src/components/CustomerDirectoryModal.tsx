"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  MessageCircle,
  Pencil,
  Phone,
  ReceiptText,
  Search,
  Users,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import {
  buildCustomerDirectoryCsv,
  buildCustomerGreetingWhatsAppUrl,
  computeCustomerDirectory,
  CustomerSortKey,
} from "@/lib/customerDirectory";
import { formatBDT, todayDateKey, toShopDateKey } from "@/lib/format";
import { RepairJob } from "@/lib/types";
import { CustomerTypeBadge, JobStatusBadge } from "./StatusBadge";

interface CustomerDirectoryModalProps {
  open: boolean;
  onClose: () => void;
  onEditJob: (job: RepairJob) => void;
  onOpenReceipt: (job: RepairJob) => void;
}

type DirectoryFilter = "ALL" | "REPEAT" | "DUE" | "Retail" | "B2B";

export function CustomerDirectoryModal({
  open,
  onClose,
  onEditJob,
  onOpenReceipt,
}: CustomerDirectoryModalProps) {
  const { jobs, settings, showToast } = useLedger();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DirectoryFilter>("ALL");
  const [sortBy, setSortBy] = useState<CustomerSortKey>("spent");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const summary = useMemo(
    () => computeCustomerDirectory(jobs, sortBy),
    [jobs, sortBy]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.entries.filter((entry) => {
      if (filter === "REPEAT" && !entry.isRepeat) return false;
      if (filter === "DUE" && entry.totalDue <= 0) return false;
      if (filter === "Retail" && entry.customer_type !== "Retail") return false;
      if (filter === "B2B" && entry.customer_type !== "B2B") return false;
      if (q) {
        const hay = `${entry.customer_name} ${entry.customer_phone} ${entry.devices.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summary.entries, filter, search]);

  if (!open) return null;

  const handleExportCsv = () => {
    const csv = buildCustomerDirectoryCsv(filteredEntries);
    const filename = `mobile-doctor-customers-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`কাস্টমার ডাইরেক্টরি CSV ডাউনলোড হয়েছে (${filteredEntries.length} জন)`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-directory-title"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#d1d5db] bg-[#f9fafb] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2
                id="customer-directory-title"
                className="text-sm font-bold text-[#111827]"
              >
                কাস্টমার ডাইরেক্টরি ও রিপিট-কাস্টমার CRM
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                সব Retail ও B2B কাস্টমারের মোট ভিজিট, লাইফটাইম আয়, বকেয়া ও ডিভাইস হিস্ট্রি
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="ledger-btn-secondary py-1 px-2.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              CSV এক্সপোর্ট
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

        {/* 4 KPI Strip + Filter Toolbar */}
        <div className="p-3 sm:p-4 border-b border-[#e5e7eb] bg-[#f3f4f6]/60 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-white border border-[#d1d5db] rounded-[4px] px-3 py-2">
              <div className="text-[11px] text-[#4b5563]">মোট কাস্টমার</div>
              <div className="num text-base font-bold text-[#111827] mt-0.5">
                {summary.totalCustomers} জন
              </div>
              <div className="num text-[10px] text-[#6b7280]">
                Retail {summary.retailCount} · B2B {summary.b2bCount}
              </div>
            </div>
            <div className="bg-white border border-[#d1d5db] rounded-[4px] px-3 py-2">
              <div className="text-[11px] text-[#4b5563]">রিপিট কাস্টমার (২+ বার)</div>
              <div className="num text-base font-bold text-[#0f766e] mt-0.5">
                {summary.repeatCustomers} জন ({summary.repeatRatePct}%)
              </div>
              <div className="text-[10px] text-[#6b7280]">বিশ্বস্ত কাস্টমার হার</div>
            </div>
            <div className="bg-white border border-[#d1d5db] rounded-[4px] px-3 py-2">
              <div className="text-[11px] text-[#4b5563]">মোট লাইফটাইম বিল</div>
              <div className="num text-base font-bold text-[#15803d] mt-0.5">
                {formatBDT(summary.totalLifetimeRevenue)}
              </div>
              <div className="text-[10px] text-[#6b7280]">রিটার্ন বাদে মোট সার্ভিস</div>
            </div>
            <div className="bg-white border border-[#d1d5db] rounded-[4px] px-3 py-2">
              <div className="text-[11px] text-[#4b5563]">মোট বকেয়া (Due)</div>
              <div className="num text-base font-bold text-[#b45309] mt-0.5">
                {formatBDT(summary.totalOutstandingDue)}
              </div>
              <div className="text-[10px] text-[#6b7280]">সব কাস্টমার মিলিয়ে</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, ফোন নম্বর বা ডিভাইস মডেল খুঁজুন..."
                className="ledger-input pl-8 py-1.5 text-xs w-full"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "ALL", label: "সব" },
                  { id: "REPEAT", label: "রিপিট (২+)" },
                  { id: "DUE", label: "বকেয়া" },
                  { id: "Retail", label: "Retail" },
                  { id: "B2B", label: "B2B" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-[4px] border text-xs font-semibold cursor-pointer ${
                    filter === tab.id
                      ? "bg-[#0f766e] text-white border-[#0f766e]"
                      : "bg-white text-[#4b5563] border-[#d1d5db] hover:bg-[#f9fafb]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CustomerSortKey)}
              className="ledger-input py-1.5 px-2 text-xs"
              aria-label="সাজানোর ক্রম"
            >
              <option value="spent">সর্বোচ্চ আয়</option>
              <option value="visits">সর্বোচ্চ ভিজিট</option>
              <option value="due">বেশি বকেয়া</option>
              <option value="recent">সাম্প্রতিক ভিজিট</option>
            </select>
          </div>
        </div>

        {/* Customer Table */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 ledger-scroll">
          {filteredEntries.length === 0 ? (
            <div className="border border-[#d1d5db] rounded-[4px] py-10 text-center text-xs text-[#6b7280] bg-[#f9fafb]">
              এই ফিল্টারে কোনো কাস্টমার পাওয়া যায়নি।
            </div>
          ) : (
            <div className="border border-[#d1d5db] rounded-[4px] overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                    <th className="px-3 py-2 font-semibold">কাস্টমার</th>
                    <th className="px-3 py-2 font-semibold">ডিভাইস হিস্ট্রি</th>
                    <th className="px-3 py-2 font-semibold text-center">ভিজিট</th>
                    <th className="px-3 py-2 font-semibold text-right">মোট বিল</th>
                    <th className="px-3 py-2 font-semibold text-right">নিট লাভ</th>
                    <th className="px-3 py-2 font-semibold text-right">বাকি</th>
                    <th className="px-3 py-2 font-semibold text-right">যোগাযোগ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {filteredEntries.map((entry) => {
                    const isOpen = expandedKey === entry.key;
                    const waUrl = buildCustomerGreetingWhatsAppUrl(entry, settings);
                    return (
                      <React.Fragment key={entry.key}>
                        <tr
                          className="hover:bg-[#f9fafb] cursor-pointer"
                          onClick={() =>
                            setExpandedKey((prev) =>
                              prev === entry.key ? null : entry.key
                            )
                          }
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5">
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-[#4b5563] shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-[#4b5563] shrink-0" />
                              )}
                              <span className="font-semibold text-[#111827]">
                                {entry.customer_name}
                              </span>
                              <CustomerTypeBadge type={entry.customer_type} />
                              {entry.isRepeat && (
                                <span className="rounded-[3px] border border-[#99f6e4] bg-[#f0fdfa] px-1.5 py-0.2 text-[10px] font-bold text-[#0f766e]">
                                  রিপিট
                                </span>
                              )}
                            </div>
                            <div className="num text-[11px] text-[#4b5563] pl-5">
                              {entry.customer_phone || "ফোন নেই"} · শেষ ভিজিট:{" "}
                              {entry.lastVisitDateKey}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-[#4b5563] max-w-[200px] truncate">
                            {entry.devices.slice(0, 2).join(", ")}
                            {entry.devices.length > 2
                              ? ` +${entry.devices.length - 2}`
                              : ""}
                          </td>
                          <td className="px-3 py-2 text-center num font-bold text-[#111827]">
                            {entry.totalJobs}
                          </td>
                          <td className="px-3 py-2 text-right num font-semibold text-[#111827]">
                            {formatBDT(entry.totalSpent)}
                          </td>
                          <td className="px-3 py-2 text-right num font-semibold text-[#15803d]">
                            {formatBDT(entry.totalNetProfit)}
                          </td>
                          <td
                            className={`px-3 py-2 text-right num font-bold ${
                              entry.totalDue > 0
                                ? "text-[#b45309]"
                                : "text-[#6b7280]"
                            }`}
                          >
                            {entry.totalDue > 0 ? formatBDT(entry.totalDue) : "০"}
                          </td>
                          <td
                            className="px-3 py-2 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              {entry.customer_phone && (
                                <a
                                  href={`tel:${entry.customer_phone}`}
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
                                  title="WhatsApp-এ শুভেচ্ছা/খোঁজখবর নিন"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isOpen && (
                          <tr className="bg-[#f9fafb]">
                            <td colSpan={7} className="px-4 py-2.5">
                              <div className="text-[11px] font-bold text-[#4b5563] mb-1.5">
                                রিপেয়ার হিস্ট্রি ({entry.jobs.length}টি জব)
                              </div>
                              <div className="border border-[#e5e7eb] rounded-[4px] bg-white divide-y divide-[#e5e7eb]">
                                {entry.jobs.map((job) => (
                                  <div
                                    key={job.id}
                                    className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                  >
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-mono font-semibold text-[#0f766e]">
                                        {job.id}
                                      </span>
                                      <span className="num text-[#6b7280]">
                                        {toShopDateKey(job.created_at)}
                                      </span>
                                      <span className="font-medium text-[#111827]">
                                        {job.device_model}
                                      </span>
                                      <span className="text-[#4b5563]">
                                        ({job.problem})
                                      </span>
                                      <JobStatusBadge status={job.status} />
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="num font-semibold text-[#111827]">
                                        বিল: {formatBDT(job.service_charge)}
                                      </span>
                                      {job.due_amount > 0 && (
                                        <span className="num font-bold text-[#b45309]">
                                          বাকি: {formatBDT(job.due_amount)}
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onClose();
                                          onOpenReceipt(job);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-0.5 text-[11px] text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                                      >
                                        <ReceiptText className="w-3 h-3" />
                                        রিসিপ্ট
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onClose();
                                          onEditJob(job);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-0.5 text-[11px] text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                        খুলুন
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

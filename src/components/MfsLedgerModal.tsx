"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Download,
  Plus,
  Search,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  buildMfsLedgerCsv,
  computeMfsSummary,
  createMfsEntry,
  deleteMfsEntry,
  filterMfsEntries,
  isInflowType,
  loadMfsEntries,
  MFS_CHANNELS,
  MFS_ENTRY_TYPE_LABELS,
  MfsChannel,
  MfsEntry,
  MfsEntryType,
  saveMfsEntries,
} from "@/lib/mfsLedger";

interface MfsLedgerModalProps {
  open: boolean;
  onClose: () => void;
}

export function MfsLedgerModal({ open, onClose }: MfsLedgerModalProps) {
  const { showToast } = useLedger();

  const [entries, setEntries] = useState<MfsEntry[]>([]);
  const [channelFilter, setChannelFilter] = useState<MfsChannel | "ALL">("ALL");
  const [typeFilter, setTypeFilter] = useState<MfsEntryType | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Form state
  const [date, setDate] = useState(todayDateKey());
  const [channel, setChannel] = useState<MfsChannel>("bKash");
  const [type, setType] = useState<MfsEntryType>("customer_in");
  const [amount, setAmount] = useState("");
  const [fee, setFee] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setEntries(loadMfsEntries());
      setDate(todayDateKey());
    }
  }, [open]);

  const summary = useMemo(() => computeMfsSummary(entries), [entries]);

  const filtered = useMemo(
    () =>
      filterMfsEntries(entries, {
        channel: channelFilter,
        type: typeFilter,
        query: searchQuery,
      }),
    [entries, channelFilter, typeFilter, searchQuery]
  );

  if (!open) return null;

  const persist = (next: MfsEntry[]) => {
    setEntries(next);
    saveMfsEntries(next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAmount = Math.round(Number(amount) || 0);
    const cleanFee = Math.max(0, Math.round(Number(fee) || 0));
    if (cleanAmount <= 0) {
      showToast("সঠিক টাকার পরিমাণ (৳) লিখুন।");
      return;
    }

    const next = createMfsEntry(entries, {
      date: date || todayDateKey(),
      channel,
      type,
      amount: cleanAmount,
      fee: cleanFee,
      reference,
      note,
    });
    persist(next);
    setAmount("");
    setFee("");
    setReference("");
    setNote("");
    showToast(`${channel} লেনদেন সংরক্ষিত হয়েছে (${formatBDT(cleanAmount)})।`);
  };

  const handleDelete = (id: string) => {
    persist(deleteMfsEntry(entries, id));
    showToast("MFS এন্ট্রি মুছে ফেলা হয়েছে।");
  };

  const handleExportCsv = () => {
    const csv = buildMfsLedgerCsv(filtered);
    const filename = `mobile-doctor-mfs-ledger-${todayDateKey()}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`MFS রিকনসিলিয়েশন CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="বিকাশ, নগদ, রকেট ও ব্যাংক রিকনসিলিয়েশন খাতা"
    >
      <div className="bg-white border border-[#d1d5db] rounded-[6px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-[#f9fafb] border-b border-[#d1d5db] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h2 className="text-sm font-bold text-[#111827]">
                বিকাশ / নগদ / রকেট ও ব্যাংক খাতা (MFS Reconciliation)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                ডিজিটাল পেমেন্ট ইনকামিং, হোলসেল সাপ্লায়ার পেমেন্ট, ক্যাশ-আউট ফি ও ওয়ালেট ব্যালেন্স মিলিয়ে দেখুন
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="ledger-btn-secondary py-1 px-2.5 text-[11px] disabled:opacity-50"
              id="export-mfs-ledger-csv-btn"
            >
              <Download className="w-3.5 h-3.5 text-[#0f766e]" />
              CSV
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[4px] border border-[#d1d5db] bg-white text-[#4b5563] hover:text-[#111827] cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Column Grand KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#e5e7eb] border-b border-[#d1d5db] bg-white">
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মোট ডিজিটাল ব্যালেন্স</div>
            <div
              className={`num text-base font-bold mt-0.5 ${
                summary.totalDigitalBalance >= 0
                  ? "text-[#0f766e]"
                  : "text-[#b91c1c]"
              }`}
            >
              {formatBDT(summary.totalDigitalBalance)}
            </div>
            <div className="text-[10px] text-[#6b7280] num">
              মোট এন্ট্রি: {summary.entryCount}টি
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মোট ইনকামিং (+)</div>
            <div className="num text-base font-bold text-[#15803d] mt-0.5">
              {formatBDT(summary.totalInflow)}
            </div>
            <div className="text-[10px] text-[#6b7280]">
              কাস্টমার পেমেন্ট ও ডিপোজিট
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মোট আউটগোয়িং (−)</div>
            <div className="num text-base font-bold text-[#111827] mt-0.5">
              {formatBDT(summary.totalOutflow)}
            </div>
            <div className="text-[10px] text-[#6b7280]">
              সাপ্লায়ার ও ক্যাশ-আউট
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[#4b5563]">মোট MFS ফি / চার্জ</div>
            <div className="num text-base font-bold text-[#b91c1c] mt-0.5">
              {formatBDT(summary.totalFees)}
            </div>
            <div className="text-[10px] text-[#6b7280]">
              ক্যাশ-আউট ও সেন্ড মানি চার্জ
            </div>
          </div>
        </div>

        {/* 4-Channel Wallet Balance Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-4 py-2.5 bg-[#f3f4f6] border-b border-[#d1d5db]">
          {summary.byChannel.map((ch) => (
            <button
              key={ch.channel}
              type="button"
              onClick={() =>
                setChannelFilter((prev) =>
                  prev === ch.channel ? "ALL" : ch.channel
                )
              }
              className={`text-left rounded-[4px] border px-2.5 py-1.5 transition-colors cursor-pointer ${
                channelFilter === ch.channel
                  ? "border-[#0f766e] bg-[#f0fdfa]"
                  : "border-[#d1d5db] bg-white hover:bg-[#f9fafb]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#111827]">{ch.channel}</span>
                <span className="num text-[10px] text-[#6b7280]">
                  {ch.txCount}টি
                </span>
              </div>
              <div
                className={`num text-sm font-bold mt-0.5 ${
                  ch.balance >= 0 ? "text-[#111827]" : "text-[#b91c1c]"
                }`}
              >
                {formatBDT(ch.balance)}
              </div>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Quick Entry Form */}
          <form
            onSubmit={handleAdd}
            className="bg-[#f9fafb] border border-[#d1d5db] rounded-[6px] p-3 space-y-2.5"
          >
            <div className="text-xs font-bold text-[#111827]">
              নতুন MFS / ব্যাংক লেনদেন যুক্ত করুন
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="ledger-input text-xs py-1.5 num"
                required
              />
              <select
                aria-label="চ্যানেল"
                value={channel}
                onChange={(e) => setChannel(e.target.value as MfsChannel)}
                className="ledger-input text-xs py-1.5"
              >
                {MFS_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="লেনদেনের ধরন"
                value={type}
                onChange={(e) => setType(e.target.value as MfsEntryType)}
                className="ledger-input text-xs py-1.5"
              >
                {(Object.keys(MFS_ENTRY_TYPE_LABELS) as MfsEntryType[]).map(
                  (t) => (
                    <option key={t} value={t}>
                      {MFS_ENTRY_TYPE_LABELS[t]}
                    </option>
                  )
                )}
              </select>
              <input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="পরিমাণ (৳)"
                className="ledger-input text-xs py-1.5 num"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <input
                type="number"
                min={0}
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                placeholder="চার্জ / ফি (৳, ঐচ্ছিক)"
                className="ledger-input text-xs py-1.5 num sm:col-span-3"
              />
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="TrxID / জব আইডি / ফোন"
                className="ledger-input text-xs py-1.5 sm:col-span-3"
              />
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="নোট (যেমন: ডিসপ্লে বিল / সাপ্লায়ার পেমেন্ট)"
                className="ledger-input text-xs py-1.5 sm:col-span-4"
              />
              <button
                type="submit"
                className="ledger-btn-primary py-1.5 px-3 text-xs sm:col-span-2 justify-center"
                id="add-mfs-entry-btn"
              >
                <Plus className="w-3.5 h-3.5" />
                সেভ করুন
              </button>
            </div>
          </form>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="TrxID, জব আইডি, তারিখ বা নোট খুঁজুন..."
                className="ledger-input pl-8 py-1.5 text-xs w-full"
              />
            </div>
            <select
              aria-label="ধরন ফিল্টার"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as MfsEntryType | "ALL")
              }
              className="ledger-input py-1.5 text-xs min-w-[170px]"
            >
              <option value="ALL">সব ধরনের লেনদেন</option>
              {(Object.keys(MFS_ENTRY_TYPE_LABELS) as MfsEntryType[]).map(
                (t) => (
                  <option key={t} value={t}>
                    {MFS_ENTRY_TYPE_LABELS[t]}
                  </option>
                )
              )}
            </select>
          </div>

          {/* Ledger Table */}
          <div className="border border-[#d1d5db] rounded-[6px] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[720px]">
              <thead>
                <tr className="bg-[#f3f4f6] border-b border-[#d1d5db] text-[11px] font-semibold text-[#374151]">
                  <th className="py-2 px-3">তারিখ</th>
                  <th className="py-2 px-2">চ্যানেল</th>
                  <th className="py-2 px-2">ধরন ও বিবরণ</th>
                  <th className="py-2 px-2 text-right">পরিমাণ</th>
                  <th className="py-2 px-2 text-right">চার্জ / ফি</th>
                  <th className="py-2 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7eb]">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-[#6b7280]"
                    >
                      এখনো কোনো MFS বা ব্যাংক লেনদেন নেই। উপরের ফর্ম থেকে প্রথম এন্ট্রি যুক্ত করুন।
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => {
                    const inflow = isInflowType(item.type);
                    return (
                      <tr key={item.id} className="hover:bg-[#f9fafb]">
                        <td className="py-2 px-3 num text-[#4b5563] whitespace-nowrap">
                          {item.date}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <span className="inline-block px-1.5 py-0.5 rounded-[3px] border border-[#d1d5db] bg-[#f9fafb] text-[11px] font-bold text-[#111827]">
                            {item.channel}
                          </span>
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-semibold text-[#111827]">
                            {MFS_ENTRY_TYPE_LABELS[item.type]}
                            {item.reference && (
                              <span className="ml-1.5 font-mono text-[10px] font-semibold text-[#0f766e]">
                                #{item.reference}
                              </span>
                            )}
                          </div>
                          {item.note && (
                            <div className="text-[10px] text-[#6b7280]">
                              {item.note}
                            </div>
                          )}
                        </td>
                        <td
                          className={`py-2 px-2 text-right num font-bold whitespace-nowrap ${
                            inflow ? "text-[#15803d]" : "text-[#111827]"
                          }`}
                        >
                          {inflow ? "+" : "−"}
                          {formatBDT(item.amount)}
                        </td>
                        <td className="py-2 px-2 text-right num text-[#b91c1c] whitespace-nowrap">
                          {item.fee > 0 ? formatBDT(item.fee) : "—"}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1 rounded-[3px] border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer"
                            aria-label="মুছুন"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

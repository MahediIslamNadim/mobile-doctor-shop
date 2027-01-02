"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Calendar, Download, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { triggerFileDownload } from "@/lib/backup";
import {
  CashbookPeriodPreset,
  CashbookSortKey,
  buildCashbookCsv,
  computeCashbookSummary,
  filterCashbookTransactions,
} from "@/lib/cashbookFilter";
import { formatBDT, todayDateKey } from "@/lib/format";
import {
  DEFAULT_PAGE_SIZE,
  PageSizeOption,
  paginateItems,
} from "@/lib/pagination";
import { LedgerPaginationBar } from "./LedgerPaginationBar";
import {
  CATEGORY_LABELS,
  CATEGORY_SHORT_LABELS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TransactionCategory,
  TransactionType,
} from "@/lib/types";

export function CashbookView() {
  const { transactions, jobs, createTransaction, deleteTransaction, showToast } = useLedger();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | TransactionType>("ALL");
  const [catFilter, setCatFilter] = useState<"ALL" | TransactionCategory>("ALL");
  const [periodPreset, setPeriodPreset] = useState<CashbookPeriodPreset>("ALL");
  const [sortBy, setSortBy] = useState<CashbookSortKey>("newest");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  // Add modal state
  const [txType, setTxType] = useState<TransactionType>("expense");
  const [txCategory, setTxCategory] = useState<TransactionCategory>("parts");
  const [txDate, setTxDate] = useState(todayDateKey());
  const [txAmount, setTxAmount] = useState("");
  const [txLinkedJob, setTxLinkedJob] = useState("");
  const [txDesc, setTxDesc] = useState("");
  const [txError, setTxError] = useState<string | null>(null);

  const today = todayDateKey();

  const filtered = useMemo(
    () =>
      filterCashbookTransactions(transactions, {
        query,
        typeFilter,
        catFilter,
        periodPreset,
        customFrom,
        customTo,
        sortBy,
        today,
      }),
    [transactions, query, typeFilter, catFilter, periodPreset, customFrom, customTo, sortBy, today]
  );

  const summary = useMemo(() => computeCashbookSummary(filtered), [filtered]);

  useEffect(() => {
    setPage(1);
  }, [query, typeFilter, catFilter, periodPreset, customFrom, customTo, sortBy]);

  const paginated = useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  const hasActiveFilters =
    query.trim() !== "" ||
    typeFilter !== "ALL" ||
    catFilter !== "ALL" ||
    periodPreset !== "ALL" ||
    sortBy !== "newest";

  const handleResetFilters = () => {
    setQuery("");
    setTypeFilter("ALL");
    setCatFilter("ALL");
    setPeriodPreset("ALL");
    setCustomFrom("");
    setCustomTo("");
    setSortBy("newest");
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const csv = buildCashbookCsv(filtered);
    const suffix = periodPreset === "ALL" ? today : `${periodPreset.toLowerCase()}-${today}`;
    const filename = `mobile-doctor-cashbook-${suffix}.csv`;
    triggerFileDownload(csv, filename, "text/csv;charset=utf-8");
    showToast(`ক্যাশবুক CSV ডাউনলোড হয়েছে: ${filename}`);
  };

  const handleOpenAdd = (defaultType: TransactionType) => {
    setTxType(defaultType);
    setTxCategory(defaultType === "income" ? "accessories" : "parts");
    setTxDate(todayDateKey());
    setTxAmount("");
    setTxLinkedJob("");
    setTxDesc("");
    setTxError(null);
    setShowAdd(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(txAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setTxError("সঠিক টাকার পরিমাণ দিন (0 এর বেশি)।");
      return;
    }
    if (!txDesc.trim()) {
      setTxError("লেনদেনের বিবরণ লিখুন।");
      return;
    }
    await createTransaction({
      date: txDate || todayDateKey(),
      type: txType,
      category: txCategory,
      amount: amountNum,
      linked_job_id: txLinkedJob || null,
      description: txDesc.trim(),
    });
    setShowAdd(false);
  };

  return (
    <div className="space-y-3">
      {/* Summary Strip */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#d1d5db]">
          <div className="p-3.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#4b5563]">
              <span>ফিল্টারকৃত মোট আয় (Income)</span>
              <span className="num font-medium">{summary.incomeCount}টি</span>
            </div>
            <div className="num text-xl font-bold text-[#15803d] mt-0.5">
              {formatBDT(summary.income)}
            </div>
          </div>
          <div className="p-3.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#4b5563]">
              <span>ফিল্টারকৃত মোট খরচ (Expense)</span>
              <span className="num font-medium">{summary.expenseCount}টি</span>
            </div>
            <div className="num text-xl font-bold text-[#b91c1c] mt-0.5">
              {formatBDT(summary.expense)}
            </div>
          </div>
          <div className="p-3.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#4b5563]">
              <span>নিট ব্যালেন্স (আয় − খরচ)</span>
              <span className="num font-medium">মোট {summary.totalCount}টি</span>
            </div>
            <div
              className={`num text-xl font-bold mt-0.5 ${
                summary.net >= 0 ? "text-[#111827]" : "text-[#b91c1c]"
              }`}
            >
              {formatBDT(summary.net)}
            </div>
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] p-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#4b5563] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              id="cashbook-search-input"
              className="ledger-input pl-8"
              placeholder="বিবরণ, ID, জব নম্বর, খাত বা টাকা দিয়ে খুঁজুন (বাংলা/ইংরেজি সংখ্যা)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="cashbook-type-filter"
              className="ledger-select text-xs"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "ALL" | TransactionType)
              }
            >
              <option value="ALL">সব ধরন (আয়+ব্যয়)</option>
              <option value="income">শুধু আয় (Income)</option>
              <option value="expense">শুধু খরচ (Expense)</option>
            </select>

            <select
              id="cashbook-category-filter"
              className="ledger-select text-xs"
              value={catFilter}
              onChange={(e) =>
                setCatFilter(e.target.value as "ALL" | TransactionCategory)
              }
            >
              <option value="ALL">সব খাত (Category)</option>
              <optgroup label="আয়">
                {INCOME_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </optgroup>
              <optgroup label="খরচ">
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </optgroup>
            </select>

            <button
              type="button"
              onClick={() => handleOpenAdd("income")}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#15803d] bg-[#f0fdf4] px-2.5 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#dcfce7] cursor-pointer"
              id="cashbook-add-income-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              আয় যোগ
            </button>
            <button
              type="button"
              onClick={() => handleOpenAdd("expense")}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#b91c1c] bg-[#fef2f2] px-2.5 py-1.5 text-xs font-semibold text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer"
              id="cashbook-add-expense-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              খরচ যোগ
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs disabled:opacity-50"
              id="cashbook-export-csv-btn"
              title="ফিল্টারকৃত ক্যাশবুক CSV ডাউনলোড করুন"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* Date Range Preset Strip */}
        <div className="mt-2.5 pt-2.5 border-t border-[#e5e7eb] flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4b5563]">
            <Calendar className="w-3.5 h-3.5 text-[#0f766e]" />
            সময়কাল:
          </span>
          {(
            [
              ["ALL", "সব (All)"],
              ["TODAY", "আজ"],
              ["LAST_7_DAYS", "গত ৭ দিন"],
              ["THIS_MONTH", "এই মাস"],
              ["LAST_MONTH", "গত মাস"],
              ["CUSTOM", "কাস্টম তারিখ"],
            ] as const
          ).map(([preset, label]) => {
            const active = periodPreset === preset;
            return (
              <button
                key={preset}
                type="button"
                id={`cashbook-period-${preset.toLowerCase()}`}
                onClick={() => setPeriodPreset(preset)}
                className={`px-2 py-1 rounded-[4px] border text-[11px] font-medium cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0f766e] border-[#0f766e] text-white"
                    : "bg-white border-[#d1d5db] text-[#374151] hover:bg-[#f3f4f6]"
                }`}
              >
                {label}
              </button>
            );
          })}

          {periodPreset === "CUSTOM" && (
            <div className="flex flex-wrap items-center gap-1.5 ml-0 sm:ml-1">
              <input
                type="date"
                id="cashbook-date-from"
                className="ledger-input py-1 text-[11px] num w-auto"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="শুরুর তারিখ"
              />
              <span className="text-[11px] text-[#4b5563]">থেকে</span>
              <input
                type="date"
                id="cashbook-date-to"
                className="ledger-input py-1 text-[11px] num w-auto"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="শেষ তারিখ"
              />
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 ml-auto">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#4b5563] shrink-0" />
            <select
              id="cashbook-sort-select"
              aria-label="ক্যাশবুক সর্ট অর্ডার"
              className="ledger-select py-1 text-[11px]"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CashbookSortKey)}
            >
              <option value="newest">নতুন আগে</option>
              <option value="oldest">পুরোনো আগে</option>
              <option value="amount_desc">বেশি টাকা আগে</option>
              <option value="amount_asc">কম টাকা আগে</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              id="cashbook-reset-filters-btn"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] text-[11px] font-medium text-[#374151] hover:bg-[#e5e7eb] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              রিসেট
            </button>
          )}
        </div>
      </section>

      {/* Desktop Table */}
      <section className="hidden md:block bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-xs text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                <th className="px-3 py-2.5 font-semibold">তারিখ / ID</th>
                <th className="px-3 py-2.5 font-semibold">ধরন</th>
                <th className="px-3 py-2.5 font-semibold">খাত (Category)</th>
                <th className="px-3 py-2.5 font-semibold">বিবরণ</th>
                <th className="px-3 py-2.5 font-semibold">লিঙ্কড জব</th>
                <th className="px-3 py-2.5 font-semibold text-right">পরিমাণ (৳)</th>
                <th className="px-3 py-2.5 font-semibold text-right">মুছুন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-[#4b5563]"
                  >
                    কোনো লেনদেন পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                paginated.items.map((tx) => {
                  const isIncome = tx.type === "income";
                  return (
                    <tr key={tx.id} className="hover:bg-[#f9fafb]">
                      <td className="px-3 py-2 whitespace-nowrap num">
                        <div className="font-semibold text-[#111827]">
                          {tx.date}
                        </div>
                        <div className="text-[10px] text-[#4b5563]">{tx.id}</div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                            isIncome
                              ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
                              : "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                          }`}
                        >
                          {isIncome ? "আয় (Income)" : "খরচ (Expense)"}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-medium text-[#111827]">
                        {CATEGORY_SHORT_LABELS[tx.category]}
                      </td>
                      <td className="px-3 py-2 text-[#111827]">
                        {tx.description}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px]">
                        {tx.linked_job_id ? (
                          <span className="border border-[#d1d5db] bg-[#f9fafb] px-1.5 py-0.5 rounded-[4px] text-[#0f766e] font-semibold">
                            {tx.linked_job_id}
                          </span>
                        ) : (
                          <span className="text-[#9ca3af]">—</span>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2 text-right num font-bold whitespace-nowrap ${
                          isIncome ? "text-[#15803d]" : "text-[#b91c1c]"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {formatBDT(tx.amount)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {confirmDeleteId === tx.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTransaction(tx.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-[4px] bg-[#b91c1c] text-white px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                            >
                              নিশ্চিত
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-[4px] border border-[#d1d5db] bg-white px-1.5 py-0.5 text-[10px] cursor-pointer"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tx.id)}
                            className="rounded-[4px] border border-[#fecaca] bg-white p-1 text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
                            aria-label={`${tx.id} মুছুন`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile Stacked List */}
      <section className="md:hidden bg-white border border-[#d1d5db] rounded-[6px] divide-y divide-[#d1d5db]">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#4b5563]">
            কোনো লেনদেন পাওয়া যায়নি।
          </div>
        ) : (
          paginated.items.map((tx) => {
            const isIncome = tx.type === "income";
            return (
              <div key={tx.id} className="p-3 text-xs space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#111827]">
                      {CATEGORY_SHORT_LABELS[tx.category]}
                    </span>
                    <span className="num text-[10px] text-[#4b5563] ml-1.5">
                      {tx.date} · {tx.id}
                    </span>
                  </div>
                  <span
                    className={`num font-bold ${
                      isIncome ? "text-[#15803d]" : "text-[#b91c1c]"
                    }`}
                  >
                    {isIncome ? "+" : "-"}
                    {formatBDT(tx.amount)}
                  </span>
                </div>
                <div className="text-[#4b5563]">{tx.description}</div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[10px] text-[#0f766e]">
                    {tx.linked_job_id ? `Job: ${tx.linked_job_id}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`এন্ট্রি ${tx.id} মুছে ফেলতে চান?`)) {
                        deleteTransaction(tx.id);
                      }
                    }}
                    className="text-[11px] text-[#b91c1c] hover:underline"
                  >
                    মুছুন
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      <LedgerPaginationBar
        page={paginated.page}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        pageSize={pageSize}
        itemLabel="লেনদেন"
        onPageChange={setPage}
        onPageSizeChange={(nextSize) => {
          setPageSize(nextSize);
          setPage(1);
        }}
      />

      {/* Add Transaction Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-3">
              <h2 className="text-sm font-bold text-[#111827]">
                নতুন ক্যাশবুক এন্ট্রি
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 text-[#4b5563] hover:text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-4 space-y-3">
              {txError && (
                <div className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3 py-2 text-xs">
                  {txError}
                </div>
              )}

              <div className="grid grid-cols-2 border border-[#d1d5db] rounded-[4px] overflow-hidden text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setTxType("income");
                    setTxCategory("accessories");
                  }}
                  className={`py-2 cursor-pointer ${
                    txType === "income"
                      ? "bg-[#15803d] text-white"
                      : "bg-white text-[#4b5563] hover:bg-[#f9fafb]"
                  }`}
                >
                  আয় (Income)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxType("expense");
                    setTxCategory("parts");
                  }}
                  className={`py-2 border-l border-[#d1d5db] cursor-pointer ${
                    txType === "expense"
                      ? "bg-[#b91c1c] text-white"
                      : "bg-white text-[#4b5563] hover:bg-[#f9fafb]"
                  }`}
                >
                  খরচ (Expense)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#111827] mb-1">
                    তারিখ
                  </label>
                  <input
                    type="date"
                    id="tx-date"
                    className="ledger-input num"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111827] mb-1">
                    পরিমাণ (৳)
                  </label>
                  <input
                    type="number"
                    id="tx-amount"
                    min="1"
                    step="1"
                    className="ledger-input num font-semibold"
                    placeholder="0"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#111827] mb-1">
                    খাত (Category)
                  </label>
                  <select
                    id="tx-category"
                    className="ledger-select w-full text-xs"
                    value={txCategory}
                    onChange={(e) =>
                      setTxCategory(e.target.value as TransactionCategory)
                    }
                  >
                    {(txType === "income"
                      ? INCOME_CATEGORIES
                      : EXPENSE_CATEGORIES
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111827] mb-1">
                    লিঙ্কড জব (ঐচ্ছিক)
                  </label>
                  <select
                    id="tx-linked-job"
                    className="ledger-select w-full text-xs font-mono"
                    value={txLinkedJob}
                    onChange={(e) => setTxLinkedJob(e.target.value)}
                  >
                    <option value="">— কোনো জব নয় —</option>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.id} ({j.device_model})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  বিবরণ <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  id="tx-description"
                  className="ledger-input"
                  placeholder={
                    txType === "income"
                      ? "যেমন: টেম্পার্ড গ্লাস ও চার্জার বিক্রি"
                      : "যেমন: সোল্ডার পেস্ট, স্টেনসিল বা দোকান ভাড়া"
                  }
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e5e7eb]">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="ledger-btn-secondary"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="ledger-btn-primary"
                  id="tx-save-btn"
                >
                  এন্ট্রি সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

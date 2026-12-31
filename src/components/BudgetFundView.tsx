"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  Microscope,
  RotateCcw,
  Save,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  BUDGET_PERIOD_LABELS,
  BudgetPeriodPreset,
  buildBudgetLedgerCsv,
  computeBudgetPeriodSummary,
} from "@/lib/budgetReport";
import {
  computeBudgetRuleSum,
  computeMicroscopeFund,
  isBudgetRulesValid,
} from "@/lib/calculations";
import { formatBDT, todayDateKey } from "@/lib/format";
import { computeMicroscopeAndRunwayForecast } from "@/lib/microscopeForecast";
import {
  BudgetRules,
  CATEGORY_LABELS,
  DEFAULT_BUDGET_RULES,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ShopSettings,
} from "@/lib/types";

const PERIOD_OPTIONS: BudgetPeriodPreset[] = [
  "all",
  "this_month",
  "last_month",
  "last_30_days",
];

export function BudgetFundView() {
  const { transactions, settings, updateSettings } = useLedger();

  const [period, setPeriod] = useState<BudgetPeriodPreset>("this_month");
  const [draftRules, setDraftRules] = useState<BudgetRules>(settings.rules);
  const [goalInput, setGoalInput] = useState(String(settings.microscope_goal));
  const [startingInput, setStartingInput] = useState(
    String(settings.microscope_starting_fund || 0)
  );
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setDraftRules(settings.rules);
    setGoalInput(String(settings.microscope_goal));
    setStartingInput(String(settings.microscope_starting_fund || 0));
  }, [settings]);

  const ruleTotal = computeBudgetRuleSum(draftRules);
  const ruleCheck = isBudgetRulesValid(draftRules);

  const liveSettings = useMemo<ShopSettings>(
    () => ({
      ...settings,
      rules: draftRules,
      microscope_goal: Math.max(0, Number(goalInput) || 0),
      microscope_starting_fund: Math.max(0, Number(startingInput) || 0),
    }),
    [settings, draftRules, goalInput, startingInput]
  );

  const periodSummary = useMemo(
    () => computeBudgetPeriodSummary(transactions, draftRules, period),
    [transactions, draftRules, period]
  );

  const liveBuckets = periodSummary.buckets;

  const liveFund = useMemo(
    () => computeMicroscopeFund(transactions, liveSettings),
    [transactions, liveSettings]
  );

  const liveForecast = useMemo(
    () => computeMicroscopeAndRunwayForecast(transactions, liveSettings),
    [transactions, liveSettings]
  );

  const handleRuleChange = (category: ExpenseCategory, rawValue: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(rawValue)));
    setDraftRules((prev) => ({ ...prev, [category]: clamped }));
    setSaveError(null);
  };

  const handleSave = async () => {
    setSaveError(null);
    const check = isBudgetRulesValid(draftRules);
    if (!check.valid) {
      setSaveError(check.error || "মোট বরাদ্দ 100% হতে হবে।");
      return;
    }
    const res = await updateSettings({
      rules: draftRules,
      microscope_goal: liveSettings.microscope_goal,
      microscope_starting_fund: liveSettings.microscope_starting_fund,
    });
    if (!res.ok) {
      setSaveError(res.error || "সংরক্ষণ করা যায়নি।");
    }
  };

  const handleResetDefault = () => {
    setDraftRules({ ...DEFAULT_BUDGET_RULES });
    setSaveError(null);
  };

  const handleExportCsv = () => {
    const csv = buildBudgetLedgerCsv(periodSummary, liveFund, liveForecast);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mobile-doctor-budget-${period}-${todayDateKey()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const isDirty =
    EXPENSE_CATEGORIES.some((c) => draftRules[c] !== settings.rules[c]) ||
    Number(goalInput) !== settings.microscope_goal ||
    Number(startingInput) !== (settings.microscope_starting_fund || 0);

  return (
    <div className="space-y-4">
      {/* Period Selector & Export Toolbar */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#111827]">
            বাজেট সময়কাল:
          </span>
          <div
            className="inline-flex rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] p-0.5"
            role="group"
            aria-label="বাজেট সময়কাল নির্বাচন"
          >
            {PERIOD_OPTIONS.map((option) => {
              const active = period === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPeriod(option)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-[3px] transition-colors ${
                    active
                      ? "bg-[#0f766e] text-white"
                      : "text-[#4b5563] hover:text-[#111827]"
                  }`}
                >
                  {BUDGET_PERIOD_LABELS[option]}
                </button>
              );
            })}
          </div>
          {periodSummary.startDate && periodSummary.endDate && (
            <span className="num text-[11px] text-[#4b5563]">
              ({periodSummary.startDate} → {periodSummary.endDate} ·{" "}
              {periodSummary.transactionCount} এন্ট্রি)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="ledger-btn-secondary text-xs"
          id="budget-export-csv-btn"
        >
          <Download className="w-3.5 h-3.5" />
          বাজেট রিপোর্ট CSV
        </button>
      </section>

      {/* Period KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#d1d5db] rounded-[6px] p-3">
          <div className="text-[11px] font-medium text-[#4b5563]">
            নগদ আয় ({periodSummary.periodLabel})
          </div>
          <div className="num text-xl font-bold text-[#111827] mt-1">
            {formatBDT(periodSummary.totalIncome)}
          </div>
          <div className="num text-[11px] text-[#4b5563] mt-0.5">
            বরাদ্দযোগ্য: {formatBDT(periodSummary.totalAllocated)}
          </div>
        </div>

        <div className="bg-white border border-[#d1d5db] rounded-[6px] p-3">
          <div className="text-[11px] font-medium text-[#4b5563]">
            মোট খরচ ({periodSummary.periodLabel})
          </div>
          <div className="num text-xl font-bold text-[#b91c1c] mt-1">
            {formatBDT(periodSummary.totalSpent)}
          </div>
          <div className="num text-[11px] text-[#4b5563] mt-0.5">
            ব্যবহারের হার: {Math.round(periodSummary.overallUtilizationPct)}%
          </div>
        </div>

        <div className="bg-white border border-[#d1d5db] rounded-[6px] p-3">
          <div className="text-[11px] font-medium text-[#4b5563]">
            নেট অবশিষ্ট (Safe-to-Spend)
          </div>
          <div
            className={`num text-xl font-bold mt-1 ${
              periodSummary.netRemaining < 0 ? "text-[#b91c1c]" : "text-[#15803d]"
            }`}
          >
            {periodSummary.netRemaining < 0
              ? `-${formatBDT(Math.abs(periodSummary.netRemaining))}`
              : formatBDT(periodSummary.netRemaining)}
          </div>
          <div className="text-[11px] text-[#4b5563] mt-0.5">
            {periodSummary.netRemaining < 0
              ? "আয়ের চেয়ে খরচ বেশি"
              : "বাজেটের মধ্যে আছে"}
          </div>
        </div>

        <div className="bg-white border border-[#d1d5db] rounded-[6px] p-3">
          <div className="text-[11px] font-medium text-[#4b5563]">
            খাতভিত্তিক কমপ্লায়েন্স
          </div>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className="num text-xs font-bold rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] px-1.5 py-0.5">
              {periodSummary.safeCount} নিরাপদ
            </span>
            {periodSummary.warningCount > 0 && (
              <span className="num text-xs font-bold rounded-[4px] border border-[#fde68a] bg-[#fffbeb] text-[#b45309] px-1.5 py-0.5">
                {periodSummary.warningCount} সতর্কতা
              </span>
            )}
            {periodSummary.overspentCount > 0 && (
              <span className="num text-xs font-bold rounded-[4px] border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] px-1.5 py-0.5">
                {periodSummary.overspentCount} অতিক্রম
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#4b5563] mt-1">
            {periodSummary.overspentCount > 0
              ? `অতিরিক্ত খরচ: ${formatBDT(periodSummary.totalOverspentAmount)}`
              : "কোনো খাতে সীমা অতিক্রম নেই"}
          </div>
        </div>
      </section>

      {/* Over-Budget Variance Alert Banner */}
      {periodSummary.overspentCount > 0 && (
        <div
          role="alert"
          className="border border-[#fecaca] bg-[#fef2f2] rounded-[6px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b91c1c]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{periodSummary.periodLabel}</strong>-এ{" "}
              <span className="num font-bold">{periodSummary.overspentCount}টি</span>{" "}
              খাতে বাজেট সীমা অতিক্রম হয়েছে:{" "}
              {periodSummary.overspentCategories
                .map(
                  (b) =>
                    `${CATEGORY_LABELS[b.category]} (+${formatBDT(b.overspentAmount)})`
                )
                .join(", ")}
            </span>
          </div>
          <span className="num font-bold whitespace-nowrap">
            মোট অতিরিক্ত: {formatBDT(periodSummary.totalOverspentAmount)}
          </span>
        </div>
      )}

      {/* Top Grid: Budget Sliders + Microscope Fund */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Percentage Allocation Controls */}
        <section className="lg:col-span-7 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-[#111827]">
                খাতভিত্তিক বাজেট বরাদ্দ নিয়ম (মোট অবশ্যই 100%)
              </h2>
              <p className="text-[11px] text-[#4b5563]">
                {periodSummary.periodLabel}-এর নগদ আয়{" "}
                <span className="num font-semibold text-[#111827]">
                  {formatBDT(periodSummary.totalIncome)}
                </span>{" "}
                এর উপর ভিত্তি করে প্রতিটি খাতের লিমিট হিসাব হয়।
              </p>
            </div>
            <span
              id="budget-total-badge"
              className={`num text-xs font-bold border rounded-[4px] px-2 py-0.5 ${
                ruleCheck.valid
                  ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
                  : "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
              }`}
            >
              মোট: {ruleTotal}%
            </span>
          </div>

          <div className="p-4 space-y-4">
            {!ruleCheck.valid && (
              <div className="border border-[#fecaca] bg-[#fef2f2] rounded-[4px] px-3 py-2 text-xs text-[#b91c1c] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{ruleCheck.error}</span>
                </div>
                <span className="num font-semibold whitespace-nowrap">
                  {ruleTotal > 100
                    ? `+${ruleTotal - 100}% বেশি`
                    : `${100 - ruleTotal}% কম`}
                </span>
              </div>
            )}

            {saveError && (
              <div className="border border-[#fecaca] bg-[#fef2f2] rounded-[4px] px-3 py-2 text-xs text-[#b91c1c]">
                {saveError}
              </div>
            )}

            <div className="space-y-3.5">
              {EXPENSE_CATEGORIES.map((category) => {
                const bucket = liveBuckets.find((b) => b.category === category)!;
                return (
                  <div key={category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label
                        htmlFor={`slider-${category}`}
                        className="font-semibold text-[#111827]"
                      >
                        {CATEGORY_LABELS[category]}
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="num text-[11px] text-[#4b5563]">
                          বরাদ্দ: {formatBDT(bucket.allocated)}
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={draftRules[category]}
                          onChange={(e) =>
                            handleRuleChange(category, Number(e.target.value))
                          }
                          aria-label={`${category} শতাংশ`}
                          className="w-16 border border-[#d1d5db] rounded-[4px] px-1.5 py-0.5 text-xs text-right num font-bold text-[#111827] focus:border-[#0f766e] outline-none"
                        />
                        <span className="text-xs font-mono text-[#4b5563]">%</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      id={`slider-${category}`}
                      min="0"
                      max="100"
                      step="1"
                      value={draftRules[category]}
                      onChange={(e) =>
                        handleRuleChange(category, Number(e.target.value))
                      }
                      className="ledger-slider"
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#e5e7eb]">
              <button
                type="button"
                onClick={handleResetDefault}
                className="ledger-btn-secondary text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                ডিফল্ট (35 / 25 / 20 / 15 / 5)
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!ruleCheck.valid || !isDirty}
                className="ledger-btn-primary text-xs"
                id="budget-save-btn"
              >
                <Save className="w-3.5 h-3.5" />
                বাজেট নিয়ম সেভ করুন
              </button>
            </div>
          </div>
        </section>

        {/* Dedicated Microscope & IC Tool Upgrade Fund */}
        <section className="lg:col-span-5 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden flex flex-col">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Microscope className="w-4 h-4 text-[#0f766e]" />
              <h2 className="text-xs font-bold text-[#111827]">
                Microscope ও IC Tool Upgrade Fund
              </h2>
            </div>
            <span className="text-[10px] text-[#4b5563]">সর্বমোট সঞ্চয়</span>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#4b5563]">বর্তমান জমানো ফান্ড</span>
                <span
                  className={`num font-bold ${
                    liveFund.goalReached ? "text-[#15803d]" : "text-[#0f766e]"
                  }`}
                >
                  {liveFund.progressPct.toFixed(1)}% সম্পন্ন
                </span>
              </div>
              <div className="num text-3xl font-bold text-[#111827]">
                {formatBDT(liveFund.currentFund)}
              </div>
              <div className="h-4 w-full bg-white border border-[#d1d5db] rounded-[3px] overflow-hidden">
                <div
                  className={`h-full ${
                    liveFund.goalReached ? "bg-[#15803d]" : "bg-[#0f766e]"
                  }`}
                  style={{ width: `${Math.min(100, liveFund.progressPct)}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] num text-[#4b5563]">
                <span>লক্ষ্যমাত্রা: {formatBDT(liveFund.goal)}</span>
                <span>
                  {liveFund.goalReached
                    ? "লক্ষ্য অর্জিত!"
                    : `বাকি: ${formatBDT(liveFund.remainingToGoal)}`}
                </span>
              </div>
            </div>

            {/* Live ETA Forecast (updates as slider/goal changes) */}
            <div className="border border-[#d1d5db] rounded-[4px] px-3 py-2 bg-[#f9fafb] space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[#4b5563] font-medium">
                  <CalendarClock className="w-3.5 h-3.5 text-[#0f766e]" />
                  সম্ভাব্য লক্ষ্য অর্জনের সময় (গত ৩০ দিনের গতি)
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#4b5563]">দৈনিক টুলস সঞ্চয় গতি</span>
                <span
                  className={`num font-semibold ${
                    liveForecast.dailyToolsPace > 0
                      ? "text-[#15803d]"
                      : "text-[#b45309]"
                  }`}
                >
                  {formatBDT(liveForecast.dailyToolsPace)} / দিন
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#4b5563]">আনুমানিক ETA</span>
                <span className="num font-bold text-[#111827]">
                  {liveForecast.isGoalReached
                    ? "লক্ষ্য অর্জিত"
                    : liveForecast.estimatedDaysToGoal !== null &&
                      liveForecast.projectedGoalDate
                    ? `~${liveForecast.estimatedDaysToGoal} দিন (${liveForecast.projectedGoalDate})`
                    : "পর্যাপ্ত ডাটা নেই"}
                </span>
              </div>
            </div>

            <div className="divide-y divide-[#e5e7eb] border border-[#e5e7eb] rounded-[4px] text-xs">
              <div className="px-3 py-2 flex justify-between">
                <span className="text-[#4b5563]">পূর্বের জমা (Starting Fund)</span>
                <span className="num font-medium">
                  {formatBDT(liveFund.startingFund)}
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between">
                <span className="text-[#4b5563]">
                  টুলস বরাদ্দ ({draftRules.tools}%)
                </span>
                <span className="num font-medium text-[#15803d]">
                  +{formatBDT(liveFund.toolsAllocated)}
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between">
                <span className="text-[#4b5563]">টুলস/যন্ত্রপাতি খরচ</span>
                <span className="num font-medium text-[#b91c1c]">
                  -{formatBDT(liveFund.toolsSpent)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#111827] mb-1">
                  মাইক্রোস্কোপ লক্ষ্য (৳)
                </label>
                <input
                  type="number"
                  id="microscope-goal-input"
                  min="0"
                  step="500"
                  className="ledger-input num font-semibold"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#111827] mb-1">
                  পূর্বের জমা তহবিল (৳)
                </label>
                <input
                  type="number"
                  id="microscope-start-input"
                  min="0"
                  step="100"
                  className="ledger-input num"
                  value={startingInput}
                  onChange={(e) => setStartingInput(e.target.value)}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Safe-to-Spend Detailed Ledger Table */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between">
          <h2 className="text-xs font-bold text-[#111827]">
            খাতভিত্তিক নিরাপদ খরচের হিসাব (Safe-to-Spend Ledger)
          </h2>
          <span className="text-[11px] text-[#4b5563]">
            {periodSummary.periodLabel}-এর লাইভ হিসাব
          </span>
        </div>

        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-xs text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                <th className="px-3 py-2.5 font-semibold">খাত (Category)</th>
                <th className="px-3 py-2.5 font-semibold text-right">বরাদ্দ %</th>
                <th className="px-3 py-2.5 font-semibold text-right">মোট বরাদ্দ (৳)</th>
                <th className="px-3 py-2.5 font-semibold text-right">মোট খরচ (৳)</th>
                <th className="px-3 py-2.5 font-semibold text-right">
                  নিরাপদে খরচযোগ্য / অতিরিক্ত
                </th>
                <th className="px-3 py-2.5 font-semibold w-44">ব্যবহারের হার</th>
                <th className="px-3 py-2.5 font-semibold text-right">অবস্থা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {liveBuckets.map((b) => {
                const isWarning = !b.overspent && b.utilizationPct >= 85;
                return (
                  <tr
                    key={b.category}
                    className={b.overspent ? "bg-[#fef2f2]" : "hover:bg-[#f9fafb]"}
                  >
                    <td className="px-3 py-2.5 font-semibold text-[#111827]">
                      {CATEGORY_LABELS[b.category]}
                    </td>
                    <td className="px-3 py-2.5 text-right num text-[#4b5563]">
                      {b.percent}%
                    </td>
                    <td className="px-3 py-2.5 text-right num font-medium text-[#111827]">
                      {formatBDT(b.allocated)}
                    </td>
                    <td className="px-3 py-2.5 text-right num font-medium text-[#b91c1c]">
                      {formatBDT(b.spent)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right num font-bold ${
                        b.overspent
                          ? "text-[#b91c1c]"
                          : isWarning
                          ? "text-[#b45309]"
                          : "text-[#15803d]"
                      }`}
                    >
                      {b.overspent
                        ? `-${formatBDT(b.overspentAmount)} (বেশি খরচ)`
                        : formatBDT(b.remaining)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2.5 bg-[#f3f4f6] border border-[#d1d5db] rounded-[2px] overflow-hidden">
                          <div
                            className={`h-full ${
                              b.overspent
                                ? "bg-[#b91c1c]"
                                : isWarning
                                ? "bg-[#b45309]"
                                : "bg-[#0f766e]"
                            }`}
                            style={{
                              width: `${Math.min(100, Math.round(b.utilizationPct))}%`,
                            }}
                          />
                        </div>
                        <span className="num text-[10px] w-9 text-right text-[#4b5563]">
                          {Math.round(b.utilizationPct)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {b.overspent ? (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#fecaca] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#b91c1c]">
                          <AlertTriangle className="w-3 h-3" />
                          সীমা অতিক্রম
                        </span>
                      ) : isWarning ? (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309]">
                          সতর্কতা
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-1.5 py-0.5 text-[10px] font-semibold text-[#15803d]">
                          <CheckCircle2 className="w-3 h-3" />
                          নিরাপদ
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#d1d5db] bg-[#f9fafb] font-bold text-[#111827]">
                <td className="px-3 py-2.5">মোট ({periodSummary.periodLabel})</td>
                <td className="px-3 py-2.5 text-right num">{ruleTotal}%</td>
                <td className="px-3 py-2.5 text-right num">
                  {formatBDT(periodSummary.totalAllocated)}
                </td>
                <td className="px-3 py-2.5 text-right num text-[#b91c1c]">
                  {formatBDT(periodSummary.totalSpent)}
                </td>
                <td
                  className={`px-3 py-2.5 text-right num ${
                    periodSummary.netRemaining < 0
                      ? "text-[#b91c1c]"
                      : "text-[#15803d]"
                  }`}
                >
                  {periodSummary.netRemaining < 0
                    ? `-${formatBDT(Math.abs(periodSummary.netRemaining))}`
                    : formatBDT(periodSummary.netRemaining)}
                </td>
                <td className="px-3 py-2.5 text-right num text-[11px] text-[#4b5563]">
                  গড় ব্যবহার: {Math.round(periodSummary.overallUtilizationPct)}%
                </td>
                <td className="px-3 py-2.5 text-right text-[11px] text-[#4b5563]">
                  {periodSummary.overspentCount > 0
                    ? `${periodSummary.overspentCount} খাত অতিক্রম`
                    : "সব নিরাপদ"}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BookOpenCheck,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Kanban,
  Pencil,
  MessageCircle,
  Microscope,
  Package,
  Plus,
  ReceiptText,
  Tag,
  Target,
  Wrench,
  X,
  Smartphone,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  computeBudgetBuckets,
  computeCategoryCashflow,
  computeDashboardKPIs,
  computeJobStatusBreakdown,
  computeMicroscopeFund,
} from "@/lib/calculations";
import {
  buildDueReminderWhatsAppUrl,
  buildReadyPickupWhatsAppUrl,
  computeDailyClosingSummary,
  computeFollowUpQueues,
} from "@/lib/dailyOps";
import { formatBDT, todayDateKey, toShopDateKey } from "@/lib/format";
import { computeInventorySummary } from "@/lib/inventory";
import {
  ActiveTab,
  CATEGORY_SHORT_LABELS,
  JOB_STATUS_LABELS,
  JobStatus,
  RepairJob,
} from "@/lib/types";
import { evaluateWarranty } from "@/lib/warranty";
import { CustomerTypeBadge, JobStatusBadge, WarrantyBadge } from "./StatusBadge";
import { computeBenchMonitorReport } from "@/lib/benchMonitor";
import { computeMicroscopeAndRunwayForecast } from "@/lib/microscopeForecast";
import {
  computeMonthlyGoalProgress,
  DEFAULT_MONTHLY_GOAL_CONFIG,
  loadMonthlyGoalConfig,
  MonthlyGoalConfig,
  saveMonthlyGoalConfig,
} from "@/lib/monthlyGoal";
import { DueAgingModal } from "./DueAgingModal";
import { BenchMonitorModal } from "./BenchMonitorModal";
import { BenchBoardModal } from "./BenchBoardModal";
import { ServiceRateCardModal } from "./ServiceRateCardModal";
import { CashDrawerModal } from "./CashDrawerModal";
import { MfsLedgerModal } from "./MfsLedgerModal";
import { RecurringBillsModal } from "./RecurringBillsModal";
import { RepairCasebookModal } from "./RepairCasebookModal";
import { loadRepairCasebook } from "@/lib/repairCasebook";
import {
  DEFAULT_RECURRING_BILLS,
  evaluateRecurringBills,
  loadRecurringBills,
  RecurringBill,
} from "@/lib/recurringBills";

interface DashboardViewProps {
  onNavigate: (tab: ActiveTab, statusFilter?: JobStatus | "ALL") => void;
  onNewJob: () => void;
  onOpenReceipt: (job: RepairJob) => void;
  onEditJob: (job: RepairJob) => void;
  onCollectDue: (job: RepairJob) => void;
  onOpenDailyClosing: () => void;
}

export function DashboardView({
  onNavigate,
  onNewJob,
  onOpenReceipt,
  onEditJob,
  onCollectDue,
  onOpenDailyClosing,
}: DashboardViewProps) {
  const [queueTab, setQueueTab] = useState<"ready" | "due">("ready");
  const [dueAgingOpen, setDueAgingOpen] = useState(false);
  const [benchOpen, setBenchOpen] = useState(false);
  const [benchBoardOpen, setBenchBoardOpen] = useState(false);
  const [rateCardOpen, setRateCardOpen] = useState(false);
  const [cashDrawerOpen, setCashDrawerOpen] = useState(false);
  const [mfsLedgerOpen, setMfsLedgerOpen] = useState(false);
  const [recurringBillsOpen, setRecurringBillsOpen] = useState(false);
  const [casebookOpen, setCasebookOpen] = useState(false);
  const [casebookCount, setCasebookCount] = useState(0);
  const [recurringBills, setRecurringBills] = useState<RecurringBill[]>(
    DEFAULT_RECURRING_BILLS
  );
  const [goalConfig, setGoalConfig] = useState<MonthlyGoalConfig>(
    DEFAULT_MONTHLY_GOAL_CONFIG
  );
  const [editingGoal, setEditingGoal] = useState(false);
  const [incomeTargetDraft, setIncomeTargetDraft] = useState(
    String(DEFAULT_MONTHLY_GOAL_CONFIG.incomeTarget)
  );
  const [profitTargetDraft, setProfitTargetDraft] = useState(
    String(DEFAULT_MONTHLY_GOAL_CONFIG.profitTarget)
  );
  const { jobs, transactions, inventoryParts, settings } = useLedger();
  const activeBenchCount = jobs.filter((j) => j.status === "Pending" || j.status === "Working" || j.status === "Ready").length;

  useEffect(() => {
    const loaded = loadMonthlyGoalConfig();
    setGoalConfig(loaded);
    setIncomeTargetDraft(String(loaded.incomeTarget));
    setProfitTargetDraft(String(loaded.profitTarget));
    setRecurringBills(loadRecurringBills());
    setCasebookCount(loadRepairCasebook().length);
  }, []);

  const kpis = computeDashboardKPIs(jobs, transactions);
  const buckets = computeBudgetBuckets(transactions, settings.rules);
  const fund = computeMicroscopeFund(transactions, settings);
  const microscopeForecast = computeMicroscopeAndRunwayForecast(
    transactions,
    settings,
    todayDateKey()
  );
  const cashflow = computeCategoryCashflow(transactions);
  const statusBreakdown = computeJobStatusBreakdown(jobs);

  const overspentBuckets = buckets.filter((b) => b.overspent);
  const inventorySummary = computeInventorySummary(inventoryParts);
  const todayKey = todayDateKey();
  const dailySummary = computeDailyClosingSummary(jobs, transactions, todayKey);
  const followUpQueues = computeFollowUpQueues(jobs);
  const benchReport = computeBenchMonitorReport(jobs, todayKey);
  const recurringSummary = evaluateRecurringBills(
    recurringBills,
    transactions,
    todayKey.slice(0, 7),
    todayKey
  );
  const goalProgress = computeMonthlyGoalProgress(
    jobs,
    transactions,
    goalConfig,
    todayKey
  );

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveMonthlyGoalConfig({
      incomeTarget: Number(incomeTargetDraft) || 0,
      profitTarget: Number(profitTargetDraft) || 0,
    });
    setGoalConfig(saved);
    setIncomeTargetDraft(String(saved.incomeTarget));
    setProfitTargetDraft(String(saved.profitTarget));
    setEditingGoal(false);
  };
  const maxCashflowAmount = Math.max(
    1,
    ...cashflow.map((item) => item.amount)
  );
  const recentJobs = jobs.slice(0, 5);

  const statusBarColors: Record<JobStatus, string> = {
    Pending: "bg-[#b45309]",
    Working: "bg-[#374151]",
    Ready: "bg-[#0f766e]",
    Delivered: "bg-[#15803d]",
    Returned: "bg-[#b91c1c]",
  };

  return (
    <div className="space-y-4">
      {/* Overspend Alert Strip */}
      {overspentBuckets.length > 0 && (
        <div className="border border-[#fecaca] bg-[#fef2f2] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b91c1c]">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              সতর্কতা: সীমার বেশি খরচ হয়েছে —{" "}
              {overspentBuckets
                .map(
                  (b) =>
                    `${CATEGORY_SHORT_LABELS[b.category]} (${formatBDT(
                      b.overspentAmount
                    )} বেশি)`
                )
                .join(", ")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("budget")}
            className="font-semibold underline hover:no-underline cursor-pointer"
          >
            বাজেট দেখুন
          </button>
        </div>
      )}


      {/* Low Stock Alert Strip */}
      {inventorySummary.lowStockCount > 0 && (
        <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b45309]">
          <div className="flex items-center gap-2 font-medium">
            <Package className="w-4 h-4 shrink-0" />
            <span>
              পার্টস লো-স্টক ({inventorySummary.lowStockCount}টি):{" "}
              {inventorySummary.lowStockParts
                .slice(0, 3)
                .map((p) => `${p.part_name} (${p.qty_in_stock}টি)`)
                .join(", ")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("inventory")}
            className="font-semibold underline hover:no-underline cursor-pointer"
          >
            স্টক দেখুন
          </button>
        </div>
      )}

      {/* Flat 5-Column KPI Strip */}
      <section
        aria-label="প্রধান হিসাব সারসংক্ষেপ"
        className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          <div className="p-3.5 border-b border-r lg:border-b-0 border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট নগদ আয়
            </div>
            <div className="num text-xl font-bold text-[#15803d] mt-1">
              {formatBDT(kpis.totalIncome)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              রিপেয়ার {formatBDT(kpis.repairIncome)}
            </div>
          </div>

          <div className="p-3.5 border-b sm:border-r lg:border-b-0 border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              মোট খরচ
            </div>
            <div className="num text-xl font-bold text-[#b91c1c] mt-1">
              {formatBDT(kpis.totalExpense)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              {transactions.filter((t) => t.type === "expense").length}টি এন্ট্রি
            </div>
          </div>

          <div className="p-3.5 border-b border-r sm:border-r-0 lg:border-b-0 lg:border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              হাতে নগদ ব্যালেন্স
            </div>
            <div
              className={`num text-xl font-bold mt-1 ${
                kpis.cashInHand >= 0 ? "text-[#111827]" : "text-[#b91c1c]"
              }`}
            >
              {formatBDT(kpis.cashInHand)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1">
              আয় − খরচ (Drawer Cash)
            </div>
          </div>

          <div className="p-3.5 border-b sm:border-b-0 sm:border-r border-[#d1d5db]">
            <div className="text-[11px] font-medium text-[#4b5563]">
              কাস্টমার বাকি (Due)
            </div>
            <div
              className={`num text-xl font-bold mt-1 ${
                kpis.totalCustomerDue > 0 ? "text-[#b45309]" : "text-[#15803d]"
              }`}
            >
              {formatBDT(kpis.totalCustomerDue)}
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              {jobs.filter((j) => j.due_amount > 0).length}টি জবে বাকি
            </div>
          </div>

          <div className="p-3.5 col-span-2 sm:col-span-2 lg:col-span-1">
            <div className="text-[11px] font-medium text-[#4b5563]">
              হাতে থাকা কাজ (Active)
            </div>
            <div className="num text-xl font-bold text-[#0f766e] mt-1">
              {kpis.activeJobsCount}টি
            </div>
            <div className="text-[11px] text-[#4b5563] mt-1 num">
              ডেলিভার্ড {kpis.deliveredJobsCount} · রিটার্ন {kpis.returnedJobsCount}
            </div>
          </div>
        </div>
      </section>

      {/* Daily Closing Snapshot & Ready/Due Follow-Up Action Hub */}
      <section
        aria-label="দৈনিক ক্যাশ ক্লোজিং ও ফলো-আপ হাব"
        className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
      >
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="font-bold text-[#111827] flex items-center gap-1.5">
              <CalendarCheck2 className="w-3.5 h-3.5 text-[#0f766e]" />
              আজকের হিসাব ({todayKey})
            </span>
            <span className="num text-[#15803d] font-semibold">
              আয়: {formatBDT(dailySummary.totalIncome)}
            </span>
            <span className="num text-[#b91c1c] font-semibold">
              খরচ: {formatBDT(dailySummary.totalExpense)}
            </span>
            <span className="num text-[#111827] font-bold">
              নিট ক্যাশ: {formatBDT(dailySummary.netCash)}
            </span>
            <span className="num text-[#4b5563]">
              ডেলিভার্ড: {dailySummary.jobsDeliveredCount}টি
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCasebookOpen(true)}
              className="ledger-btn-secondary py-1 px-2.5 text-xs"
              id="dashboard-casebook-btn"
              title="আইসি ও মাদারবোর্ড রিপেয়ার কেসবুক ও সল্যুশন নোটবুক"
            >
              <BookOpenCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              কেসবুক
              {casebookCount > 0 && (
                <span className="num rounded-[3px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] px-1 text-[10px] font-bold">
                  {casebookCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setBenchBoardOpen(true)}
              className="ledger-btn-secondary py-1 px-2.5 text-xs"
              id="dashboard-bench-board-btn"
              title="ওয়ার্কশপ বেঞ্চ ক্যানবান স্ট্যাটাস বোর্ড (Pending → Working → Ready → Delivered)"
            >
              <Kanban className="w-3.5 h-3.5 text-[#0f766e]" />
              বেঞ্চ বোর্ড
              {activeBenchCount > 0 && (
                <span className="num rounded-[3px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] px-1 text-[10px] font-bold">
                  {activeBenchCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setRecurringBillsOpen(true)}
              className={`ledger-btn-secondary py-1 px-2.5 text-xs ${
                recurringSummary.overdueCount > 0
                  ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2]"
                  : ""
              }`}
              id="dashboard-recurring-bills-btn"
              title="মাসিক ফিক্সড বিল (ভাড়া, বিদ্যুৎ, ওয়াই-ফাই) ও ১-ক্লিক পরিশোধ"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              ফিক্সড বিল
              {recurringSummary.overdueCount > 0 && (
                <span className="num rounded-[3px] bg-[#b91c1c] text-white px-1 text-[10px] font-bold">
                  {recurringSummary.overdueCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCashDrawerOpen(true)}
              className="ledger-btn-secondary py-1 px-2.5 text-xs"
              id="dashboard-cash-drawer-btn"
              title="বাংলাদেশী টাকা নোট ও MFS গুনে ক্যাশবুক মিলানো"
            >
              <Banknote className="w-3.5 h-3.5 text-[#0f766e]" />
              ক্যাশ গণনা
            </button>
            <button
              type="button"
              onClick={() => setMfsLedgerOpen(true)}
              className="ledger-btn-secondary py-1.5 px-2.5 text-xs"
              id="open-mfs-ledger-btn"
              title="বিকাশ / নগদ / রকেট ও ব্যাংক রিকনসিলিয়েশন খাতা"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#0f766e]" />
              MFS / বিকাশ
            </button>
            <button
              type="button"
              onClick={() => setRateCardOpen(true)}
              className="ledger-btn-secondary py-1 px-2.5 text-xs"
              id="dashboard-rate-card-btn"
              title="প্রিন্টেবল রিটেইল ও B2B সার্ভিস রেট কার্ড"
            >
              <Tag className="w-3.5 h-3.5 text-[#0f766e]" />
              রেট কার্ড
            </button>
            <button
              type="button"
              onClick={() => setBenchOpen(true)}
              className={`ledger-btn-secondary py-1 px-2.5 text-xs ${
                benchReport.totalOverdueCount > 0
                  ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2]"
                  : ""
              }`}
              id="dashboard-bench-sla-btn"
            >
              <Wrench className="w-3.5 h-3.5" />
              বেঞ্চ SLA
              {benchReport.totalOverdueCount > 0 && (
                <span className="num rounded-[3px] bg-[#b91c1c] text-white px-1 text-[10px] font-bold">
                  {benchReport.totalOverdueCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDueAgingOpen(true)}
              className="ledger-btn-secondary py-1 px-2.5 text-xs border-[#fde68a] bg-[#fffbeb] text-[#b45309] hover:bg-[#fef3c7]"
              id="dashboard-due-aging-btn"
            >
              <Clock className="w-3.5 h-3.5" />
              বকেয়া আদায় হাব
            </button>
            <button
              type="button"
              onClick={onOpenDailyClosing}
              className="ledger-btn-primary py-1 px-2.5 text-xs"
              id="dashboard-daily-closing-btn"
            >
              <CalendarCheck2 className="w-3.5 h-3.5" />
              দৈনিক ক্লোজিং শিট
            </button>
          </div>
        </div>

        {/* Sub-tabs for Ready Pickup vs Due Follow-up */}
        <div className="border-b border-[#e5e7eb] px-4 flex items-center gap-4 bg-white">
          <button
            type="button"
            onClick={() => setQueueTab("ready")}
            className={`py-2 text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
              queueTab === "ready"
                ? "border-[#0f766e] text-[#0f766e]"
                : "border-transparent text-[#4b5563] hover:text-[#111827]"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            ফোন রেডি — ডেলিভারি বাকি
            <span className="num rounded-[4px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] px-1.5 text-[10px] font-bold">
              {followUpQueues.totalReadyCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setQueueTab("due")}
            className={`py-2 text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
              queueTab === "due"
                ? "border-[#b45309] text-[#b45309]"
                : "border-transparent text-[#4b5563] hover:text-[#111827]"
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            বকেয়া ফলো-আপ (Due)
            <span className="num rounded-[4px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] px-1.5 text-[10px] font-bold">
              {followUpQueues.totalDueCount} · {formatBDT(followUpQueues.totalDueAmount)}
            </span>
          </button>
        </div>

        <div className="divide-y divide-[#e5e7eb]">
          {queueTab === "ready" ? (
            followUpQueues.readyForPickup.length === 0 ? (
              <div className="px-4 py-4 text-xs text-[#4b5563] text-center">
                ডেলিভারির অপেক্ষায় কোনো রেডি ফোন নেই।
              </div>
            ) : (
              followUpQueues.readyForPickup.slice(0, 5).map(({ job, waitingDays }) => {
                const waUrl = buildReadyPickupWhatsAppUrl(job, settings);
                return (
                  <div
                    key={job.id}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#f9fafb]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-[#0f766e]">
                          {job.id}
                        </span>
                        <span className="font-semibold text-[#111827]">
                          {job.customer_name}
                        </span>
                        <CustomerTypeBadge type={job.customer_type} />
                        <span className="num text-[11px] text-[#4b5563]">
                          · {job.device_model}
                        </span>
                      </div>
                      <div className="num text-[11px] text-[#4b5563] mt-0.5">
                        {job.customer_phone || "ফোন নেই"} · অপেক্ষা: {waitingDays} দিন ·{" "}
                        {job.due_amount > 0
                          ? `বাকি ${formatBDT(job.due_amount)}`
                          : "বিল পরিশোধিত"}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#dcfce7]"
                          title="WhatsApp-এ ফোন রেডি জানান"
                        >
                          <MessageCircle className="w-3 h-3" />
                          রেডি জানান
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(job)}
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                      >
                        <ReceiptText className="w-3 h-3" />
                        রিসিপ্ট
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : followUpQueues.dueFollowUps.length === 0 ? (
            <div className="px-4 py-4 text-xs text-[#15803d] text-center font-medium">
              দারুণ! কোনো কাস্টমারের কাছে বকেয়া নেই।
            </div>
          ) : (
            followUpQueues.dueFollowUps.slice(0, 5).map(({ job, waitingDays }) => {
              const waUrl = buildDueReminderWhatsAppUrl(job, settings);
              return (
                <div
                  key={job.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#f9fafb]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-[#0f766e]">
                        {job.id}
                      </span>
                      <span className="font-semibold text-[#111827]">
                        {job.customer_name}
                      </span>
                      <CustomerTypeBadge type={job.customer_type} />
                      <span className="num text-[11px] text-[#4b5563]">
                        · {job.device_model}
                      </span>
                    </div>
                    <div className="num text-[11px] text-[#4b5563] mt-0.5">
                      {job.customer_phone || "ফোন নেই"} · বাকি:{" "}
                      <span className="font-bold text-[#b45309]">
                        {formatBDT(job.due_amount)}
                      </span>{" "}
                      ({waitingDays} দিন ধরে)
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#fde68a] bg-[#fffbeb] px-2 py-1 text-[11px] font-semibold text-[#b45309] hover:bg-[#fef3c7]"
                        title="WhatsApp-এ বকেয়া রিমাইন্ডার পাঠান"
                      >
                        <MessageCircle className="w-3 h-3" />
                        রিমাইন্ডার
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onCollectDue(job)}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-[#0f766e] bg-[#f0fdfa] px-2 py-1 text-[11px] font-semibold text-[#0f766e] hover:bg-[#ccfbf1] cursor-pointer"
                    >
                      <Banknote className="w-3 h-3" />
                      জমা নিন
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Main 2-Column Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Category Cashflow Bar Chart */}
        <section className="lg:col-span-7 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-[#111827]">
              খাতভিত্তিক ক্যাশফ্লো (Category Cashflow)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("cashbook")}
              className="text-[11px] font-semibold text-[#0f766e] hover:underline flex items-center gap-1 cursor-pointer"
            >
              ক্যাশবুক দেখুন
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="p-4 space-y-2.5">
            {cashflow.length === 0 ? (
              <p className="text-xs text-[#4b5563] py-6 text-center">
                এখনো কোনো লেনদেন এন্ট্রি নেই।
              </p>
            ) : (
              cashflow.map((row) => {
                const widthPct = Math.max(
                  2,
                  Math.round((row.amount / maxCashflowAmount) * 100)
                );
                const isIncome = row.type === "income";
                return (
                  <div
                    key={`${row.type}-${row.category}`}
                    className="grid grid-cols-12 items-center gap-2 text-xs"
                  >
                    <div className="col-span-4 sm:col-span-3 truncate text-[#111827] font-medium">
                      {CATEGORY_SHORT_LABELS[row.category]}
                      <span className="ml-1 text-[10px] text-[#4b5563]">
                        {isIncome ? "(আয়)" : "(ব্যয়)"}
                      </span>
                    </div>
                    <div className="col-span-5 sm:col-span-6 h-4 bg-[#f3f4f6] border border-[#e5e7eb] rounded-[2px] overflow-hidden">
                      <div
                        className={`h-full ${
                          isIncome ? "bg-[#15803d]" : "bg-[#b91c1c]"
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div
                      className={`col-span-3 text-right num font-semibold ${
                        isIncome ? "text-[#15803d]" : "text-[#b91c1c]"
                      }`}
                    >
                      {formatBDT(row.amount)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Job Status Breakdown */}
        <section className="lg:col-span-5 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden flex flex-col">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-[#111827]">
              জব স্ট্যাটাস বিশ্লেষণ ({jobs.length}টি)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("jobs", "ALL")}
              className="text-[11px] font-semibold text-[#0f766e] hover:underline flex items-center gap-1 cursor-pointer"
            >
              সব জব
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
            {/* Stacked bar */}
            <div className="h-5 w-full flex border border-[#d1d5db] rounded-[3px] overflow-hidden bg-[#f3f4f6]">
              {statusBreakdown.map((item) =>
                item.count > 0 ? (
                  <div
                    key={item.status}
                    className={`${statusBarColors[item.status]} h-full border-r border-white last:border-r-0`}
                    style={{ width: `${item.pct}%` }}
                    title={`${item.status}: ${item.count}`}
                  />
                ) : null
              )}
            </div>

            <div className="divide-y divide-[#e5e7eb] border border-[#e5e7eb] rounded-[4px]">
              {statusBreakdown.map((item) => (
                <button
                  key={item.status}
                  type="button"
                  onClick={() => onNavigate("jobs", item.status)}
                  className="w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-[#f9fafb] cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-[2px] ${statusBarColors[item.status]}`}
                    />
                    <span className="text-[#111827] font-medium">
                      {JOB_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 num">
                    <span className="text-[#4b5563]">
                      {item.pct.toFixed(0)}%
                    </span>
                    <span className="font-bold text-[#111827] w-6 text-right">
                      {item.count}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <div className="text-[11px] text-[#4b5563] flex items-center justify-between border-t border-[#e5e7eb] pt-2">
              <span>মোট সম্ভাব্য নিট লাভ (সার্ভিস − পার্টস):</span>
              <span className="num font-bold text-[#111827]">
                {formatBDT(kpis.totalNetProfitFromJobs)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Safe-to-Spend Bars + Microscope Fund Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-[#111827]">
              নিরাপদ খরচের লিমিট (Safe-to-Spend Bars)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("budget")}
              className="text-[11px] font-semibold text-[#0f766e] hover:underline flex items-center gap-1 cursor-pointer"
            >
              লিমিট পরিবর্তন
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {buckets.map((b) => {
              const barWidth = Math.min(100, Math.round(b.utilizationPct));
              const isWarning = !b.overspent && b.utilizationPct >= 85;
              const barColor = b.overspent
                ? "bg-[#b91c1c]"
                : isWarning
                ? "bg-[#b45309]"
                : b.category === "tools"
                ? "bg-[#0f766e]"
                : "bg-[#15803d]";

              return (
                <div
                  key={b.category}
                  className={`border rounded-[4px] p-2.5 ${
                    b.overspent
                      ? "border-[#fecaca] bg-[#fef2f2]"
                      : "border-[#e5e7eb] bg-[#f9fafb]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#111827]">
                      {CATEGORY_SHORT_LABELS[b.category]}{" "}
                      <span className="num text-[#4b5563] font-normal">
                        ({b.percent}%)
                      </span>
                    </span>
                    <span
                      className={`num font-bold ${
                        b.overspent
                          ? "text-[#b91c1c]"
                          : isWarning
                          ? "text-[#b45309]"
                          : "text-[#15803d]"
                      }`}
                    >
                      {b.overspent
                        ? `-${formatBDT(b.overspentAmount)} বেশি`
                        : `${formatBDT(b.remaining)} বাকি`}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full bg-white border border-[#d1d5db] rounded-[2px] overflow-hidden">
                    <div
                      className={`h-full ${barColor}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[10px] text-[#4b5563] num">
                    <span>খরচ: {formatBDT(b.spent)}</span>
                    <span>বরাদ্দ: {formatBDT(b.allocated)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Microscope & IC Tool Upgrade Fund Card */}
        <section className="lg:col-span-4 bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden flex flex-col">
          <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
              <Microscope className="w-3.5 h-3.5 text-[#0f766e]" />
              মাইক্রোস্কোপ ও IC টুলস ফান্ড
            </h2>
          </div>
          <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] text-[#4b5563]">বর্তমান জমা</span>
                <span className="num text-xs font-semibold text-[#0f766e]">
                  {fund.progressPct.toFixed(1)}%
                </span>
              </div>
              <div className="num text-2xl font-bold text-[#111827] mt-0.5">
                {formatBDT(fund.currentFund)}
              </div>
              <div className="text-[11px] text-[#4b5563] num mt-0.5">
                লক্ষ্যমাত্রা: {formatBDT(fund.goal)}
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-3.5 w-full bg-[#f3f4f6] border border-[#d1d5db] rounded-[2px] overflow-hidden">
                <div
                  className="h-full bg-[#0f766e]"
                  style={{ width: `${Math.min(100, fund.progressPct)}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] num text-[#4b5563]">
                <span>বরাদ্দ {formatBDT(fund.toolsAllocated)}</span>
                <span>খরচ {formatBDT(fund.toolsSpent)}</span>
              </div>
            </div>

            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-3 py-2 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#4b5563]">লক্ষ্যে পৌঁছাতে বাকি:</span>
                <span className="num font-bold text-[#111827]">
                  {formatBDT(fund.remainingToGoal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] border-t border-[#e5e7eb] pt-1.5">
                <span className="text-[#4b5563]">৩০ দিনের সঞ্চয় গতি:</span>
                <span
                  className={`num font-semibold ${
                    microscopeForecast.dailyToolsPace > 0
                      ? "text-[#15803d]"
                      : "text-[#b45309]"
                  }`}
                >
                  {formatBDT(microscopeForecast.dailyToolsPace)} / দিন
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#4b5563]">সম্ভাব্য লক্ষ্য অর্জন:</span>
                <span className="num font-semibold text-[#0f766e]">
                  {microscopeForecast.isGoalReached
                    ? "লক্ষ্য অর্জিত!"
                    : microscopeForecast.estimatedDaysToGoal !== null
                    ? `~${microscopeForecast.estimatedDaysToGoal} দিন (${microscopeForecast.projectedGoalDate})`
                    : "গতি বাড়াতে হবে"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] border-t border-[#e5e7eb] pt-1.5">
                <span className="text-[#4b5563]">ক্যাশ রানওয়ে (৩০ দিন গড়):</span>
                <span
                  className={`num font-bold px-1.5 py-0.5 rounded-[4px] border text-[10px] ${
                    microscopeForecast.runwayHealth === "healthy"
                      ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                      : microscopeForecast.runwayHealth === "caution"
                      ? "bg-[#fffbeb] text-[#b45309] border-[#fde68a]"
                      : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
                  }`}
                >
                  {microscopeForecast.runwayDays === null
                    ? "পর্যাপ্ত ক্যাশ"
                    : `~${microscopeForecast.runwayDays} দিন`}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Recent 5 Jobs */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-[#111827]">
            সাম্প্রতিক ৫টি রিপেয়ার জব (Recent Jobs)
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onNewJob}
              className="ledger-btn-primary py-1 px-2.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              নতুন জব
            </button>
            <button
              type="button"
              onClick={() => onNavigate("jobs", "ALL")}
              className="ledger-btn-secondary py-1 px-2.5 text-xs"
            >
              সম্পূর্ণ খাতা
            </button>
          </div>
        </div>

        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-xs text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]">
                <th className="px-3 py-2 font-semibold">Job / Seal</th>
                <th className="px-3 py-2 font-semibold">কাস্টমার</th>
                <th className="px-3 py-2 font-semibold">মডেল ও সমস্যা</th>
                <th className="px-3 py-2 font-semibold">স্ট্যাটাস</th>
                <th className="px-3 py-2 font-semibold">ওয়ারেন্টি</th>
                <th className="px-3 py-2 font-semibold text-right">বিল</th>
                <th className="px-3 py-2 font-semibold text-right">বাকি</th>
                <th className="px-3 py-2 font-semibold text-right">রিসিপ্ট</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7eb]">
              {recentJobs.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-center text-[#4b5563]"
                  >
                    কোনো জব নেই।
                  </td>
                </tr>
              ) : (
                recentJobs.map((job) => {
                  const warranty = evaluateWarranty(job);
                  return (
                    <tr
                      key={job.id}
                      className="hover:bg-[#f9fafb] cursor-pointer"
                      onClick={() => onEditJob(job)}
                    >
                      <td className="px-3 py-2">
                        <div className="font-mono font-semibold text-[#0f766e]">
                          {job.id}
                        </div>
                        <div className="font-mono text-[10px] text-[#4b5563]">
                          Seal: {job.seal_code || job.id}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#111827]">
                            {job.customer_name}
                          </span>
                          <CustomerTypeBadge type={job.customer_type} />
                        </div>
                        <div className="num text-[10px] text-[#4b5563]">
                          {job.customer_phone} · {toShopDateKey(job.created_at)}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-[#111827]">
                          {job.device_model}
                        </div>
                        <div className="text-[11px] text-[#4b5563]">
                          {job.problem}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <JobStatusBadge status={job.status} />
                      </td>
                      <td className="px-3 py-2">
                        <WarrantyBadge evaluation={warranty} />
                      </td>
                      <td className="px-3 py-2 text-right num font-semibold text-[#111827]">
                        {formatBDT(job.service_charge)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right num font-semibold ${
                          job.due_amount > 0
                            ? "text-[#b45309]"
                            : "text-[#15803d]"
                        }`}
                      >
                        {formatBDT(job.due_amount)}
                      </td>
                      <td
                        className="px-3 py-2 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(job)}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                          title="রিসিপ্ট দেখুন"
                        >
                          <ReceiptText className="w-3 h-3" />
                          রিসিপ্ট
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Monthly Revenue & Profit Target / Daily Pace Tracker */}
      <section className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#f9fafb] border-b border-[#d1d5db] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#0f766e]" />
            <div>
              <h3 className="text-xs font-bold text-[#111827]">
                মাসিক লক্ষ্যমাত্রা ও দৈনিক রান-রেট ({goalProgress.monthKey})
              </h3>
              <p className="text-[11px] text-[#4b5563] num">
                মাসের {goalProgress.daysElapsed}/{goalProgress.daysInMonth} দিন অতিবাহিত (সময়কাল {goalProgress.expectedPacePct}%) • বাকি {goalProgress.daysRemaining} দিন
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border ${
                goalProgress.paceStatus === "AHEAD"
                  ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
                  : goalProgress.paceStatus === "ON_TRACK"
                  ? "bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]"
                  : "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
              }`}
            >
              {goalProgress.paceStatus === "AHEAD"
                ? "লক্ষ্যের চেয়ে এগিয়ে"
                : goalProgress.paceStatus === "ON_TRACK"
                ? "সঠিক গতিতে আছে"
                : "লক্ষ্যের চেয়ে পিছিয়ে"}
            </span>
            {!editingGoal && (
              <button
                type="button"
                onClick={() => setEditingGoal(true)}
                className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] font-semibold text-[#374151] hover:bg-[#f3f4f6] cursor-pointer"
                id="edit-monthly-goal-btn"
              >
                <Pencil className="w-3 h-3" />
                লক্ষ্য এডিট
              </button>
            )}
          </div>
        </div>

        {editingGoal && (
          <form
            onSubmit={handleSaveGoal}
            className="px-4 py-2.5 bg-[#f9fafb] border-b border-[#d1d5db] flex flex-wrap items-end gap-3 text-xs"
          >
            <div>
              <label className="block text-[11px] font-medium text-[#374151] mb-1">
                মাসিক নগদ আয়ের লক্ষ্য (৳)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={incomeTargetDraft}
                onChange={(e) => setIncomeTargetDraft(e.target.value)}
                className="ledger-input py-1 px-2 text-xs w-36 num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#374151] mb-1">
                মাসিক নিট লাভের লক্ষ্য (৳)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={profitTargetDraft}
                onChange={(e) => setProfitTargetDraft(e.target.value)}
                className="ledger-input py-1 px-2 text-xs w-36 num"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="ledger-btn-primary py-1 px-2.5 text-xs"
              >
                <Check className="w-3.5 h-3.5" />
                সংরক্ষণ
              </button>
              <button
                type="button"
                onClick={() => {
                  setIncomeTargetDraft(String(goalConfig.incomeTarget));
                  setProfitTargetDraft(String(goalConfig.profitTarget));
                  setEditingGoal(false);
                }}
                className="ledger-btn-secondary py-1 px-2 text-xs"
              >
                <X className="w-3.5 h-3.5" />
                বাতিল
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#e5e7eb]">
          {/* Cash Income Goal */}
          <div className="p-3.5 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#374151]">
                মাসিক নগদ আয় (Cash Income)
              </span>
              <span className="text-xs font-bold text-[#111827] num">
                {formatBDT(goalProgress.monthCashIncome)} / {formatBDT(goalProgress.incomeTarget)}{" "}
                <span className="text-[#0f766e]">({goalProgress.incomeProgressPct}%)</span>
              </span>
            </div>
            <div className="h-2.5 w-full bg-[#f3f4f6] border border-[#e5e7eb] rounded-[2px] overflow-hidden">
              <div
                className="h-full bg-[#0f766e]"
                style={{ width: `${Math.min(100, goalProgress.incomeProgressPct)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4b5563] num">
              <span>দৈনিক গড়: {formatBDT(goalProgress.currentDailyIncomeAvg)}</span>
              <span>
                বাকি দিনগুলোতে প্রয়োজন:{" "}
                <strong className="text-[#111827]">
                  {formatBDT(goalProgress.requiredDailyIncomeRemaining)}/দিন
                </strong>
              </span>
              <span>মাস শেষে অনুমান: {formatBDT(goalProgress.projectedMonthEndIncome)}</span>
            </div>
          </div>

          {/* Repair Net Profit Goal */}
          <div className="p-3.5 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#374151]">
                রিপেয়ার নিট লাভ (Service − Parts)
              </span>
              <span className="text-xs font-bold text-[#111827] num">
                {formatBDT(goalProgress.monthRepairProfit)} / {formatBDT(goalProgress.profitTarget)}{" "}
                <span className="text-[#15803d]">({goalProgress.profitProgressPct}%)</span>
              </span>
            </div>
            <div className="h-2.5 w-full bg-[#f3f4f6] border border-[#e5e7eb] rounded-[2px] overflow-hidden">
              <div
                className="h-full bg-[#15803d]"
                style={{ width: `${Math.min(100, goalProgress.profitProgressPct)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4b5563] num">
              <span>দৈনিক গড়: {formatBDT(goalProgress.currentDailyProfitAvg)}</span>
              <span>
                বাকি দিনগুলোতে প্রয়োজন:{" "}
                <strong className="text-[#111827]">
                  {formatBDT(goalProgress.requiredDailyProfitRemaining)}/দিন
                </strong>
              </span>
              <span>মাস শেষে অনুমান: {formatBDT(goalProgress.projectedMonthEndProfit)}</span>
            </div>
          </div>
        </div>
      </section>

      <DueAgingModal
        open={dueAgingOpen}
        onClose={() => setDueAgingOpen(false)}
        onCollectDue={onCollectDue}
      />

      <BenchMonitorModal
        open={benchOpen}
        onClose={() => setBenchOpen(false)}
        onEditJob={onEditJob}
      />

      <BenchBoardModal
        open={benchBoardOpen}
        onClose={() => setBenchBoardOpen(false)}
        onEditJob={onEditJob}
        onOpenReceipt={onOpenReceipt}
      />

      <ServiceRateCardModal
        open={rateCardOpen}
        onClose={() => setRateCardOpen(false)}
      />

      <CashDrawerModal
        open={cashDrawerOpen}
        onClose={() => setCashDrawerOpen(false)}
      />

      <MfsLedgerModal
        open={mfsLedgerOpen}
        onClose={() => setMfsLedgerOpen(false)}
      />

      <RecurringBillsModal
        open={recurringBillsOpen}
        onClose={() => {
          setRecurringBillsOpen(false);
          setRecurringBills(loadRecurringBills());
        }}
      />
      <RepairCasebookModal
        open={casebookOpen}
        onClose={() => setCasebookOpen(false)}
        onCountChange={setCasebookCount}
      />
    </div>
  );
}

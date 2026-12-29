"use client";

import React, { useState } from "react";
import {
  BarChart3,
  BookOpenCheck,
  Database,
  LayoutDashboard,
  Lock,
  Package,
  PieChart,
  Plus,
  ShieldCheck,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { AnalyticsPeriodFilter } from "@/lib/analytics";
import { B2BPartnerSummary, computeB2BLedger } from "@/lib/b2b";
import { todayDateKey } from "@/lib/format";
import { isLowStock } from "@/lib/inventory";
import { ActiveTab, JobStatus, RepairJob } from "@/lib/types";
import { AnalyticsView } from "./AnalyticsView";
import { B2BLedgerView } from "./B2BLedgerView";
import { B2BStatementModal } from "./B2BStatementModal";
import { BalanceSheetModal } from "./BalanceSheetModal";
import { BudgetFundView } from "./BudgetFundView";
import { CashbookView } from "./CashbookView";
import { DashboardView } from "./DashboardView";
import { DuePaymentModal } from "./DuePaymentModal";
import { InventoryView } from "./InventoryView";
import { JobFormModal } from "./JobFormModal";
import { OwnerGate } from "./OwnerGate";
import { ReceiptModal } from "./ReceiptModal";
import { RepairRegisterView } from "./RepairRegisterView";
import { SettingsBackupView } from "./SettingsBackupView";
import { WarrantyCheckerView } from "./WarrantyCheckerView";

export function MobileDoctorApp() {
  const {
    hydrated,
    authMode,
    authStatus,
    previewLocked,
    signOutOwner,
    jobs,
    inventoryParts,
    settings,
    toast,
    dismissToast,
  } = useLedger();

  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [registerStatusFilter, setRegisterStatusFilter] = useState<
    JobStatus | "ALL"
  >("ALL");

  // Modals
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<RepairJob | null>(null);
  const [receiptJob, setReceiptJob] = useState<RepairJob | null>(null);
  const [dueJob, setDueJob] = useState<RepairJob | null>(null);
  const [statementTarget, setStatementTarget] = useState<{
    partner: B2BPartnerSummary;
    monthLabel: string;
  } | null>(null);
  const [balanceSheetPeriod, setBalanceSheetPeriod] =
    useState<AnalyticsPeriodFilter | null>(null);

  if (!hydrated || authStatus === "loading") {
    return (
      <div className="min-h-screen bg-[#f3f4f6] flex items-center justify-center p-4">
        <div className="bg-white border border-[#d1d5db] rounded-[6px] px-5 py-4 text-xs text-[#4b5563] font-medium">
          Mobile Doctor খাতা লোড হচ্ছে...
        </div>
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return <OwnerGate />;
  }
  if (previewLocked) {
    return <OwnerGate isPreviewLock />;
  }

  const activeJobsCount = jobs.filter(
    (j) =>
      j.status === "Pending" || j.status === "Working" || j.status === "Ready"
  ).length;
  const lowStockCount = inventoryParts.filter(isLowStock).length;
  const b2bPartnersWithDue = computeB2BLedger(jobs).partnersWithDue;

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "dashboard", label: "সারসংক্ষেপ", Icon: LayoutDashboard },
    {
      id: "jobs",
      label: "রিপেয়ার খাতা",
      Icon: BookOpenCheck,
      badge: activeJobsCount,
    },
    {
      id: "b2b",
      label: "B2B খাতা",
      Icon: Store,
      badge: b2bPartnersWithDue > 0 ? b2bPartnersWithDue : undefined,
    },
    { id: "warranty", label: "ওয়ারেন্টি চেক", Icon: ShieldCheck },
    {
      id: "inventory",
      label: "পার্টস স্টক",
      Icon: Package,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
    },
    { id: "cashbook", label: "ক্যাশবুক", Icon: Wallet },
    { id: "analytics", label: "লাভ-ক্ষতি ও রিপোর্ট", Icon: BarChart3 },
    { id: "budget", label: "খরচ লিমিট ও ফান্ড", Icon: PieChart },
    { id: "settings", label: "ব্যাকআপ ও সেটিংস", Icon: Database },
  ];

  const handleNavigate = (tab: ActiveTab, statusFilter?: JobStatus | "ALL") => {
    if (tab === "jobs" && statusFilter) {
      setRegisterStatusFilter(statusFilter);
    }
    setActiveTab(tab);
  };

  const handleOpenNewJob = () => {
    setEditingJob(null);
    setJobModalOpen(true);
  };

  const handleEditJob = (job: RepairJob) => {
    setEditingJob(job);
    setJobModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#f3f4f6] text-[#111827] flex flex-col">
      {/* Top Utilitarian Header */}
      <header className="bg-white border-b border-[#d1d5db] sticky top-0 z-30 no-print">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-13 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[4px] bg-[#0f766e] text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
              MD
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-[#111827] leading-tight truncate">
                  {settings.shop_name}
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-[4px] border border-[#d1d5db] bg-[#f9fafb] px-1.5 py-0.5 text-[10px] font-medium text-[#4b5563]">
                  {authMode === "vps-server" ? "Ubuntu VPS" : "লোকাল মোড"}
                </span>
              </div>
              <p className="text-[11px] text-[#4b5563] leading-tight truncate">
                {settings.shop_location}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-block num text-xs text-[#4b5563] border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] px-2 py-1">
              {todayDateKey()}
            </span>
            <button
              type="button"
              onClick={handleOpenNewJob}
              className="ledger-btn-primary py-1.5 px-2.5 sm:px-3 text-xs"
              id="header-new-job-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>নতুন জব</span>
            </button>
            <button
              type="button"
              onClick={() => signOutOwner()}
              className="ledger-btn-secondary p-1.5"
              title="লক / সাইন-আউট"
              aria-label="লক / সাইন-আউট"
            >
              <Lock className="w-3.5 h-3.5 text-[#4b5563]" />
            </button>
          </div>
        </div>

        {/* Clean Horizontal Underline Tab Bar */}
        <nav
          aria-label="প্রধান মেনু"
          className="border-t border-[#e5e7eb] bg-white overflow-x-auto ledger-scroll"
        >
          <div className="max-w-[1440px] mx-auto px-3 sm:px-5 flex items-center gap-1 sm:gap-2">
            {tabs.map((tab) => {
              const Icon = tab.Icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  id={`tab-${tab.id}`}
                  onClick={() => {
                    if (tab.id === "jobs") {
                      setRegisterStatusFilter("ALL");
                    }
                    setActiveTab(tab.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "border-[#0f766e] text-[#0f766e]"
                      : "border-transparent text-[#4b5563] hover:text-[#111827] hover:border-[#d1d5db]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && (
                    <span
                      className={`num rounded-[4px] px-1.5 py-0.2 text-[10px] font-bold ${
                        isActive
                          ? "bg-[#f0fdfa] text-[#0f766e] border border-[#99f6e4]"
                          : "bg-[#f3f4f6] text-[#4b5563] border border-[#d1d5db]"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content Workbench */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-5 py-4 no-print">
        {activeTab === "dashboard" && (
          <DashboardView
            onNavigate={handleNavigate}
            onNewJob={handleOpenNewJob}
            onOpenReceipt={setReceiptJob}
            onEditJob={handleEditJob}
          />
        )}

        {activeTab === "jobs" && (
          <RepairRegisterView
            key={registerStatusFilter}
            initialStatusFilter={registerStatusFilter}
            onNewJob={handleOpenNewJob}
            onEditJob={handleEditJob}
            onOpenReceipt={setReceiptJob}
            onCollectDue={setDueJob}
          />
        )}

        {activeTab === "b2b" && (
          <B2BLedgerView
            onEditJob={handleEditJob}
            onOpenReceipt={setReceiptJob}
            onCollectDue={setDueJob}
            onOpenStatement={(partner, monthLabel) =>
              setStatementTarget({ partner, monthLabel })
            }
          />
        )}

        {activeTab === "warranty" && (
          <WarrantyCheckerView
            onOpenReceipt={setReceiptJob}
            onEditJob={handleEditJob}
          />
        )}

        {activeTab === "inventory" && <InventoryView />}

        {activeTab === "cashbook" && <CashbookView />}

        {activeTab === "analytics" && (
          <AnalyticsView onOpenBalanceSheet={setBalanceSheetPeriod} />
        )}

        {activeTab === "budget" && <BudgetFundView />}

        {activeTab === "settings" && <SettingsBackupView />}
      </main>

      {/* Minimal Ledger Footer */}
      <footer className="border-t border-[#d1d5db] bg-white py-2.5 px-4 text-[11px] text-[#4b5563] no-print">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            {settings.shop_name} · {settings.shop_location}
          </span>
          <span className="num">
            {authMode === "vps-server"
              ? "Ubuntu VPS সার্ভার ডেটাবেজ সক্রিয়"
              : "লোকাল ব্রাউজার স্টোরেজ সক্রিয় (ব্যাকআপ নিতে ভুলবেন না)"}
          </span>
        </div>
      </footer>

      {/* Modals */}
      <JobFormModal
        open={jobModalOpen}
        editingJob={editingJob}
        onClose={() => {
          setJobModalOpen(false);
          setEditingJob(null);
        }}
      />

      <ReceiptModal job={receiptJob} onClose={() => setReceiptJob(null)} />

      <DuePaymentModal job={dueJob} onClose={() => setDueJob(null)} />

      <B2BStatementModal
        partner={statementTarget?.partner || null}
        monthLabel={statementTarget?.monthLabel || "ALL"}
        onClose={() => setStatementTarget(null)}
      />

      <BalanceSheetModal
        period={balanceSheetPeriod}
        onClose={() => setBalanceSheetPeriod(null)}
      />

      {/* Crisp Flat Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-[60] max-w-sm border rounded-[4px] px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2.5 no-print ${
            toast.kind === "error"
              ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
              : toast.kind === "info"
              ? "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]"
              : "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

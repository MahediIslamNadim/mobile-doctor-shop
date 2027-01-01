"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BellRing,
  BookOpenCheck,
  Calculator,
  ClipboardCheck,
  Database,
  Download,
  Keyboard,
  LayoutDashboard,
  Lock,
  Package,
  PieChart,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  WifiOff,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { AnalyticsPeriodFilter } from "@/lib/analytics";
import { B2BPartnerSummary, computeB2BLedger } from "@/lib/b2b";
import { computeFollowUpQueue } from "@/lib/followUpQueue";
import { todayDateKey } from "@/lib/format";
import { isLowStock } from "@/lib/inventory";
import { resolveShortcutAction } from "@/lib/shortcuts";
import { ActiveTab, DEFAULT_SHOP_MAP_URL, JobStatus, RepairJob } from "@/lib/types";
import { AnalyticsView } from "./AnalyticsView";
import { B2BLedgerView } from "./B2BLedgerView";
import { B2BStatementModal } from "./B2BStatementModal";
import { BalanceSheetModal } from "./BalanceSheetModal";
import { BudgetFundView } from "./BudgetFundView";
import { CashbookView } from "./CashbookView";
import { CustomerDirectoryModal } from "./CustomerDirectoryModal";
import { WarrantyLookupModal } from "./WarrantyLookupModal";
import { FollowUpQueueModal } from "./FollowUpQueueModal";
import { QcChecklistModal } from "./QcChecklistModal";
import { DailyClosingModal } from "./DailyClosingModal";
import { DashboardView } from "./DashboardView";
import { DuePaymentModal } from "./DuePaymentModal";
import { InventoryView } from "./InventoryView";
import { JobFormModal } from "./JobFormModal";
import { OwnerGate } from "./OwnerGate";
import { QuickSearchModal, ShortcutHelpModal } from "./QuickSearchModal";
import { QuoteEstimatorModal } from "./QuoteEstimatorModal";
import { ReceiptModal } from "./ReceiptModal";
import { RepairRegisterView } from "./RepairRegisterView";
import { SettingsBackupView } from "./SettingsBackupView";
import { ThemeToggle } from "./ThemeToggle";
import { UploadsStoragePanel } from "./UploadsStoragePanel";
import { WarrantyCheckerView } from "./WarrantyCheckerView";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function MobileDoctorApp() {
  const {
    hydrated,
    authMode,
    authStatus,
    previewLocked,
    signOutOwner,
    syncConflict,
    reloadFromServer,
    forceOverwriteServer,
    isOnline,
    pendingOfflineSync,
    retrySyncNow,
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
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [dailyClosingOpen, setDailyClosingOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [customerDirOpen, setCustomerDirOpen] = useState(false);
  const [warrantyOpen, setWarrantyOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [qcModalOpen, setQcModalOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Register PWA manifest link, offline Service Worker, and install prompt
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = "/manifest.json";
      document.head.appendChild(link);
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => setInstallPrompt(null);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      // ignore dismissed/cancelled prompt
    } finally {
      setInstallPrompt(null);
    }
  };

  // Global power-user keyboard shortcuts
  useEffect(() => {
    if (!hydrated || authStatus !== "authenticated" || previewLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase() || "";
      const isEditable =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);

      const action = resolveShortcutAction({
        key: e.key,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        isEditable,
      });

      if (!action) return;

      if (action.type === "open_quick_search") {
        e.preventDefault();
        setShortcutHelpOpen(false);
        setQuickSearchOpen(true);
      } else if (action.type === "open_new_job") {
        e.preventDefault();
        setQuickSearchOpen(false);
        setShortcutHelpOpen(false);
        setEditingJob(null);
        setJobModalOpen(true);
      } else if (action.type === "toggle_help") {
        e.preventDefault();
        setQuickSearchOpen(false);
        setShortcutHelpOpen((prev) => !prev);
      } else if (action.type === "close_overlay") {
        if (quickSearchOpen) setQuickSearchOpen(false);
        if (shortcutHelpOpen) setShortcutHelpOpen(false);
        if (dailyClosingOpen) setDailyClosingOpen(false);
        if (quoteOpen) setQuoteOpen(false);
        if (customerDirOpen) setCustomerDirOpen(false);
        if (warrantyOpen) setWarrantyOpen(false);
        if (followUpOpen) setFollowUpOpen(false);
        if (qcModalOpen) setQcModalOpen(false);
      } else if (action.type === "switch_tab") {
        e.preventDefault();
        if (action.tab === "jobs") setRegisterStatusFilter("ALL");
        setActiveTab(action.tab);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hydrated, authStatus, previewLocked, quickSearchOpen, shortcutHelpOpen, dailyClosingOpen, quoteOpen, customerDirOpen, warrantyOpen, followUpOpen, qcModalOpen]);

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
  const followUpCount = computeFollowUpQueue(jobs, {
    shop_name: settings.shop_name,
    shop_location: settings.shop_location,
    shop_phone: settings.shop_phone,
  }).totalCount;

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
              <a
                href={settings.shop_map_url || DEFAULT_SHOP_MAP_URL}
                target="_blank"
                rel="noopener noreferrer"
                title="Google Maps-এ দোকানের লোকেশন দেখুন"
                className="block text-[11px] text-[#4b5563] hover:text-[#0f766e] hover:underline leading-tight truncate"
              >
                {settings.shop_location}
              </a>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {installPrompt && (
              <button
                type="button"
                onClick={() => void handleInstallApp()}
                className="hidden md:inline-flex ledger-btn-secondary py-1.5 px-2 text-xs text-[#0f766e] border-[#99f6e4] bg-[#f0fdfa]"
                title="ডেস্কটপ/মোবাইল অ্যাপ হিসেবে ইনস্টল করুন"
                id="header-install-pwa-btn"
              >
                <Download className="w-3.5 h-3.5" />
                <span>অ্যাপ ইনস্টল</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setQcModalOpen(true)}
              className="hidden sm:inline-flex ledger-btn-secondary py-1.5 px-2 text-xs"
              title="ডিভাইস ইনটেক ও ডেলিভারি QC ইন্সপেকশন চেকলিস্ট"
              id="header-qc-btn"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              <span className="hidden xl:inline">QC চেক</span>
            </button>
            <button
              type="button"
              onClick={() => setFollowUpOpen(true)}
              className="hidden sm:inline-flex ledger-btn-secondary py-1.5 px-2 text-xs relative"
              title="কাস্টমার পিকআপ, অদাবীকৃত ডিভাইস ও ওয়ারেন্টি ফলো-আপ কিউ"
              id="header-followup-btn"
            >
              <BellRing className="w-3.5 h-3.5 text-[#0f766e]" />
              <span className="hidden xl:inline">ফলো-আপ</span>
              {followUpCount > 0 && (
                <span className="num ml-0.5 rounded-[3px] bg-[#0f766e] text-white px-1 py-0.2 text-[10px] font-bold leading-tight">
                  {followUpCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setWarrantyOpen(true)}
              className="hidden md:inline-flex ledger-btn-secondary py-1.5 px-2 text-xs"
              title="ওয়ারেন্টি ও সিল কোড ভেরিফায়ার"
              id="header-warranty-btn"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              <span className="hidden xl:inline">ওয়ারেন্টি</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomerDirOpen(true)}
              className="hidden md:inline-flex ledger-btn-secondary py-1.5 px-2 text-xs"
              title="কাস্টমার ডাইরেক্টরি ও রিপিট-কাস্টমার CRM"
              id="header-customers-btn"
            >
              <Users className="w-3.5 h-3.5 text-[#4b5563]" />
              <span className="hidden xl:inline">কাস্টমার</span>
            </button>
            <button
              type="button"
              onClick={() => setQuoteOpen(true)}
              className="hidden sm:inline-flex ledger-btn-secondary py-1.5 px-2 text-xs"
              title="কাস্টমার প্রাইস কোটেশন ও লাভ ক্যালকুলেটর"
              id="header-quote-btn"
            >
              <Calculator className="w-3.5 h-3.5 text-[#0f766e]" />
              <span className="hidden lg:inline">কোটেশন</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              className="ledger-btn-secondary py-1.5 px-2 text-xs"
              title="কুইক সার্চ (Ctrl+K বা /)"
              id="header-quick-search-btn"
            >
              <Search className="w-3.5 h-3.5 text-[#4b5563]" />
              <span className="hidden lg:inline">খুঁজুন</span>
              <span className="hidden md:inline font-mono text-[10px] text-[#6b7280] border border-[#d1d5db] rounded-[3px] px-1">
                Ctrl+K
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShortcutHelpOpen(true)}
              className="hidden sm:inline-flex ledger-btn-secondary p-1.5"
              title="কিবোর্ড শর্টকাট (?)"
              aria-label="কিবোর্ড শর্টকাট"
            >
              <Keyboard className="w-3.5 h-3.5 text-[#4b5563]" />
            </button>
            <span className="hidden xl:inline-block num text-xs text-[#4b5563] border border-[#e5e7eb] bg-[#f9fafb] rounded-[4px] px-2 py-1">
              {todayDateKey()}
            </span>
            <button
              type="button"
              onClick={handleOpenNewJob}
              className="ledger-btn-primary py-1.5 px-2.5 sm:px-3 text-xs"
              id="header-new-job-btn"
              title="নতুন জব (N)"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>নতুন জব</span>
            </button>
            <ThemeToggle id="header-theme-toggle-btn" />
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
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-5 py-4 no-print space-y-3">
        {/* Multi-Tab / Multi-Device Optimistic Concurrency Conflict Banner */}
        {syncConflict && (
          <div
            role="alert"
            id="sync-conflict-banner"
            className="border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                সিঙ্ক কনফ্লিক্ট: অন্য একটি ট্যাব বা ডিভাইস থেকে ইতিমধ্যে নতুন ডাটা সেভ হয়েছে। ভুল করে আগের ডাটা মুছে যাওয়া ঠেকাতে সেভ স্থগিত রাখা হয়েছে।
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void reloadFromServer()}
                className="inline-flex items-center gap-1 rounded-[4px] border border-[#0f766e] bg-[#0f766e] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#115e59] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                সার্ভার থেকে সর্বশেষ ডাটা লোড করুন
              </button>
              <button
                type="button"
                onClick={() => void forceOverwriteServer()}
                className="inline-flex items-center gap-1 rounded-[4px] border border-[#b91c1c] bg-white px-2.5 py-1 text-[11px] font-bold text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer"
              >
                লোকাল পরিবর্তন জোর করে সেভ করুন
              </button>
            </div>
          </div>
        )}

        {/* Offline & Pending Auto-Sync Resilience Banner */}
        {(!isOnline || pendingOfflineSync) && (
          <div
            role="alert"
            className={`border rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              !isOnline
                ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                : "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]"
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                {!isOnline
                  ? "আপনি এখন অফলাইনে আছেন — সব পরিবর্তন লোকালি সেভ হচ্ছে; নেট ফিরে এলে সার্ভারে অটো-সিঙ্ক হবে।"
                  : "অফলাইনে করা পরিবর্তন সার্ভারে সিঙ্ক হওয়ার অপেক্ষায় আছে।"}
              </span>
            </div>
            {isOnline && pendingOfflineSync && (
              <button
                type="button"
                onClick={() => void retrySyncNow()}
                className="inline-flex items-center gap-1 rounded-[4px] border border-[#0f766e] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0f766e] hover:bg-[#f0fdfa] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                এখনই সিঙ্ক করুন
              </button>
            )}
          </div>
        )}

        {activeTab === "dashboard" && (
          <DashboardView
            onNavigate={handleNavigate}
            onNewJob={handleOpenNewJob}
            onOpenReceipt={setReceiptJob}
            onEditJob={handleEditJob}
            onCollectDue={setDueJob}
            onOpenDailyClosing={() => setDailyClosingOpen(true)}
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

        {activeTab === "settings" && (
          <div className="space-y-4">
            <SettingsBackupView />
            <UploadsStoragePanel />
          </div>
        )}
      </main>

      {/* Minimal Ledger Footer */}
      <footer className="border-t border-[#d1d5db] bg-white py-2.5 px-4 text-[11px] text-[#4b5563] no-print">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            {settings.shop_name} ·{" "}
            <a
              href={settings.shop_map_url || DEFAULT_SHOP_MAP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#0f766e] hover:underline"
            >
              {settings.shop_location}
            </a>
          </span>
          <span className="num">
            {authMode === "vps-server"
              ? isOnline
                ? "Ubuntu VPS সার্ভার ডেটাবেজ সক্রিয় · শর্টকাট: ? / Ctrl+K"
                : "অফলাইন মোড (নেট ফিরলে অটো-সিঙ্ক)"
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

      <QuickSearchModal
        open={quickSearchOpen}
        onClose={() => setQuickSearchOpen(false)}
        onSelectJob={handleEditJob}
        onOpenReceipt={setReceiptJob}
        onNavigateTab={handleNavigate}
      />

      <ShortcutHelpModal
        open={shortcutHelpOpen}
        onClose={() => setShortcutHelpOpen(false)}
      />

      <DailyClosingModal
        open={dailyClosingOpen}
        onClose={() => setDailyClosingOpen(false)}
      />

      <QuoteEstimatorModal
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
      />

      <CustomerDirectoryModal
        open={customerDirOpen}
        onClose={() => setCustomerDirOpen(false)}
        onEditJob={handleEditJob}
        onOpenReceipt={setReceiptJob}
      />

      <WarrantyLookupModal
        open={warrantyOpen}
        onClose={() => setWarrantyOpen(false)}
        onEditJob={handleEditJob}
        onOpenReceipt={setReceiptJob}
      />

      <FollowUpQueueModal
        open={followUpOpen}
        onClose={() => setFollowUpOpen(false)}
        onEditJob={handleEditJob}
        onOpenReceipt={setReceiptJob}
      />

      <QcChecklistModal
        open={qcModalOpen}
        onClose={() => setQcModalOpen(false)}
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

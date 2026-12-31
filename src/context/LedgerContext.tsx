"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { computeJobFinancials, isBudgetRulesValid } from "@/lib/calculations";
import { adjustPartStock, deductPartStock } from "@/lib/inventory";
import { todayDateKey } from "@/lib/format";
import { createDefaultSettings, createSeedDataset } from "@/lib/seed";
import {
  CashTransaction,
  DEFAULT_WARRANTY_CONDITION,
  InventoryPart,
  JobEvent,
  PartCategory,
  JobStatus,
  LedgerBackupPayload,
  RepairJob,
  ShopSettings,
  TransactionCategory,
  TransactionType,
  WarrantyDays,
} from "@/lib/types";
import {
  buildLedgerSaveHeaders,
  classifyLedgerSaveResponse,
  LedgerSaveResponseBody,
} from "@/lib/syncConflict";
import { computeWarrantyExpiresAt } from "@/lib/warranty";

const STORAGE_KEY = "mobile_doctor_ledger_v1";
const PENDING_SYNC_KEY = "mobile_doctor_pending_sync_v1";

export type AuthMode = "vps-server" | "local-preview";
export type AuthStatus =
  | "loading"
  | "authenticated"
  | "signed_out"
  | "unauthorized";

export interface JobInput {
  customer_name: string;
  customer_phone: string;
  customer_type: "Retail" | "B2B";
  device_model: string;
  problem: string;
  imei?: string;
  seal_code?: string;
  device_color_mark?: string;
  photo_url?: string;
  status: JobStatus;
  service_charge: number;
  parts_cost: number;
  paid_amount: number;
  warranty_days: WarrantyDays;
  warranty_condition?: string;
  notes?: string;
  delivered_at?: string | null;
  recordPartsExpense?: boolean;
  used_part_id?: string | null;
  used_part_qty?: number;
}

export interface InventoryPartInput {
  part_name: string;
  category: PartCategory;
  model_compatibility: string;
  qty_in_stock: number;
  unit_buy_price: number;
  low_stock_threshold: number;
  notes?: string;
  recordPurchaseExpense?: boolean;
}

export interface TransactionInput {
  date: string;
  type: TransactionType;
  category: TransactionCategory;
  amount: number;
  linked_job_id?: string | null;
  description: string;
}

interface StoredState {
  jobs: RepairJob[];
  job_events: Record<string, JobEvent[]>;
  transactions: CashTransaction[];
  inventory_parts: InventoryPart[];
  settings: ShopSettings;
}

interface LedgerContextValue {
  hydrated: boolean;
  authMode: AuthMode;
  authStatus: AuthStatus;
  authError: string | null;
  ownerEmailHint: string;
  ownerEmailConfigured: boolean;
  userEmail: string | null;
  userName: string | null;
  previewLocked: boolean;
  setPreviewLocked: (locked: boolean) => void;
  signInWithPassword: (password: string) => Promise<boolean>;
  passwordConfigured: boolean;
  signOutOwner: () => Promise<void>;
  syncStatus: "local" | "synced" | "syncing" | "conflict" | "error";
  syncConflict: boolean;
  syncConflictServerTime: string | null;
  isOnline: boolean;
  pendingOfflineSync: boolean;
  retrySyncNow: () => Promise<boolean>;
  reloadFromServer: () => Promise<void>;
  forceOverwriteServer: () => Promise<boolean>;
  toast: { message: string; kind: "success" | "error" | "info" } | null;
  dismissToast: () => void;
  showToast: (message: string, kind?: "success" | "error" | "info") => void;

  jobs: RepairJob[];
  jobEvents: Record<string, JobEvent[]>;
  transactions: CashTransaction[];
  inventoryParts: InventoryPart[];
  settings: ShopSettings;

  createJob: (input: JobInput) => Promise<RepairJob>;
  updateJob: (id: string, input: JobInput) => Promise<RepairJob | null>;
  updateJobStatus: (id: string, newStatus: JobStatus, note?: string) => Promise<void>;
  deliverAndPayFull: (id: string) => Promise<void>;
  recordJobPayment: (id: string, amount: number, note?: string) => Promise<void>;
  deleteJob: (id: string) => Promise<void>;

  createTransaction: (input: TransactionInput) => Promise<CashTransaction>;
  deleteTransaction: (id: string) => Promise<void>;

  createInventoryPart: (input: InventoryPartInput) => Promise<InventoryPart>;
  updateInventoryPart: (id: string, input: InventoryPartInput) => Promise<InventoryPart | null>;
  adjustInventoryStock: (id: string, delta: number, recordPurchaseExpense?: boolean) => Promise<void>;
  deleteInventoryPart: (id: string) => Promise<void>;

  updateSettings: (next: Partial<ShopSettings>) => Promise<{ ok: boolean; error?: string }>;
  restoreBackup: (payload: LedgerBackupPayload) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

function makeEventId(): string {
  return `EV-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
}

function loadLocalState(): StoredState {
  if (typeof window === "undefined") {
    return createSeedDataset();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDataset();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    if (!Array.isArray(parsed.jobs) || !Array.isArray(parsed.transactions)) {
      const seed = createSeedDataset();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return {
      jobs: parsed.jobs,
      job_events: parsed.job_events && typeof parsed.job_events === "object" ? parsed.job_events : {},
      transactions: parsed.transactions,
      inventory_parts: Array.isArray(parsed.inventory_parts) ? parsed.inventory_parts : [],
      settings: {
        ...createDefaultSettings(),
        ...(parsed.settings || {}),
        rules: {
          ...createDefaultSettings().rules,
          ...(parsed.settings?.rules || {}),
        },
      },
    };
  } catch {
    return createSeedDataset();
  }
}

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [authMode, setAuthMode] = useState<AuthMode>("vps-server");
  const [authStatus, setAuthStatus] = useState<AuthStatus>("loading");
  const [authError, setAuthError] = useState<string | null>(null);
  const [passwordConfigured, setPasswordConfigured] = useState(false);
  const [previewLocked, setPreviewLocked] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    "local" | "synced" | "syncing" | "conflict" | "error"
  >("syncing");
  const [syncConflict, setSyncConflict] = useState<boolean>(false);
  const [syncConflictServerTime, setSyncConflictServerTime] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingOfflineSync, setPendingOfflineSync] = useState<boolean>(false);
  const lastSyncedUpdatedAtRef = useRef<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    kind: "success" | "error" | "info";
  } | null>(null);

  const [state, setState] = useState<StoredState>(() => ({
    jobs: [],
    job_events: {},
    transactions: [],
    inventory_parts: [],
    settings: createDefaultSettings(),
  }));

  const stateRef = useRef(state);
  stateRef.current = state;

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, kind: "success" | "error" | "info" = "success") => {
      setToast({ message, kind });
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 3200);
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);

  const fetchServerLedger = useCallback(async () => {
    setSyncStatus("syncing");
    try {
      const res = await fetch("/api/ledger", { cache: "no-store" });
      if (res.status === 401) {
        setAuthStatus("signed_out");
        return;
      }
      if (!res.ok) throw new Error("Load failed");
      const data = (await res.json()) as Partial<StoredState> & { updated_at?: string };
      const defaults = createDefaultSettings();
      const hydratedState: StoredState = {
        jobs: Array.isArray(data.jobs) ? data.jobs : [],
        job_events:
          data.job_events && typeof data.job_events === "object"
            ? data.job_events
            : {},
        transactions: Array.isArray(data.transactions) ? data.transactions : [],
        inventory_parts: Array.isArray(data.inventory_parts) ? data.inventory_parts : [],
        settings: {
          ...defaults,
          ...(data.settings || {}),
          rules: {
            ...defaults.rules,
            ...(data.settings?.rules || {}),
          },
        },
      };
      lastSyncedUpdatedAtRef.current =
        typeof data.updated_at === "string" ? data.updated_at : null;
      setSyncConflict(false);
      setSyncConflictServerTime(null);
      stateRef.current = hydratedState;
      setState(hydratedState);
      setSyncStatus("synced");
      setHydrated(true);
    } catch {
      const local = loadLocalState();
      stateRef.current = local;
      setState(local);
      setAuthMode("local-preview");
      setSyncStatus("local");
      setHydrated(true);
    }
  }, []);

  const markPendingSync = useCallback((pending: boolean) => {
    setPendingOfflineSync(pending);
    try {
      if (pending) {
        window.localStorage.setItem(PENDING_SYNC_KEY, "1");
      } else {
        window.localStorage.removeItem(PENDING_SYNC_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const persistState = useCallback(
    async (next: StoredState, options?: { force?: boolean }): Promise<boolean> => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore local cache errors
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        markPendingSync(true);
        setSyncStatus("error");
        return false;
      }
      setSyncStatus("syncing");
      try {
        const res = await fetch("/api/ledger", {
          method: "PUT",
          headers: buildLedgerSaveHeaders(
            lastSyncedUpdatedAtRef.current,
            Boolean(options?.force)
          ),
          body: JSON.stringify(next),
        });
        let body: LedgerSaveResponseBody | null = null;
        try {
          body = (await res.json()) as LedgerSaveResponseBody;
        } catch {
          body = null;
        }
        const outcome = classifyLedgerSaveResponse(res.status, body);
        if (outcome.kind === "unauthorized") {
          setAuthStatus("signed_out");
          setSyncStatus("error");
          return false;
        }
        if (outcome.kind === "conflict") {
          setSyncConflict(true);
          setSyncConflictServerTime(outcome.serverUpdatedAt);
          markPendingSync(true);
          setSyncStatus("conflict");
          showToast(outcome.message, "error");
          return false;
        }
        if (outcome.kind === "error") {
          markPendingSync(true);
          setSyncStatus("error");
          return false;
        }
        if (outcome.updatedAt) {
          lastSyncedUpdatedAtRef.current = outcome.updatedAt;
        }
        setSyncConflict(false);
        setSyncConflictServerTime(null);
        markPendingSync(false);
        setSyncStatus("synced");
        return true;
      } catch {
        markPendingSync(true);
        setSyncStatus("error");
        return false;
      }
    },
    [markPendingSync, showToast]
  );

  const reloadFromServer = useCallback(async (): Promise<void> => {
    markPendingSync(false);
    await fetchServerLedger();
    showToast("সার্ভার থেকে সর্বশেষ ডাটা লোড করা হয়েছে");
  }, [fetchServerLedger, markPendingSync, showToast]);

  const forceOverwriteServer = useCallback(async (): Promise<boolean> => {
    const ok = await persistState(stateRef.current, { force: true });
    if (ok) {
      showToast("লোকাল পরিবর্তন সফলভাবে সার্ভারে সেভ হয়েছে");
    } else {
      showToast("সার্ভারে সেভ করা যায়নি — ইন্টারনেট যাচাই করুন", "error");
    }
    return ok;
  }, [persistState, showToast]);

  const retrySyncNow = useCallback(async (): Promise<boolean> => {
    const ok = await persistState(stateRef.current);
    if (ok) {
      showToast("অফলাইন পরিবর্তন সফলভাবে সার্ভারে সিঙ্ক হয়েছে");
    } else {
      showToast("সার্ভারে সিঙ্ক করা যায়নি — ইন্টারনেট যাচাই করুন", "error");
    }
    return ok;
  }, [persistState, showToast]);

  // Monitor browser online/offline transitions & auto-sync pending offline edits
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    try {
      if (window.localStorage.getItem(PENDING_SYNC_KEY) === "1") {
        setPendingOfflineSync(true);
      }
    } catch {
      // ignore
    }

    const handleOffline = () => {
      setIsOnline(false);
      showToast("অফলাইন মোড সক্রিয় — কাজ লোকালি সেভ হবে", "info");
    };

    const handleOnline = () => {
      setIsOnline(true);
      const hasPending = (() => {
        try {
          return window.localStorage.getItem(PENDING_SYNC_KEY) === "1";
        } catch {
          return false;
        }
      })();
      if (hasPending) {
        void persistState(stateRef.current).then((ok) => {
          if (ok) {
            showToast("ইন্টারনেট ফিরে এসেছে — অফলাইন পরিবর্তন সার্ভারে অটো-সিঙ্ক হয়েছে");
          }
        });
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [persistState, showToast]);

  // Check VPS session on mount
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then(
        async (data: {
          authenticated?: boolean;
          passwordConfigured?: boolean;
        }) => {
          if (!active) return;
          setAuthMode("vps-server");
          setPasswordConfigured(Boolean(data.passwordConfigured));
          if (data.authenticated) {
            setAuthStatus("authenticated");
            await fetchServerLedger();
          } else {
            setAuthStatus("signed_out");
            setHydrated(true);
          }
        }
      )
      .catch(() => {
        if (!active) return;
        const local = loadLocalState();
        stateRef.current = local;
        setState(local);
        setAuthMode("local-preview");
        setAuthStatus("authenticated");
        setSyncStatus("local");
        setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, [fetchServerLedger]);

  const signInWithPassword = useCallback(
    async (password: string): Promise<boolean> => {
      setAuthError(null);
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setAuthError(data.error || "ভুল পাসওয়ার্ড। আবার চেষ্টা করুন।");
          return false;
        }
        setAuthStatus("authenticated");
        setPreviewLocked(false);
        await fetchServerLedger();
        showToast("সফলভাবে লগইন হয়েছে");
        return true;
      } catch {
        setAuthError("সার্ভারের সাথে সংযোগ করা যায়নি।");
        return false;
      }
    },
    [fetchServerLedger, showToast]
  );

  const signOutOwner = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    if (passwordConfigured) {
      setAuthStatus("signed_out");
    } else {
      setPreviewLocked(true);
    }
  }, [passwordConfigured]);

  const applyState = useCallback(
    (next: StoredState): StoredState => {
      stateRef.current = next;
      setState(next);
      void persistState(next);
      return next;
    },
    [persistState]
  );

  const appendJobEvent = useCallback(
    async (
      prevEvents: Record<string, JobEvent[]>,
      jobId: string,
      event: Omit<JobEvent, "id" | "job_id" | "created_at">
    ): Promise<Record<string, JobEvent[]>> => {
      const fullEvent: JobEvent = {
        ...event,
        id: makeEventId(),
        job_id: jobId,
        created_at: new Date().toISOString(),
      };
      const next = {
        ...prevEvents,
        [jobId]: [...(prevEvents[jobId] || []), fullEvent],
      };
      return next;
    },
    []
  );

  const createJob = useCallback(
    async (input: JobInput): Promise<RepairJob> => {
      const cur = stateRef.current;
      const jobNum = cur.settings.next_job_number || 1001;
      const id = `MD-${jobNum}`;
      const nowIso = new Date().toISOString();
      const deliveredAt =
        input.status === "Delivered" ? input.delivered_at || nowIso : null;
      const fin = computeJobFinancials(
        input.service_charge,
        input.parts_cost,
        input.paid_amount
      );
      const sealCode = (input.seal_code || "").trim() || id;

      const job: RepairJob = {
        id,
        created_at: nowIso,
        delivered_at: deliveredAt,
        customer_name: input.customer_name.trim(),
        customer_phone: input.customer_phone.trim(),
        customer_type: input.customer_type,
        device_model: input.device_model.trim(),
        problem: input.problem.trim(),
        imei: (input.imei || "").trim(),
        seal_code: sealCode,
        device_color_mark: (input.device_color_mark || "").trim(),
        photo_url: (input.photo_url || "").trim(),
        status: input.status,
        ...fin,
        warranty_days: input.warranty_days,
        warranty_expires_at: computeWarrantyExpiresAt(
          deliveredAt,
          input.warranty_days
        ),
        warranty_condition:
          (input.warranty_condition || "").trim() ||
          cur.settings.default_warranty_condition ||
          DEFAULT_WARRANTY_CONDITION,
        notes: (input.notes || "").trim(),
        used_part_id: input.used_part_id || null,
        used_part_qty: input.used_part_id ? Math.max(1, Math.round(input.used_part_qty || 1)) : 0,
      };

      let nextTxNum = cur.settings.next_tx_number || 2001;
      const newTxs: CashTransaction[] = [];

      if (job.paid_amount > 0) {
        newTxs.push({
          id: `TX-${nextTxNum++}`,
          date: todayDateKey(),
          type: "income",
          category: "repair",
          amount: job.paid_amount,
          linked_job_id: job.id,
          description: `জব ${job.id} পেমেন্ট — ${job.customer_name} (${job.device_model})`,
        });
      }

      if (input.recordPartsExpense !== false && job.parts_cost > 0) {
        newTxs.push({
          id: `TX-${nextTxNum++}`,
          date: todayDateKey(),
          type: "expense",
          category: "parts",
          amount: job.parts_cost,
          linked_job_id: job.id,
          description: `জব ${job.id} পার্টস — ${job.device_model} (${job.problem})`,
        });
      }

      const nextSettings: ShopSettings = {
        ...cur.settings,
        next_job_number: jobNum + 1,
        next_tx_number: nextTxNum,
      };

      let nextInventory = cur.inventory_parts;
      let usedPartLabel = "";
      if (job.used_part_id && (job.used_part_qty || 0) > 0) {
        const matched = cur.inventory_parts.find((p) => p.id === job.used_part_id);
        if (matched) {
          nextInventory = deductPartStock(
            cur.inventory_parts,
            job.used_part_id,
            job.used_part_qty || 1,
            nowIso
          );
          usedPartLabel = `, স্টক পার্টস: ${matched.part_name} ×${job.used_part_qty || 1}`;
        }
      }

      const nextEvents = await appendJobEvent(cur.job_events, job.id, {
        type: "created",
        to_status: job.status,
        amount: job.paid_amount > 0 ? job.paid_amount : undefined,
        note: `জব গ্রহণ (Seal Code: ${job.seal_code}${
          job.imei ? "" : ", IMEI অনুপস্থিত"
        }${usedPartLabel})`,
      });

      const nextState: StoredState = {
        jobs: [job, ...cur.jobs],
        job_events: nextEvents,
        transactions: [...newTxs, ...cur.transactions],
        inventory_parts: nextInventory,
        settings: nextSettings,
      };
      applyState(nextState);

      showToast(`নতুন জব ${job.id} সংরক্ষিত হয়েছে (Seal: ${job.seal_code})`);
      return job;
    },
    [appendJobEvent, applyState, showToast]
  );

  const updateJob = useCallback(
    async (id: string, input: JobInput): Promise<RepairJob | null> => {
      const cur = stateRef.current;
      const existing = cur.jobs.find((j) => j.id === id);
      if (!existing) return null;

      const nowIso = new Date().toISOString();
      let deliveredAt = existing.delivered_at;
      if (input.status === "Delivered" && !deliveredAt) {
        deliveredAt = input.delivered_at || nowIso;
      } else if (input.delivered_at) {
        deliveredAt = input.delivered_at;
      }

      const fin = computeJobFinancials(
        input.service_charge,
        input.parts_cost,
        input.paid_amount
      );
      const sealCode = (input.seal_code || "").trim() || existing.id;

      const updated: RepairJob = {
        ...existing,
        customer_name: input.customer_name.trim(),
        customer_phone: input.customer_phone.trim(),
        customer_type: input.customer_type,
        device_model: input.device_model.trim(),
        problem: input.problem.trim(),
        imei: (input.imei || "").trim(),
        seal_code: sealCode,
        device_color_mark: (input.device_color_mark || "").trim(),
        photo_url: (input.photo_url || "").trim(),
        status: input.status,
        delivered_at: deliveredAt,
        ...fin,
        warranty_days: input.warranty_days,
        warranty_expires_at: computeWarrantyExpiresAt(
          deliveredAt,
          input.warranty_days
        ),
        warranty_condition:
          (input.warranty_condition || "").trim() ||
          DEFAULT_WARRANTY_CONDITION,
        notes: (input.notes || "").trim(),
      };

      let nextTxNum = cur.settings.next_tx_number || 2001;
      const newTxs: CashTransaction[] = [];
      const paidDelta = updated.paid_amount - existing.paid_amount;
      if (paidDelta > 0) {
        newTxs.push({
          id: `TX-${nextTxNum++}`,
          date: todayDateKey(),
          type: "income",
          category: "repair",
          amount: paidDelta,
          linked_job_id: updated.id,
          description: `জব ${updated.id} অতিরিক্ত পেমেন্ট — ${updated.customer_name}`,
        });
      }

      const partsDelta = updated.parts_cost - existing.parts_cost;
      if (input.recordPartsExpense && partsDelta > 0) {
        newTxs.push({
          id: `TX-${nextTxNum++}`,
          date: todayDateKey(),
          type: "expense",
          category: "parts",
          amount: partsDelta,
          linked_job_id: updated.id,
          description: `জব ${updated.id} অতিরিক্ত পার্টস খরচ — ${updated.device_model}`,
        });
      }

      const nextSettings: ShopSettings = {
        ...cur.settings,
        next_tx_number: nextTxNum,
      };

      const nextEvents = await appendJobEvent(cur.job_events, id, {
        type: existing.status !== updated.status ? "status_change" : "edit",
        from_status: existing.status,
        to_status: updated.status,
        amount: paidDelta > 0 ? paidDelta : undefined,
        note:
          existing.status !== updated.status
            ? `তথ্য ও স্ট্যাটাস আপডেট: ${existing.status} → ${updated.status}`
            : "জব তথ্য আপডেট করা হয়েছে",
      });

      const nextState: StoredState = {
        jobs: cur.jobs.map((j) => (j.id === id ? updated : j)),
        job_events: nextEvents,
        transactions: [...newTxs, ...cur.transactions],
        inventory_parts: cur.inventory_parts,
        settings: nextSettings,
      };
      applyState(nextState);

      showToast(`জব ${updated.id} আপডেট হয়েছে`);
      return updated;
    },
    [appendJobEvent, applyState, showToast]
  );

  const updateJobStatus = useCallback(
    async (id: string, newStatus: JobStatus, note?: string) => {
      const cur = stateRef.current;
      const existing = cur.jobs.find((j) => j.id === id);
      if (!existing || existing.status === newStatus) return;

      const deliveredAt =
        newStatus === "Delivered"
          ? existing.delivered_at || new Date().toISOString()
          : existing.delivered_at;

      const updated: RepairJob = {
        ...existing,
        status: newStatus,
        delivered_at: deliveredAt,
        warranty_expires_at: computeWarrantyExpiresAt(
          deliveredAt,
          existing.warranty_days
        ),
      };

      const isWarrantyReturn = newStatus === "Returned";
      const nextEvents = await appendJobEvent(cur.job_events, id, {
        type: isWarrantyReturn ? "warranty_claim" : "status_change",
        from_status: existing.status,
        to_status: newStatus,
        note:
          note ||
          (newStatus === "Delivered" && !existing.delivered_at
            ? `ডেলিভারি সম্পন্ন — ওয়ারেন্টি কাউন্টডাউন শুরু (${updated.warranty_days} দিন)`
            : `স্ট্যাটাস পরিবর্তন: ${existing.status} → ${newStatus}`),
      });

      const nextState: StoredState = {
        ...cur,
        jobs: cur.jobs.map((j) => (j.id === id ? updated : j)),
        job_events: nextEvents,
      };
      applyState(nextState);

      showToast(
        newStatus === "Delivered"
          ? `${id} ডেলিভার্ড — ওয়ারেন্টি তারিখ লক হয়েছে`
          : `${id} স্ট্যাটাস: ${newStatus}`
      );
    },
    [appendJobEvent, applyState, showToast]
  );

  const deliverAndPayFull = useCallback(
    async (id: string) => {
      const cur = stateRef.current;
      const existing = cur.jobs.find((j) => j.id === id);
      if (!existing) return;

      const due = Math.max(0, existing.service_charge - existing.paid_amount);
      const deliveredAt = existing.delivered_at || new Date().toISOString();
      const updated: RepairJob = {
        ...existing,
        status: "Delivered",
        delivered_at: deliveredAt,
        paid_amount: Math.max(existing.paid_amount, existing.service_charge),
        due_amount: 0,
        warranty_expires_at: computeWarrantyExpiresAt(
          deliveredAt,
          existing.warranty_days
        ),
      };

      let nextTxNum = cur.settings.next_tx_number || 2001;
      const newTxs: CashTransaction[] = [];
      if (due > 0) {
        newTxs.push({
          id: `TX-${nextTxNum++}`,
          date: todayDateKey(),
          type: "income",
          category: "repair",
          amount: due,
          linked_job_id: existing.id,
          description: `জব ${existing.id} চূড়ান্ত ডেলিভারি ও বাকি পরিশোধ — ${existing.customer_name}`,
        });
      }

      const nextSettings: ShopSettings = {
        ...cur.settings,
        next_tx_number: nextTxNum,
      };

      const nextEvents = await appendJobEvent(cur.job_events, id, {
        type: "status_change",
        from_status: existing.status,
        to_status: "Delivered",
        amount: due > 0 ? due : undefined,
        note:
          due > 0
            ? `ডেলিভারি সম্পন্ন ও বাকি ৳${due} আদায় — ওয়ারেন্টি শুরু`
            : "ডেলিভারি সম্পন্ন (আগেই পূর্ণ পরিশোধিত) — ওয়ারেন্টি শুরু",
      });

      applyState({
        jobs: cur.jobs.map((j) => (j.id === id ? updated : j)),
        job_events: nextEvents,
        transactions: [...newTxs, ...cur.transactions],
        inventory_parts: cur.inventory_parts,
        settings: nextSettings,
      });

      showToast(
        due > 0
          ? `${id} ডেলিভার্ড ও ৳${due.toLocaleString("en-IN")} ক্যাশবুকে যোগ হয়েছে`
          : `${id} ডেলিভার্ড (পূর্ণ পরিশোধিত)`
      );
    },
    [appendJobEvent, applyState, showToast]
  );

  const recordJobPayment = useCallback(
    async (id: string, amount: number, note?: string) => {
      if (!Number.isFinite(amount) || amount <= 0) return;
      const cur = stateRef.current;
      const existing = cur.jobs.find((j) => j.id === id);
      if (!existing) return;

      const paidAmount = existing.paid_amount + amount;
      const dueAmount = Math.max(0, existing.service_charge - paidAmount);
      const updated: RepairJob = {
        ...existing,
        paid_amount: paidAmount,
        due_amount: dueAmount,
      };

      const nextTxNum = (cur.settings.next_tx_number || 2001) + 1;
      const tx: CashTransaction = {
        id: `TX-${cur.settings.next_tx_number || 2001}`,
        date: todayDateKey(),
        type: "income",
        category: "repair",
        amount,
        linked_job_id: existing.id,
        description:
          note?.trim() ||
          `জব ${existing.id} বাকি জমা — ${existing.customer_name} (${existing.device_model})`,
      };
      const nextSettings: ShopSettings = {
        ...cur.settings,
        next_tx_number: nextTxNum,
      };

      const nextEvents = await appendJobEvent(cur.job_events, id, {
        type: "payment",
        amount,
        note: note?.trim() || `বাকি পেমেন্ট জমা: ৳${amount}`,
      });

      applyState({
        jobs: cur.jobs.map((j) => (j.id === id ? updated : j)),
        job_events: nextEvents,
        transactions: [tx, ...cur.transactions],
        inventory_parts: cur.inventory_parts,
        settings: nextSettings,
      });

      showToast(`${id}: ৳${amount.toLocaleString("en-IN")} জমা রেকর্ড হয়েছে`);
    },
    [appendJobEvent, applyState, showToast]
  );

  const deleteJob = useCallback(
    async (id: string) => {
      const cur = stateRef.current;
      const nextEvents = { ...cur.job_events };
      delete nextEvents[id];

      applyState({
        ...cur,
        jobs: cur.jobs.filter((j) => j.id !== id),
        job_events: nextEvents,
      });

      showToast(`জব ${id} মুছে ফেলা হয়েছে`, "info");
    },
    [applyState, showToast]
  );

  const createTransaction = useCallback(
    async (input: TransactionInput): Promise<CashTransaction> => {
      const cur = stateRef.current;
      const txNum = cur.settings.next_tx_number || 2001;
      const tx: CashTransaction = {
        id: `TX-${txNum}`,
        date: input.date || todayDateKey(),
        type: input.type,
        category: input.category,
        amount: Math.max(0, Number(input.amount) || 0),
        linked_job_id: input.linked_job_id || null,
        description: input.description.trim(),
      };
      const nextSettings: ShopSettings = {
        ...cur.settings,
        next_tx_number: txNum + 1,
      };

      applyState({
        ...cur,
        transactions: [tx, ...cur.transactions].sort(
          (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
        ),
        settings: nextSettings,
      });

      showToast(`ক্যাশবুক এন্ট্রি ${tx.id} যোগ হয়েছে`);
      return tx;
    },
    [applyState, showToast]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const cur = stateRef.current;
      applyState({
        ...cur,
        transactions: cur.transactions.filter((t) => t.id !== id),
      });
      showToast(`এন্ট্রি ${id} মুছে ফেলা হয়েছে`, "info");
    },
    [applyState, showToast]
  );

  const createInventoryPart = useCallback(
    async (input: InventoryPartInput): Promise<InventoryPart> => {
      const cur = stateRef.current;
      const partNum = cur.settings.next_part_number || 101;
      const id = `PT-${partNum}`;
      const qty = Math.max(0, Math.round(Number(input.qty_in_stock) || 0));
      const price = Math.max(0, Number(input.unit_buy_price) || 0);
      const threshold = Math.max(
        0,
        Math.round(Number(input.low_stock_threshold) || 0)
      );
      const part: InventoryPart = {
        id,
        part_name: input.part_name.trim(),
        category: input.category,
        model_compatibility: input.model_compatibility.trim(),
        qty_in_stock: qty,
        unit_buy_price: price,
        low_stock_threshold: threshold,
        updated_at: new Date().toISOString(),
        notes: (input.notes || "").trim(),
      };

      let nextTxNum = cur.settings.next_tx_number || 2001;
      const newTxs: CashTransaction[] = [];
      if (input.recordPurchaseExpense && qty > 0 && price > 0) {
        newTxs.push({
          id: `TX-${nextTxNum++}`,
          date: todayDateKey(),
          type: "expense",
          category: "parts",
          amount: qty * price,
          linked_job_id: null,
          description: `স্টক ক্রয় ${part.id} — ${part.part_name} (${qty}টি × ৳${price})`,
        });
      }

      applyState({
        ...cur,
        inventory_parts: [part, ...cur.inventory_parts],
        transactions: [...newTxs, ...cur.transactions],
        settings: {
          ...cur.settings,
          next_part_number: partNum + 1,
          next_tx_number: nextTxNum,
        },
      });
      showToast(`নতুন পার্টস ${part.id} স্টকে যোগ হয়েছে`);
      return part;
    },
    [applyState, showToast]
  );

  const updateInventoryPart = useCallback(
    async (
      id: string,
      input: InventoryPartInput
    ): Promise<InventoryPart | null> => {
      const cur = stateRef.current;
      const existing = cur.inventory_parts.find((p) => p.id === id);
      if (!existing) return null;
      const updated: InventoryPart = {
        ...existing,
        part_name: input.part_name.trim(),
        category: input.category,
        model_compatibility: input.model_compatibility.trim(),
        qty_in_stock: Math.max(0, Math.round(Number(input.qty_in_stock) || 0)),
        unit_buy_price: Math.max(0, Number(input.unit_buy_price) || 0),
        low_stock_threshold: Math.max(
          0,
          Math.round(Number(input.low_stock_threshold) || 0)
        ),
        updated_at: new Date().toISOString(),
        notes: (input.notes || "").trim(),
      };
      applyState({
        ...cur,
        inventory_parts: cur.inventory_parts.map((p) =>
          p.id === id ? updated : p
        ),
      });
      showToast(`পার্টস ${updated.id} আপডেট হয়েছে`);
      return updated;
    },
    [applyState, showToast]
  );

  const adjustInventoryStock = useCallback(
    async (id: string, delta: number, recordPurchaseExpense = false) => {
      const cur = stateRef.current;
      const existing = cur.inventory_parts.find((p) => p.id === id);
      if (!existing || !Number.isFinite(delta) || delta === 0) return;
      const nextParts = adjustPartStock(cur.inventory_parts, id, delta);

      let nextTxNum = cur.settings.next_tx_number || 2001;
      const newTxs: CashTransaction[] = [];
      if (recordPurchaseExpense && delta > 0 && existing.unit_buy_price > 0) {
        newTxs.push({
          id: `TX-${nextTxNum++}`,
          date: todayDateKey(),
          type: "expense",
          category: "parts",
          amount: Math.round(delta) * existing.unit_buy_price,
          linked_job_id: null,
          description: `স্টক রিস্টক ${existing.id} — ${existing.part_name} (+${Math.round(delta)}টি)`,
        });
      }

      applyState({
        ...cur,
        inventory_parts: nextParts,
        transactions: [...newTxs, ...cur.transactions],
        settings: {
          ...cur.settings,
          next_tx_number: nextTxNum,
        },
      });
      showToast(
        `${existing.part_name}: স্টক ${delta > 0 ? `+${delta}` : delta} আপডেট হয়েছে`,
        "info"
      );
    },
    [applyState, showToast]
  );

  const deleteInventoryPart = useCallback(
    async (id: string) => {
      const cur = stateRef.current;
      applyState({
        ...cur,
        inventory_parts: cur.inventory_parts.filter((p) => p.id !== id),
      });
      showToast(`পার্টস ${id} স্টক থেকে মুছে ফেলা হয়েছে`, "info");
    },
    [applyState, showToast]
  );

  const updateSettings = useCallback(
    async (
      next: Partial<ShopSettings>
    ): Promise<{ ok: boolean; error?: string }> => {
      const cur = stateRef.current;
      const merged: ShopSettings = {
        ...cur.settings,
        ...next,
        rules: next.rules ? { ...next.rules } : cur.settings.rules,
      };

      const check = isBudgetRulesValid(merged.rules);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      applyState({
        ...cur,
        settings: merged,
      });

      showToast("সেটিংস ও বাজেট নিয়ম সংরক্ষিত হয়েছে");
      return { ok: true };
    },
    [applyState, showToast]
  );

  const restoreBackup = useCallback(
    async (payload: LedgerBackupPayload) => {
      const sortedJobs = [...payload.jobs].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      );
      const sortedTx = [...payload.transactions].sort(
        (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
      );

      applyState({
        jobs: sortedJobs,
        job_events: payload.job_events || {},
        transactions: sortedTx,
        inventory_parts: Array.isArray(payload.inventory_parts)
          ? payload.inventory_parts
          : [],
        settings: payload.settings,
      });

      showToast(
        `ব্যাকআপ রিস্টোর সম্পন্ন: ${sortedJobs.length}টি জব, ${sortedTx.length}টি লেনদেন`
      );
    },
    [applyState, showToast]
  );

  const resetDemoData = useCallback(async () => {
    const seed = createSeedDataset();
    applyState(seed);
    showToast("ডেমো ডাটা রিসেট করা হয়েছে", "info");
  }, [applyState, showToast]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      hydrated,
      authMode,
      authStatus,
      authError,
      ownerEmailHint: "",
      ownerEmailConfigured: passwordConfigured,
      userEmail: "Owner (VPS)",
      userName: "Mobile Doctor Owner",
      previewLocked,
      setPreviewLocked,
      signInWithPassword,
      passwordConfigured,
      signOutOwner,
      syncStatus,
      syncConflict,
      syncConflictServerTime,
      isOnline,
      pendingOfflineSync,
      retrySyncNow,
      reloadFromServer,
      forceOverwriteServer,
      toast,
      dismissToast,
      showToast,
      jobs: state.jobs,
      jobEvents: state.job_events,
      transactions: state.transactions,
      inventoryParts: state.inventory_parts,
      settings: state.settings,
      createJob,
      updateJob,
      updateJobStatus,
      deliverAndPayFull,
      recordJobPayment,
      deleteJob,
      createTransaction,
      deleteTransaction,
      createInventoryPart,
      updateInventoryPart,
      adjustInventoryStock,
      deleteInventoryPart,
      updateSettings,
      restoreBackup,
      resetDemoData,
    }),
    [
      hydrated,
      authMode,
      authStatus,
      authError,
      passwordConfigured,
      previewLocked,
      signInWithPassword,
      signOutOwner,
      syncStatus,
      syncConflict,
      syncConflictServerTime,
      isOnline,
      pendingOfflineSync,
      retrySyncNow,
      reloadFromServer,
      forceOverwriteServer,
      toast,
      dismissToast,
      showToast,
      state,
      createJob,
      updateJob,
      updateJobStatus,
      deliverAndPayFull,
      recordJobPayment,
      deleteJob,
      createTransaction,
      deleteTransaction,
      createInventoryPart,
      updateInventoryPart,
      adjustInventoryStock,
      deleteInventoryPart,
      updateSettings,
      restoreBackup,
      resetDemoData,
    ]
  );

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  );
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error("useLedger must be used inside LedgerProvider");
  }
  return ctx;
}

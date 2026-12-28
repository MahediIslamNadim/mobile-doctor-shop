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
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { getFirebaseClient, isFirebaseConfigured } from "@/lib/firebase";
import { computeJobFinancials, isBudgetRulesValid } from "@/lib/calculations";
import { todayDateKey } from "@/lib/format";
import { createDefaultSettings, createSeedDataset } from "@/lib/seed";
import {
  CashTransaction,
  DEFAULT_WARRANTY_CONDITION,
  JobEvent,
  JobStatus,
  LedgerBackupPayload,
  RepairJob,
  ShopSettings,
  TransactionCategory,
  TransactionType,
  WarrantyDays,
} from "@/lib/types";
import { computeWarrantyExpiresAt } from "@/lib/warranty";

const STORAGE_KEY = "mobile_doctor_ledger_v1";

export type AuthMode = "local-preview" | "firebase";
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
  signInWithGoogle: () => Promise<void>;
  signOutOwner: () => Promise<void>;
  syncStatus: "local" | "synced" | "syncing" | "error";
  toast: { message: string; kind: "success" | "error" | "info" } | null;
  dismissToast: () => void;
  showToast: (message: string, kind?: "success" | "error" | "info") => void;

  jobs: RepairJob[];
  jobEvents: Record<string, JobEvent[]>;
  transactions: CashTransaction[];
  settings: ShopSettings;

  createJob: (input: JobInput) => Promise<RepairJob>;
  updateJob: (id: string, input: JobInput) => Promise<RepairJob | null>;
  updateJobStatus: (id: string, newStatus: JobStatus, note?: string) => Promise<void>;
  deliverAndPayFull: (id: string) => Promise<void>;
  recordJobPayment: (id: string, amount: number, note?: string) => Promise<void>;
  deleteJob: (id: string) => Promise<void>;

  createTransaction: (input: TransactionInput) => Promise<CashTransaction>;
  deleteTransaction: (id: string) => Promise<void>;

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
  const firebaseReady = isFirebaseConfigured();
  const [hydrated, setHydrated] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>(
    firebaseReady ? "firebase" : "local-preview"
  );
  const [authStatus, setAuthStatus] = useState<AuthStatus>(
    firebaseReady ? "loading" : "authenticated"
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [ownerEmailHint, setOwnerEmailHint] = useState("");
  const [ownerEmailConfigured, setOwnerEmailConfigured] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [previewLocked, setPreviewLocked] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"local" | "synced" | "syncing" | "error">(
    firebaseReady ? "syncing" : "local"
  );

  const [jobs, setJobs] = useState<RepairJob[]>([]);
  const [jobEvents, setJobEvents] = useState<Record<string, JobEvent[]>>({});
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(createDefaultSettings());

  const [toast, setToast] = useState<{
    message: string;
    kind: "success" | "error" | "info";
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, kind: "success" | "error" | "info" = "success") => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ message, kind });
      toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  // Persist local state whenever in local-preview mode
  const persistLocal = useCallback(
    (next: StoredState) => {
      if (authMode !== "local-preview" || typeof window === "undefined") return;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    },
    [authMode]
  );

  // Check server auth config on mount
  useEffect(() => {
    let active = true;
    fetch("/api/auth/config", { cache: "no-store" })
      .then((res) => res.json())
      .then((cfg: { mode?: AuthMode; ownerEmailHint?: string; ownerEmailConfigured?: boolean }) => {
        if (!active) return;
        setOwnerEmailHint(cfg.ownerEmailHint || "");
        setOwnerEmailConfigured(Boolean(cfg.ownerEmailConfigured));
        if (cfg.mode === "firebase" && firebaseReady) {
          setAuthMode("firebase");
        } else {
          setAuthMode("local-preview");
        }
      })
      .catch(() => {
        if (!active) return;
        setAuthMode(firebaseReady ? "firebase" : "local-preview");
      });
    return () => {
      active = false;
    };
  }, [firebaseReady]);

  // Hydrate local-preview mode immediately
  useEffect(() => {
    if (authMode !== "local-preview") return;
    const local = loadLocalState();
    setJobs(local.jobs);
    setJobEvents(local.job_events);
    setTransactions(local.transactions);
    setSettings(local.settings);
    setAuthStatus("authenticated");
    setSyncStatus("local");
    setHydrated(true);
  }, [authMode]);

  // Firebase Auth listener when configured
  useEffect(() => {
    if (authMode !== "firebase") return;
    const client = getFirebaseClient();
    if (!client) {
      setAuthMode("local-preview");
      return;
    }

    const unsub = onAuthStateChanged(client.auth, async (user: User | null) => {
      if (!user) {
        setUserEmail(null);
        setUserName(null);
        setAuthStatus("signed_out");
        setHydrated(true);
        return;
      }

      try {
        const idToken = await user.getIdToken();
        const res = await fetch("/api/auth/verify-owner", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });
        const data = (await res.json()) as {
          authorized?: boolean;
          error?: string;
          email?: string;
          displayName?: string;
        };

        if (res.ok && data.authorized) {
          setUserEmail(data.email || user.email);
          setUserName(data.displayName || user.displayName);
          setAuthError(null);
          setAuthStatus("authenticated");
        } else {
          setUserEmail(user.email);
          setUserName(user.displayName);
          setAuthError(
            data.error || "শুধুমাত্র দোকানের মালিক (OWNER_EMAIL) প্রবেশ করতে পারবেন।"
          );
          setAuthStatus("unauthorized");
          setHydrated(true);
        }
      } catch {
        setAuthError("মালিকানা যাচাই করতে সমস্যা হয়েছে।");
        setAuthStatus("unauthorized");
        setHydrated(true);
      }
    });

    return () => unsub();
  }, [authMode]);

  // Firestore real-time subscriptions once authenticated in Firebase mode
  useEffect(() => {
    if (authMode !== "firebase" || authStatus !== "authenticated") return;
    const client = getFirebaseClient();
    if (!client) return;

    setSyncStatus("syncing");
    const unsubJobs = onSnapshot(
      collection(client.db, "jobs"),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as RepairJob)
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        setJobs(list);
        setSyncStatus("synced");
        setHydrated(true);
      },
      () => {
        setSyncStatus("error");
        setHydrated(true);
      }
    );

    const unsubTx = onSnapshot(
      collection(client.db, "transactions"),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CashTransaction)
          .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
        setTransactions(list);
      },
      () => setSyncStatus("error")
    );

    const unsubSettings = onSnapshot(
      doc(client.db, "settings", "budget"),
      (snap) => {
        if (snap.exists()) {
          setSettings({
            ...createDefaultSettings(),
            ...(snap.data() as Partial<ShopSettings>),
          });
        }
      },
      () => setSyncStatus("error")
    );

    return () => {
      unsubJobs();
      unsubTx();
      unsubSettings();
    };
  }, [authMode, authStatus]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    if (authMode !== "firebase") {
      setPreviewLocked(false);
      showToast("লোকাল প্রিভিউ মোডে আনলক করা হয়েছে", "info");
      return;
    }
    const client = getFirebaseClient();
    if (!client) return;
    try {
      await signInWithPopup(client.auth, client.googleProvider);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Google Sign-In সম্পন্ন হয়নি।";
      setAuthError(message);
    }
  }, [authMode, showToast]);

  const signOutOwner = useCallback(async () => {
    if (authMode !== "firebase") {
      setPreviewLocked(true);
      return;
    }
    const client = getFirebaseClient();
    if (!client) return;
    await firebaseSignOut(client.auth);
    setAuthStatus("signed_out");
    setJobs([]);
    setTransactions([]);
  }, [authMode]);

  // Helper to commit a snapshot across local or Firestore
  const writeFirestoreDoc = useCallback(
    async (colPath: string, docId: string, data: unknown) => {
      if (authMode !== "firebase") return;
      const client = getFirebaseClient();
      if (!client) return;
      await setDoc(doc(client.db, colPath, docId), data as Record<string, unknown>);
    },
    [authMode]
  );

  const deleteFirestoreDoc = useCallback(
    async (colPath: string, docId: string) => {
      if (authMode !== "firebase") return;
      const client = getFirebaseClient();
      if (!client) return;
      await deleteDoc(doc(client.db, colPath, docId));
    },
    [authMode]
  );

  // Use ref for latest state inside rapid sequential callbacks
  const stateRef = useRef<StoredState>({ jobs, job_events: jobEvents, transactions, settings });
  useEffect(() => {
    stateRef.current = { jobs, job_events: jobEvents, transactions, settings };
  }, [jobs, jobEvents, transactions, settings]);

  const applyState = useCallback(
    (next: StoredState) => {
      stateRef.current = next;
      setJobs(next.jobs);
      setJobEvents(next.job_events);
      setTransactions(next.transactions);
      setSettings(next.settings);
      persistLocal(next);
    },
    [persistLocal]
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
      if (authMode === "firebase") {
        const client = getFirebaseClient();
        if (client) {
          await setDoc(
            doc(client.db, "jobs", jobId, "events", fullEvent.id),
            fullEvent
          );
        }
      }
      return next;
    },
    [authMode]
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

      const nextEvents = await appendJobEvent(cur.job_events, job.id, {
        type: "created",
        to_status: job.status,
        amount: job.paid_amount > 0 ? job.paid_amount : undefined,
        note: `জব গ্রহণ (Seal Code: ${job.seal_code}${
          job.imei ? "" : ", IMEI অনুপস্থিত"
        })`,
      });

      const nextState: StoredState = {
        jobs: [job, ...cur.jobs],
        job_events: nextEvents,
        transactions: [...newTxs, ...cur.transactions],
        settings: nextSettings,
      };
      applyState(nextState);

      if (authMode === "firebase") {
        await writeFirestoreDoc("jobs", job.id, job);
        for (const tx of newTxs) {
          await writeFirestoreDoc("transactions", tx.id, tx);
        }
        await writeFirestoreDoc("settings", "budget", nextSettings);
      }

      showToast(`নতুন জব ${job.id} সংরক্ষিত হয়েছে (Seal: ${job.seal_code})`);
      return job;
    },
    [appendJobEvent, applyState, authMode, showToast, writeFirestoreDoc]
  );

  const updateJob = useCallback(
    async (id: string, input: JobInput): Promise<RepairJob | null> => {
      const cur = stateRef.current;
      const existing = cur.jobs.find((j) => j.id === id);
      if (!existing) return null;

      const nowIso = new Date().toISOString();
      // Lock delivered_at strictly when status transitions to Delivered (or keep existing if already locked)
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

      // Sync cashbook delta for paid_amount if it increased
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

      // Sync parts cost delta when checkbox checked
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
        settings: nextSettings,
      };
      applyState(nextState);

      if (authMode === "firebase") {
        await writeFirestoreDoc("jobs", updated.id, updated);
        for (const tx of newTxs) {
          await writeFirestoreDoc("transactions", tx.id, tx);
        }
        if (newTxs.length > 0) {
          await writeFirestoreDoc("settings", "budget", nextSettings);
        }
      }

      showToast(`জব ${updated.id} আপডেট হয়েছে`);
      return updated;
    },
    [appendJobEvent, applyState, authMode, showToast, writeFirestoreDoc]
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

      if (authMode === "firebase") {
        await writeFirestoreDoc("jobs", updated.id, updated);
      }

      showToast(
        newStatus === "Delivered"
          ? `${id} ডেলিভার্ড — ওয়ারেন্টি তারিখ লক হয়েছে`
          : `${id} স্ট্যাটাস: ${newStatus}`
      );
    },
    [appendJobEvent, applyState, authMode, showToast, writeFirestoreDoc]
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
        settings: nextSettings,
      });

      if (authMode === "firebase") {
        await writeFirestoreDoc("jobs", updated.id, updated);
        for (const tx of newTxs) {
          await writeFirestoreDoc("transactions", tx.id, tx);
        }
        await writeFirestoreDoc("settings", "budget", nextSettings);
      }

      showToast(
        due > 0
          ? `${id} ডেলিভার্ড ও ৳${due.toLocaleString("en-IN")} ক্যাশবুকে যোগ হয়েছে`
          : `${id} ডেলিভার্ড (পূর্ণ পরিশোধিত)`
      );
    },
    [appendJobEvent, applyState, authMode, showToast, writeFirestoreDoc]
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
        settings: nextSettings,
      });

      if (authMode === "firebase") {
        await writeFirestoreDoc("jobs", updated.id, updated);
        await writeFirestoreDoc("transactions", tx.id, tx);
        await writeFirestoreDoc("settings", "budget", nextSettings);
      }

      showToast(`${id}: ৳${amount.toLocaleString("en-IN")} জমা রেকর্ড হয়েছে`);
    },
    [appendJobEvent, applyState, authMode, showToast, writeFirestoreDoc]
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

      if (authMode === "firebase") {
        await deleteFirestoreDoc("jobs", id);
      }

      showToast(`জব ${id} মুছে ফেলা হয়েছে`, "info");
    },
    [applyState, authMode, deleteFirestoreDoc, showToast]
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

      if (authMode === "firebase") {
        await writeFirestoreDoc("transactions", tx.id, tx);
        await writeFirestoreDoc("settings", "budget", nextSettings);
      }

      showToast(`ক্যাশবুক এন্ট্রি ${tx.id} যোগ হয়েছে`);
      return tx;
    },
    [applyState, authMode, showToast, writeFirestoreDoc]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const cur = stateRef.current;
      applyState({
        ...cur,
        transactions: cur.transactions.filter((t) => t.id !== id),
      });
      if (authMode === "firebase") {
        await deleteFirestoreDoc("transactions", id);
      }
      showToast(`এন্ট্রি ${id} মুছে ফেলা হয়েছে`, "info");
    },
    [applyState, authMode, deleteFirestoreDoc, showToast]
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

      if (authMode === "firebase") {
        await writeFirestoreDoc("settings", "budget", merged);
      }

      showToast("সেটিংস ও বাজেট নিয়ম সংরক্ষিত হয়েছে");
      return { ok: true };
    },
    [applyState, authMode, showToast, writeFirestoreDoc]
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
        settings: payload.settings,
      });

      if (authMode === "firebase") {
        const client = getFirebaseClient();
        if (client) {
          // Clear existing docs and batch write restored dataset
          const existingJobs = await getDocs(collection(client.db, "jobs"));
          const existingTxs = await getDocs(collection(client.db, "transactions"));
          const delBatch = writeBatch(client.db);
          existingJobs.forEach((d) => delBatch.delete(d.ref));
          existingTxs.forEach((d) => delBatch.delete(d.ref));
          await delBatch.commit();

          for (const j of sortedJobs) {
            await setDoc(doc(client.db, "jobs", j.id), j);
          }
          for (const t of sortedTx) {
            await setDoc(doc(client.db, "transactions", t.id), t);
          }
          await setDoc(doc(client.db, "settings", "budget"), payload.settings);
        }
      }

      showToast(
        `ব্যাকআপ রিস্টোর সম্পন্ন: ${sortedJobs.length}টি জব, ${sortedTx.length}টি লেনদেন`
      );
    },
    [applyState, authMode, showToast]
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
      ownerEmailHint,
      ownerEmailConfigured,
      userEmail,
      userName,
      previewLocked,
      setPreviewLocked,
      signInWithGoogle,
      signOutOwner,
      syncStatus,
      toast,
      dismissToast,
      showToast,
      jobs,
      jobEvents,
      transactions,
      settings,
      createJob,
      updateJob,
      updateJobStatus,
      deliverAndPayFull,
      recordJobPayment,
      deleteJob,
      createTransaction,
      deleteTransaction,
      updateSettings,
      restoreBackup,
      resetDemoData,
    }),
    [
      hydrated,
      authMode,
      authStatus,
      authError,
      ownerEmailHint,
      ownerEmailConfigured,
      userEmail,
      userName,
      previewLocked,
      signInWithGoogle,
      signOutOwner,
      syncStatus,
      toast,
      dismissToast,
      showToast,
      jobs,
      jobEvents,
      transactions,
      settings,
      createJob,
      updateJob,
      updateJobStatus,
      deliverAndPayFull,
      recordJobPayment,
      deleteJob,
      createTransaction,
      deleteTransaction,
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

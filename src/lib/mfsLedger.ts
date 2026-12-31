export type MfsChannel = "bKash" | "Nagad" | "Rocket" | "Bank";

export type MfsEntryType =
  | "customer_in"
  | "supplier_out"
  | "cash_out"
  | "deposit";

export interface MfsEntry {
  id: string;
  date: string; // YYYY-MM-DD
  channel: MfsChannel;
  type: MfsEntryType;
  amount: number;
  fee: number;
  reference?: string;
  note?: string;
}

export interface MfsEntryInput {
  date: string;
  channel: MfsChannel;
  type: MfsEntryType;
  amount: number;
  fee?: number;
  reference?: string;
  note?: string;
}

export interface MfsChannelBalance {
  channel: MfsChannel;
  inflow: number;
  outflow: number;
  fees: number;
  balance: number;
  txCount: number;
}

export interface MfsLedgerSummary {
  totalDigitalBalance: number;
  totalInflow: number;
  totalOutflow: number;
  totalFees: number;
  entryCount: number;
  byChannel: MfsChannelBalance[];
}

export const MFS_LEDGER_STORAGE_KEY = "mobile_doctor_mfs_ledger_v1";

export const MFS_CHANNELS: MfsChannel[] = ["bKash", "Nagad", "Rocket", "Bank"];

export const MFS_ENTRY_TYPE_LABELS: Record<MfsEntryType, string> = {
  customer_in: "কাস্টমার পেমেন্ট (+)",
  deposit: "ক্যাশ-ইন / ডিপোজিট (+)",
  supplier_out: "সাপ্লায়ার পেমেন্ট (−)",
  cash_out: "ক্যাশ-আউট / উত্তোলন (−)",
};

export function isInflowType(type: MfsEntryType): boolean {
  return type === "customer_in" || type === "deposit";
}

export function loadMfsEntries(): MfsEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MFS_LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MfsEntry =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.channel === "string" &&
        typeof item.type === "string" &&
        typeof item.amount === "number"
    );
  } catch {
    return [];
  }
}

export function saveMfsEntries(entries: MfsEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MFS_LEDGER_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function createMfsEntry(
  entries: MfsEntry[],
  input: MfsEntryInput
): MfsEntry[] {
  const next: MfsEntry = {
    id: `MFS-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 5)
      .toUpperCase()}`,
    date: input.date,
    channel: input.channel,
    type: input.type,
    amount: Math.max(0, Math.round(Number(input.amount) || 0)),
    fee: Math.max(0, Math.round(Number(input.fee) || 0)),
    reference: input.reference?.trim() || undefined,
    note: input.note?.trim() || undefined,
  };
  return [next, ...entries];
}

export function deleteMfsEntry(entries: MfsEntry[], id: string): MfsEntry[] {
  return entries.filter((e) => e.id !== id);
}

export function computeMfsSummary(entries: MfsEntry[]): MfsLedgerSummary {
  const buckets: Record<MfsChannel, MfsChannelBalance> = {
    bKash: {
      channel: "bKash",
      inflow: 0,
      outflow: 0,
      fees: 0,
      balance: 0,
      txCount: 0,
    },
    Nagad: {
      channel: "Nagad",
      inflow: 0,
      outflow: 0,
      fees: 0,
      balance: 0,
      txCount: 0,
    },
    Rocket: {
      channel: "Rocket",
      inflow: 0,
      outflow: 0,
      fees: 0,
      balance: 0,
      txCount: 0,
    },
    Bank: {
      channel: "Bank",
      inflow: 0,
      outflow: 0,
      fees: 0,
      balance: 0,
      txCount: 0,
    },
  };

  let totalInflow = 0;
  let totalOutflow = 0;
  let totalFees = 0;

  for (const e of entries) {
    const bucket = buckets[e.channel];
    if (!bucket) continue;
    const amt = Math.max(0, Number(e.amount) || 0);
    const fee = Math.max(0, Number(e.fee) || 0);

    bucket.txCount += 1;
    bucket.fees += fee;
    totalFees += fee;

    if (isInflowType(e.type)) {
      bucket.inflow += amt;
      bucket.balance += amt - fee;
      totalInflow += amt;
    } else {
      bucket.outflow += amt;
      bucket.balance -= amt + fee;
      totalOutflow += amt;
    }
  }

  const byChannel = MFS_CHANNELS.map((ch) => buckets[ch]);
  const totalDigitalBalance = byChannel.reduce(
    (sum, item) => sum + item.balance,
    0
  );

  return {
    totalDigitalBalance,
    totalInflow,
    totalOutflow,
    totalFees,
    entryCount: entries.length,
    byChannel,
  };
}

export function filterMfsEntries(
  entries: MfsEntry[],
  opts: {
    channel?: MfsChannel | "ALL";
    type?: MfsEntryType | "ALL";
    query?: string;
  }
): MfsEntry[] {
  const ch = opts.channel ?? "ALL";
  const ty = opts.type ?? "ALL";
  const q = (opts.query ?? "").trim().toLowerCase();

  return entries.filter((e) => {
    if (ch !== "ALL" && e.channel !== ch) return false;
    if (ty !== "ALL" && e.type !== ty) return false;
    if (!q) return true;
    return (
      e.channel.toLowerCase().includes(q) ||
      (e.reference ?? "").toLowerCase().includes(q) ||
      (e.note ?? "").toLowerCase().includes(q) ||
      e.date.includes(q)
    );
  });
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildMfsLedgerCsv(entries: MfsEntry[]): string {
  const headers = [
    "Date",
    "Channel",
    "Type",
    "Amount (BDT)",
    "Fee (BDT)",
    "Reference / TrxID",
    "Note",
  ];

  const rows = entries.map((e) =>
    [
      e.date,
      e.channel,
      MFS_ENTRY_TYPE_LABELS[e.type],
      e.amount,
      e.fee,
      e.reference ?? "",
      e.note ?? "",
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
}

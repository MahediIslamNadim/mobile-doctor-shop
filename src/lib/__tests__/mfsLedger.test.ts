import { describe, expect, it } from "vitest";
import {
  buildMfsLedgerCsv,
  computeMfsSummary,
  createMfsEntry,
  deleteMfsEntry,
  filterMfsEntries,
  MfsEntry,
} from "../mfsLedger";

describe("mfsLedger digital wallet reconciliation engine", () => {
  it("computes per-channel and grand balances accurately with MFS fee deductions", () => {
    let entries: MfsEntry[] = [];
    entries = createMfsEntry(entries, {
      date: "2026-12-30",
      channel: "bKash",
      type: "customer_in",
      amount: 5000,
      fee: 0,
      reference: "MD-104",
      note: "Display repair payment",
    });
    entries = createMfsEntry(entries, {
      date: "2026-12-31",
      channel: "bKash",
      type: "cash_out",
      amount: 2000,
      fee: 37,
      reference: "TRX881",
    });
    entries = createMfsEntry(entries, {
      date: "2026-12-31",
      channel: "Nagad",
      type: "customer_in",
      amount: 3200,
      fee: 0,
    });
    entries = createMfsEntry(entries, {
      date: "2026-12-31",
      channel: "Nagad",
      type: "supplier_out",
      amount: 1500,
      fee: 15,
      note: "Motalib display parts",
    });

    const summary = computeMfsSummary(entries);
    expect(summary.entryCount).toBe(4);
    expect(summary.totalInflow).toBe(8200);
    expect(summary.totalOutflow).toBe(3500);
    expect(summary.totalFees).toBe(52);
    // bKash: 5000 - 2000 - 37 = 2963; Nagad: 3200 - 1500 - 15 = 1685; Total = 4648
    expect(summary.totalDigitalBalance).toBe(4648);

    const bkash = summary.byChannel.find((c) => c.channel === "bKash");
    const nagad = summary.byChannel.find((c) => c.channel === "Nagad");
    expect(bkash?.balance).toBe(2963);
    expect(nagad?.balance).toBe(1685);
  });

  it("filters entries by channel, type, and search query and deletes cleanly", () => {
    let entries: MfsEntry[] = [];
    entries = createMfsEntry(entries, {
      date: "2026-12-31",
      channel: "Rocket",
      type: "deposit",
      amount: 4000,
      fee: 0,
      reference: "RKT-99",
    });
    entries = createMfsEntry(entries, {
      date: "2026-12-31",
      channel: "Bank",
      type: "supplier_out",
      amount: 12000,
      fee: 0,
      note: "IC supplier transfer",
    });

    expect(filterMfsEntries(entries, { channel: "Rocket" })).toHaveLength(1);
    expect(filterMfsEntries(entries, { type: "supplier_out" })).toHaveLength(1);
    expect(filterMfsEntries(entries, { query: "rkt-99" })).toHaveLength(1);

    entries = deleteMfsEntry(entries, entries[0].id);
    expect(entries).toHaveLength(1);
  });

  it("handles empty ledger gracefully", () => {
    const summary = computeMfsSummary([]);
    expect(summary.totalDigitalBalance).toBe(0);
    expect(summary.byChannel).toHaveLength(4);
  });

  it("exports UTF-8 BOM CSV with MFS fields", () => {
    const entries = createMfsEntry([], {
      date: "2026-12-31",
      channel: "bKash",
      type: "customer_in",
      amount: 1800,
      fee: 0,
      reference: "TRX-123",
      note: "Redmi Note 11, Display",
    });
    const csv = buildMfsLedgerCsv(entries);
    expect(csv.startsWith("\uFEFFDate,Channel,Type,Amount (BDT),")).toBe(true);
    expect(csv).toContain('2026-12-31,bKash,কাস্টমার পেমেন্ট (+),1800,0,TRX-123,"Redmi Note 11, Display"');
  });
});

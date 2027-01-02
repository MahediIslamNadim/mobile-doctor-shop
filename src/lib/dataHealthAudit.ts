import { extractAsciiDigits } from "./textNormalize";
import type { CashTransaction, InventoryPart, RepairJob } from "@/lib/types";

export type DataAuditSeverity = "critical" | "warning" | "info";
export type DataAuditDomain = "jobs" | "cashbook" | "inventory";
export type DataHealthGrade = "EXCELLENT" | "GOOD" | "NEEDS_ATTENTION";

export interface DataHealthIssue {
  id: string;
  severity: DataAuditSeverity;
  domain: DataAuditDomain;
  recordId: string;
  titleBn: string;
  detailBn: string;
}

export interface DataHealthReport {
  score: number;
  grade: DataHealthGrade;
  totalCheckedRecords: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  issues: DataHealthIssue[];
}

const SEVERITY_RANK: Record<DataAuditSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

function countDigits(phone: string): number {
  return extractAsciiDigits(phone).length;
}

export function runDataHealthAudit(
  jobs: RepairJob[],
  transactions: CashTransaction[],
  inventoryParts: InventoryPart[]
): DataHealthReport {
  const issues: DataHealthIssue[] = [];
  const seenJobIds = new Set<string>();

  for (const job of jobs) {
    const id = job.id || "(অজানা আইডি)";
    if (seenJobIds.has(id)) {
      issues.push({
        id: `dup-job-${id}-${issues.length}`,
        severity: "critical",
        domain: "jobs",
        recordId: id,
        titleBn: "ডুপ্লিকেট জব আইডি",
        detailBn: `${id} আইডিটি একাধিক রিপেয়ার জবে পাওয়া গেছে।`,
      });
    } else {
      seenJobIds.add(id);
    }

    const serviceCharge = Number(job.service_charge) || 0;
    const paidAmount = Number(job.paid_amount) || 0;
    const dueAmount = Number(job.due_amount) || 0;
    const partsCost = Number(job.parts_cost) || 0;
    const expectedDue = Math.max(0, serviceCharge - paidAmount);

    if (paidAmount > serviceCharge && serviceCharge >= 0) {
      issues.push({
        id: `overpaid-${id}`,
        severity: "critical",
        domain: "jobs",
        recordId: id,
        titleBn: "বিলের চেয়ে বেশি জমা (Overpaid)",
        detailBn: `${job.customer_name || id}: বিল ৳${serviceCharge}, কিন্তু জমা ৳${paidAmount}।`,
      });
    } else if (Math.abs(dueAmount - expectedDue) > 1) {
      issues.push({
        id: `due-mismatch-${id}`,
        severity: "critical",
        domain: "jobs",
        recordId: id,
        titleBn: "বাকি হিসাব অসামঞ্জস্যপূর্ণ",
        detailBn: `${id}: সংরক্ষিত বাকি ৳${dueAmount}, কিন্তু সঠিক হিসাব ৳${expectedDue}।`,
      });
    }

    if (job.status !== "Returned" && serviceCharge > 0 && partsCost > serviceCharge) {
      issues.push({
        id: `loss-job-${id}`,
        severity: "warning",
        domain: "jobs",
        recordId: id,
        titleBn: "লোকসানি রিপেয়ার জব (Parts > Bill)",
        detailBn: `${id} (${job.device_model}): পার্টস খরচ ৳${partsCost}, সার্ভিস চার্জ ৳${serviceCharge}।`,
      });
    }

    if (job.status === "Delivered" && !job.delivered_at) {
      issues.push({
        id: `missing-delivery-date-${id}`,
        severity: "warning",
        domain: "jobs",
        recordId: id,
        titleBn: "ডেলিভারি তারিখ অনুপস্থিত",
        detailBn: `${id} ডেলিভার্ড অবস্থায় আছে, কিন্তু delivered_at তারিখ নেই।`,
      });
    }

    if (job.warranty_days > 0 && !(job.seal_code || "").trim()) {
      issues.push({
        id: `missing-seal-${id}`,
        severity: "warning",
        domain: "jobs",
        recordId: id,
        titleBn: "ওয়ারেন্টি জবে সিল কোড নেই",
        detailBn: `${id} (${job.warranty_days} দিন ওয়ারেন্টি)-এ Seal Code ফাঁকা রয়েছে।`,
      });
    }

    if (job.status !== "Returned" && countDigits(job.customer_phone) < 11) {
      issues.push({
        id: `short-phone-${id}`,
        severity: "info",
        domain: "jobs",
        recordId: id,
        titleBn: "অসম্পূর্ণ কাস্টমার ফোন নম্বর",
        detailBn: `${id} (${job.customer_name || "অজানা"}): ১১ সংখ্যার মোবাইল নম্বর না থাকায় WhatsApp পাঠানো যাবে না।`,
      });
    }
  }

  for (const tx of transactions) {
    const id = tx.id || "(অজানা TX)";
    const amount = Number(tx.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      issues.push({
        id: `invalid-tx-amount-${id}`,
        severity: "warning",
        domain: "cashbook",
        recordId: id,
        titleBn: "শূন্য বা অবৈধ ক্যাশবুক এন্ট্রি",
        detailBn: `${id}: টাকার পরিমাণ ৳${Number.isFinite(amount) ? amount : 0} — এন্ট্রিটি যাচাই করুন।`,
      });
    }
    if (!(tx.date || "").trim()) {
      issues.push({
        id: `missing-tx-date-${id}`,
        severity: "warning",
        domain: "cashbook",
        recordId: id,
        titleBn: "ক্যাশবুক এন্ট্রিতে তারিখ নেই",
        detailBn: `${id} লেনদেনটিতে কোনো তারিখ সংরক্ষিত নেই।`,
      });
    }
  }

  for (const part of inventoryParts) {
    const id = part.id || part.part_name;
    if ((Number(part.qty_in_stock) || 0) < 0) {
      issues.push({
        id: `neg-stock-${id}`,
        severity: "critical",
        domain: "inventory",
        recordId: part.part_name,
        titleBn: "নেগেটিভ স্টক সংখ্যা",
        detailBn: `${part.part_name}: স্টক ${part.qty_in_stock}টি দেখাচ্ছে।`,
      });
    }
    if ((Number(part.unit_buy_price) || 0) <= 0) {
      issues.push({
        id: `zero-buy-price-${id}`,
        severity: "warning",
        domain: "inventory",
        recordId: part.part_name,
        titleBn: "পার্টসের ক্রয়মূল্য শূন্য",
        detailBn: `${part.part_name}: ক্রয়মূল্য না থাকায় স্টক ভ্যালুয়েশন সঠিক হবে না।`,
      });
    }
  }

  issues.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

  const criticalCount = issues.filter((i) => i.severity === "critical").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  const infoCount = issues.filter((i) => i.severity === "info").length;

  const rawScore = 100 - criticalCount * 12 - warningCount * 5 - infoCount * 1;
  const score = Math.max(0, Math.min(100, rawScore));
  const grade: DataHealthGrade =
    score >= 90 ? "EXCELLENT" : score >= 70 ? "GOOD" : "NEEDS_ATTENTION";

  return {
    score,
    grade,
    totalCheckedRecords: jobs.length + transactions.length + inventoryParts.length,
    criticalCount,
    warningCount,
    infoCount,
    issues,
  };
}

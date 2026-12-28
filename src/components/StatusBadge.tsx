"use client";

import React from "react";
import { CustomerType, JobStatus } from "@/lib/types";
import { WarrantyEvaluation } from "@/lib/warranty";

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const styles: Record<JobStatus, string> = {
    Pending: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
    Working: "border-[#d1d5db] bg-[#f3f4f6] text-[#111827]",
    Ready: "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]",
    Delivered: "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]",
    Returned: "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]",
  };

  return (
    <span
      className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function CustomerTypeBadge({ type }: { type: CustomerType }) {
  const style =
    type === "B2B"
      ? "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e]"
      : "border-[#d1d5db] bg-[#f9fafb] text-[#4b5563]";

  return (
    <span
      className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide leading-tight whitespace-nowrap ${style}`}
    >
      {type}
    </span>
  );
}

export function WarrantyBadge({ evaluation }: { evaluation: WarrantyEvaluation }) {
  const styles = {
    valid: "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]",
    expired: "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]",
    not_delivered: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
    no_warranty: "border-[#d1d5db] bg-[#f3f4f6] text-[#4b5563]",
  };

  return (
    <span
      className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap num ${styles[evaluation.state]}`}
    >
      {evaluation.shortBadge}
    </span>
  );
}

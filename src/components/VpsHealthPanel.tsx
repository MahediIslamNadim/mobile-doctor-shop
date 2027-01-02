"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  Server,
  ShieldAlert,
} from "lucide-react";
import {
  HealthCheckPayload,
  VPS_DIAGNOSTICS_CMD,
  summarizeHealthDiagnostics,
} from "@/lib/pwaHealth";

export function VpsHealthPanel() {
  const [payload, setPayload] = useState<HealthCheckPayload | null>(null);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      setHttpStatus(res.status);
      const data = (await res.json()) as HealthCheckPayload;
      if (data && typeof data.status === "string") {
        setPayload(data);
      } else {
        setPayload(null);
        setFetchError("অবৈধ হেলথ রেসপন্স পাওয়া গেছে।");
      }
      setLastCheckedAt(
        new Date().toLocaleTimeString("bn-BD", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      setPayload(null);
      setHttpStatus(null);
      setFetchError("নেটওয়ার্ক বা সার্ভার সংযোগ বিচ্ছিন্ন।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const summary = useMemo(
    () => summarizeHealthDiagnostics(payload, httpStatus, fetchError),
    [payload, httpStatus, fetchError]
  );

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd((prev) => (prev === cmd ? null : prev)), 2000);
    } catch {
      // Clipboard API unavailable (e.g., non-HTTPS LAN access)
    }
  };

  const badgeClass =
    summary.severity === "healthy"
      ? "bg-[#ecfdf5] text-[#15803d] border-[#bbf7d0]"
      : summary.severity === "permission_error" ||
          summary.severity === "unreachable"
        ? "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]"
        : "bg-[#fffbeb] text-[#b45309] border-[#fde68a]";

  return (
    <section
      id="vps-live-health-panel"
      className="bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden"
    >
      <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#0f766e]" />
            লাইভ VPS সার্ভার ও ডেটাবেজ পারমিশন মনিটর (/api/health)
          </h2>
          <p className="text-[11px] text-[#4b5563] mt-0.5">
            Ubuntu VPS লোকাল JSON ডেটাবেজের রিড/রাইট পারমিশন (R_OK / W_OK) ও সার্ভার আপটাইম যাচাই
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!loading && (
            <span
              className={`px-2 py-0.5 rounded-[4px] border text-[11px] font-bold ${badgeClass}`}
            >
              {summary.badgeBn}
            </span>
          )}
          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={loading}
            className="ledger-btn-secondary py-1 px-2.5 text-[11px] disabled:opacity-50"
            id="refresh-vps-health-btn"
          >
            <RefreshCw
              className={`w-3 h-3 ${loading ? "animate-spin" : ""}`}
            />
            {loading ? "যাচাই হচ্ছে..." : "পুনরায় যাচাই"}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-3 py-2">
            <div className="text-[10px] font-semibold text-[#4b5563] flex items-center gap-1">
              <Server className="w-3 h-3 text-[#0f766e]" />
              সার্ভার স্ট্যাটাস
            </div>
            <div className="text-xs font-bold mt-1 num text-[#111827]">
              {loading
                ? "..."
                : httpStatus
                  ? `HTTP ${httpStatus} (${payload?.status === "ok" ? "OK" : "Degraded"})`
                  : "অফলাইন"}
            </div>
          </div>

          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-3 py-2">
            <div className="text-[10px] font-semibold text-[#4b5563]">
              ডেটাবেজ রিড (R_OK)
            </div>
            <div
              className={`text-xs font-bold mt-1 ${
                loading
                  ? "text-[#4b5563]"
                  : payload?.dbReadable
                    ? "text-[#15803d]"
                    : "text-[#b91c1c]"
              }`}
            >
              {loading ? "..." : payload?.dbReadable ? "সচল" : "ব্যর্থ"}
            </div>
          </div>

          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-3 py-2">
            <div className="text-[10px] font-semibold text-[#4b5563]">
              ডেটাবেজ রাইট (W_OK)
            </div>
            <div
              className={`text-xs font-bold mt-1 ${
                loading
                  ? "text-[#4b5563]"
                  : payload?.dbWritable
                    ? "text-[#15803d]"
                    : "text-[#b91c1c]"
              }`}
            >
              {loading
                ? "..."
                : payload?.dbWritable
                  ? "সচল"
                  : "পারমিশন ত্রুটি"}
            </div>
          </div>

          <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-3 py-2">
            <div className="text-[10px] font-semibold text-[#4b5563]">
              সার্ভার আপটাইম
            </div>
            <div className="text-xs font-bold mt-1 num text-[#111827]">
              {loading ? "..." : summary.uptimeLabelBn}
            </div>
          </div>
        </div>

        {!loading && summary.severity === "healthy" && (
          <div className="border border-[#bbf7d0] bg-[#ecfdf5] text-[#15803d] rounded-[4px] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{summary.headlineBn}</span>
            </div>
            {lastCheckedAt && (
              <span className="text-[11px] font-mono opacity-85">
                সর্বশেষ যাচাই: {lastCheckedAt}
              </span>
            )}
          </div>
        )}

        {!loading && summary.severity !== "healthy" && (
          <div
            className={`rounded-[4px] border px-3 py-2.5 text-xs space-y-2 ${
              summary.severity === "permission_error" ||
              summary.severity === "unreachable"
                ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                : "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
            }`}
          >
            <div className="flex items-start gap-1.5 font-semibold">
              {summary.severity === "permission_error" ? (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{summary.headlineBn}</span>
            </div>

            {summary.remediationBn && (
              <p className="text-[11px] opacity-90">{summary.remediationBn}</p>
            )}

            {summary.fixCommand && (
              <div className="flex flex-wrap items-center gap-2">
                <code className="font-mono text-[11px] bg-white border border-[#d1d5db] text-[#111827] rounded-[4px] px-2 py-1 select-all">
                  {summary.fixCommand}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyCommand(summary.fixCommand!)}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] font-semibold text-[#111827] hover:bg-[#f3f4f6] cursor-pointer"
                >
                  {copiedCmd === summary.fixCommand ? (
                    <>
                      <Check className="w-3 h-3 text-[#15803d]" />
                      কপি হয়েছে
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      কমান্ড কপি
                    </>
                  )}
                </button>
                {summary.fixCommand !== VPS_DIAGNOSTICS_CMD && (
                  <button
                    type="button"
                    onClick={() => void handleCopyCommand(VPS_DIAGNOSTICS_CMD)}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d5db] bg-white px-2 py-1 text-[11px] font-medium text-[#4b5563] hover:text-[#111827] cursor-pointer"
                  >
                    {copiedCmd === VPS_DIAGNOSTICS_CMD ? (
                      <>
                        <Check className="w-3 h-3 text-[#15803d]" />
                        ডায়াগনস্টিক কপি হয়েছে
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        check-vps.sh কপি
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

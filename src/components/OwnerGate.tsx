"use client";

import React from "react";
import { Lock, LogIn, LogOut, ShieldAlert } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";

export function OwnerGate({ isPreviewLock = false }: { isPreviewLock?: boolean }) {
  const {
    authMode,
    authStatus,
    authError,
    ownerEmailHint,
    userEmail,
    signInWithGoogle,
    signOutOwner,
    setPreviewLocked,
    settings,
  } = useLedger();

  const isUnauthorized = authMode === "firebase" && authStatus === "unauthorized";

  return (
    <div className="min-h-screen bg-[#f3f4f6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-5 py-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[4px] bg-[#0f766e] text-white font-mono font-bold text-sm flex items-center justify-center shrink-0">
            MD
          </div>
          <div>
            <h1 className="text-base font-bold text-[#111827] leading-tight">
              {settings.shop_name}
            </h1>
            <p className="text-xs text-[#4b5563] mt-0.5">{settings.shop_location}</p>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-start gap-2.5 text-sm text-[#111827]">
            {isUnauthorized ? (
              <ShieldAlert className="w-4 h-4 text-[#b91c1c] mt-0.5 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-[#0f766e] mt-0.5 shrink-0" />
            )}
            <div>
              <p className="font-semibold">
                {isUnauthorized
                  ? "অননুমোদিত অ্যাকাউন্ট — প্রবেশ নিষিদ্ধ"
                  : "মালিকের একক নিরাপত্তা লক (Owner Sign-In)"}
              </p>
              <p className="text-xs text-[#4b5563] mt-1 leading-relaxed">
                {isUnauthorized
                  ? `আপনি "${userEmail}" দিয়ে সাইন-ইন করেছেন, যা অনুমোদিত OWNER_EMAIL নয়। দোকানের আর্থিক হিসাব গোপন রাখতে এই অ্যাকাউন্ট ব্লক করা হয়েছে।`
                  : "দোকানের রিপেয়ার খাতা, ওয়ারেন্টি রেকর্ড ও ক্যাশবুক শুধুমাত্র অনুমোদিত মালিকের Google অ্যাকাউন্ট (OWNER_EMAIL) দিয়ে খোলা যাবে।"}
              </p>
            </div>
          </div>

          {ownerEmailHint && (
            <div className="border border-[#d1d5db] bg-[#f9fafb] rounded-[4px] px-3 py-2 text-xs text-[#4b5563] flex items-center justify-between gap-2">
              <span>অনুমোদিত ইমেইল (OWNER_EMAIL):</span>
              <span className="font-mono font-medium text-[#111827]">{ownerEmailHint}</span>
            </div>
          )}

          {authError && (
            <div className="border border-[#fecaca] bg-[#fef2f2] rounded-[4px] px-3 py-2 text-xs text-[#b91c1c]">
              {authError}
            </div>
          )}

          {isPreviewLock && authMode === "local-preview" && (
            <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] px-3 py-2 text-xs text-[#b45309]">
              লোকাল প্রিভিউ মোডে আছেন (Firebase env vars কনফিগার করা হয়নি)। প্রোডাকশনে এই স্ক্রিনটি প্রকৃত Google Sign-In দিয়ে সুরক্ষিত থাকবে।
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            {isUnauthorized ? (
              <button
                type="button"
                onClick={signOutOwner}
                className="ledger-btn-danger w-full py-2.5"
              >
                <LogOut className="w-4 h-4" />
                সাইন-আউট করে অন্য অ্যাকাউন্ট দিন
              </button>
            ) : isPreviewLock && authMode === "local-preview" ? (
              <button
                type="button"
                onClick={() => setPreviewLocked(false)}
                className="ledger-btn-primary w-full py-2.5"
              >
                <LogIn className="w-4 h-4" />
                লোকাল প্রিভিউ আনলক করুন
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                className="ledger-btn-primary w-full py-2.5"
              >
                <LogIn className="w-4 h-4" />
                Google দিয়ে সাইন-ইন করুন
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

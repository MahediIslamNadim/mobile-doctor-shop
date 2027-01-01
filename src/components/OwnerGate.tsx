"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, LogIn } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { ThemeToggle } from "./ThemeToggle";

export function OwnerGate({ isPreviewLock = false }: { isPreviewLock?: boolean }) {
  const {
    passwordConfigured,
    authError,
    signInWithPassword,
    setPreviewLocked,
    settings,
  } = useLedger();

  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordConfigured && isPreviewLock) {
      setPreviewLocked(false);
      return;
    }
    setSubmitting(true);
    await signInWithPassword(password);
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-[#f3f4f6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#d1d5db] rounded-[6px] overflow-hidden">
        <div className="border-b border-[#d1d5db] bg-[#f9fafb] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[4px] bg-[#0f766e] text-white font-mono font-bold text-sm flex items-center justify-center shrink-0">
              MD
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-[#111827] leading-tight truncate">
                {settings.shop_name}
              </h1>
              <p className="text-xs text-[#4b5563] mt-0.5 truncate">{settings.shop_location}</p>
            </div>
          </div>
          <ThemeToggle id="owner-gate-theme-toggle-btn" />
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-start gap-2.5 text-sm text-[#111827]">
            <Lock className="w-4 h-4 text-[#0f766e] mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">মালিকের নিরাপত্তা লক (Owner Login)</p>
              <p className="text-xs text-[#4b5563] mt-1 leading-relaxed">
                দোকানের রিপেয়ার খাতা, ওয়ারেন্টি রেকর্ড ও ক্যাশবুক দেখতে আপনার মালিকের পাসওয়ার্ড দিন।
              </p>
            </div>
          </div>

          {!passwordConfigured && (
            <div className="border border-[#fde68a] bg-[#fffbeb] rounded-[4px] px-3 py-2 text-xs text-[#b45309]">
              সার্ভারে এখনো <code className="font-mono">OWNER_PASSWORD</code> সেট করা হয়নি। প্রোডাকশনে <code className="font-mono">.env.local</code> ফাইলে পাসওয়ার্ড বসিয়ে নেবেন।
            </div>
          )}

          {passwordConfigured && (
            <div>
              <label
                htmlFor="owner-password-input"
                className="block text-xs font-semibold text-[#111827] mb-1"
              >
                মালিকের পাসওয়ার্ড
              </label>
              <div className="relative">
                <input
                  id="owner-password-input"
                  type={showPwd ? "text" : "password"}
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="আপনার পাসওয়ার্ড লিখুন"
                  className="ledger-input pr-9 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4b5563] hover:text-[#111827]"
                  aria-label="পাসওয়ার্ড দেখুন"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {authError && (
            <div className="border border-[#fecaca] bg-[#fef2f2] rounded-[4px] px-3 py-2 text-xs text-[#b91c1c]">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="ledger-btn-primary w-full py-2.5"
          >
            <LogIn className="w-4 h-4" />
            {submitting
              ? "যাচাই হচ্ছে..."
              : passwordConfigured
                ? "খাতা আনলক করুন"
                : "প্রবেশ করুন"}
          </button>
        </form>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

interface ThemeToggleProps {
  id?: string;
  showLabel?: boolean;
}

export function ThemeToggle({
  id = "header-theme-toggle-btn",
  showLabel = false,
}: ThemeToggleProps) {
  const { resolvedTheme, mounted, toggleTheme } = useTheme();
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      id={id}
      className={
        showLabel
          ? "ledger-btn-secondary py-1.5 px-2.5 text-xs"
          : "ledger-btn-secondary p-1.5"
      }
      title={isDark ? "লাইট মোড চালু করুন (Light Mode)" : "ডার্ক মোড চালু করুন (Dark Mode)"}
      aria-label={isDark ? "লাইট মোড চালু করুন" : "ডার্ক মোড চালু করুন"}
      aria-pressed={isDark}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 text-[#fbbf24]" />
      ) : (
        <Moon className="w-3.5 h-3.5 text-[#4b5563]" />
      )}
      {showLabel && <span>{isDark ? "লাইট" : "ডার্ক"}</span>}
    </button>
  );
}

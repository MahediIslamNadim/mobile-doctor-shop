# AGENTS.md — Mobile Doctor Shop Management App (Ubuntu VPS)

This repository contains the codebase for **Mobile Doctor** (Kodomchal Bazar, Austagram, Kishoreganj), a self-hosted single-owner mobile repair shop management web application deployed on Ubuntu VPS **without Docker** (Node.js + systemd + Nginx).

## Architectural Rules
- **Stack:** Next.js (App Router, TypeScript), Tailwind CSS, atomic local JSON store (`./data/mobile-doctor-db.json` + automatic daily snapshots in `./data/backups/`), local photo uploads (`./data/uploads/`), and single-owner password auth (`OWNER_PASSWORD` + signed HttpOnly cookie).
- **No Docker / No Firebase:** Keep deployment lightweight and self-hosted on Ubuntu VPS via `deploy/setup-ubuntu.sh` (`systemd` + Nginx).
- **Currency & Locale:** Bengali-first UI (`Noto Sans Bengali`) with natural English technical terms (`IC Repair`, `FRP Unlock`, `B2B`, `Retail`, `Due`, `IMEI`, `Seal Code`). Format all money in BDT (`৳`) using `tabular-nums`.

## Strict Non-AI-Vibe UI Rules
- **Utilitarian Desktop Ledger Aesthetic:** Flat, dense, scannable layout modeled after real accounting/register software (Tally, Linear, GitHub).
- **Forbidden:** No gradient hero banners, no `rounded-2xl` / `rounded-3xl` cards, no soft blurred drop shadows, no pastel icon badges, no marketing filler subtitles.
- **Allowed Surfaces:** `#f3f4f6` background desk, `#ffffff` panels, crisp `1px solid #d1d5db` borders, `4px–6px` border radius max.

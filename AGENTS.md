# AGENTS.md — Mobile Doctor Shop Management App

This repository contains the specification and codebase for **Mobile Doctor** (Kadamchal Bazar, Sylhet), a single-owner mobile repair shop management web application.

## Architectural Rules
- **Stack:** Next.js (App Router, TypeScript), Tailwind CSS, Cloud Firestore, Google Sign-In, deployed on Google Cloud Run.
- **Single-Owner Security:** Restrict app access via Google Sign-In checked against `OWNER_EMAIL` environment variable. Never expose financial data publicly.
- **Currency & Locale:** Bengali-first UI (`Noto Sans Bengali`) with natural English technical terms (`IC Repair`, `FRP Unlock`, `B2B`, `Retail`, `Due`, `IMEI`, `Seal Code`). Format all money in BDT (`৳`) using `tabular-nums`.

## Strict Non-AI-Vibe UI Rules
- **Utilitarian Desktop Ledger Aesthetic:** Flat, dense, scannable layout modeled after real accounting/register software (Tally, Linear, GitHub).
- **Forbidden:** No gradient hero banners, no `rounded-2xl` / `rounded-3xl` cards, no soft blurred drop shadows, no pastel icon badges, no marketing filler subtitles.
- **Allowed Surfaces:** `#f3f4f6` background desk, `#ffffff` panels, crisp `1px solid #d1d5db` borders, `4px–6px` border radius max.
- **Palette:** `#111827` primary ink, `#4b5563` secondary ink, `#0f766e` deep teal accent. Use `#15803d` (valid/income), `#b91c1c` (expired/expense), and `#b45309` (due/pending) strictly for semantic status.
- **Typography:** `Noto Sans Bengali` + `Inter` + `IBM Plex Mono` (`font-variant-numeric: tabular-nums`) for all numbers, dates, phone numbers, and job IDs.

## Anti-Dispute Warranty Rules (Mandatory)
- **IMEI is optional** (dead phones or missing stickers cannot provide IMEI).
- **`seal_code` is mandatory** on warranty jobs (defaults to `job_id`, e.g., `MD-1001`, written on internal flex/sticker).
- **Delivery-Locked Countdown:** Warranty period starts strictly from `delivered_at`, never from intake date.
- **Smart Lookup:** Warranty Checker must match `job_id`, `seal_code`, `imei`, `customer_phone` (including last 4 digits), `customer_name`, or `device_model` and clearly display days elapsed + valid/expired status.

## Source of Truth
Always consult `MOBILE_DOCTOR_PRD.md` for full data schema, screens, budget allocation math, and phased implementation steps.

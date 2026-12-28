# Mobile Doctor — Shop Management Web App (PRD & Antigravity Remote Agent Spec)

## 1. Project Overview
**Mobile Doctor** (Kadamchal Bazar, Sylhet) is a full-stack mobile repairing & accessories shop management web application built for a single shop owner (with Retail customers and B2B partner shopkeepers).

**Primary Goals:**
- Track every repaired phone (hardware, IC-level motherboard, software/FRP unlock) from intake to delivery.
- Prevent false warranty claims (e.g., customer returning after 2 months claiming "it hasn't been 1 month") even when IMEI is unreadable on a dead phone.
- Manage all shop cashflow (repair income, accessories sales, parts cost, rent/bills, personal drawings, dues).
- Enforce category-based spending limits so the owner always knows exactly how much money is safe to spend in each bucket—including a dedicated **Microscope & IC Tool Upgrade Fund**.
- Run reliably on both desktop and mobile via **Google Cloud Run** (with Firestore + Google Sign-In) with an offline-friendly workflow and one-click JSON/CSV backup.

---

## 2. Recommended Tech Stack (Antigravity Remote Agents + Cloud Run)
- **Frontend:** Next.js (App Router, TypeScript) + Tailwind CSS
- **Database:** Cloud Firestore (real-time sync between shop laptop and owner's phone)
- **Auth:** Google Sign-In (restricted to a single allowed owner email via `OWNER_EMAIL` env var so outsiders cannot view shop accounts)
- **Hosting:** Google Cloud Run (`.cloud.run` deployment directly from Antigravity Remote Agents)
- **Printing & Sharing:** Browser `window.print()` 58mm/80mm thermal receipt layout + one-click WhatsApp (`wa.me`) / SMS text receipt generator
- **Backup:** One-click full JSON export/import + Excel-compatible UTF-8 BOM CSV export

---

## 3. UI & Design Guidelines (Strict Non-AI-Vibe)
The application must look like a real, utilitarian shop ledger and desktop workbench (inspired by Tally, Linear, and GitHub)—**never** like a generic AI-generated SaaS dashboard.

| Rule | Specification |
| :--- | :--- |
| **Layout** | Dense, scannable, full-width workbench with crisp 1px borders (`#d1d5db`) on a light neutral desk (`#f3f4f6`) and pure white panels (`#ffffff`). |
| **Corners & Shadows** | Sharp/subtle corners (`4px–6px` max; no `rounded-2xl` / `rounded-3xl`). Flat surfaces; no soft blurred drop shadows. |
| **Color Palette** | Primary ink `#111827`, muted text `#4b5563`, single utilitarian accent `#0f766e` (deep teal). Semantic colors only for money/status: `#15803d` (income/valid), `#b91c1c` (expense/expired), `#b45309` (due/pending). |
| **Typography** | Bengali UI (`Noto Sans Bengali`) + English technical terms (`Inter`) + monospaced tabular numbers (`IBM Plex Mono`, `font-variant-numeric: tabular-nums`) for all currency (`৳`), job IDs, dates, and phone numbers. |
| **Navigation** | Clean horizontal underline tabs (no floating dark pill navbars, no gradient hero banners, no pastel icon boxes). |
| **Language** | Bengali-first labels with natural English technical terms (`IC Repair`, `FRP Unlock`, `B2B`, `Retail`, `Due`, `IMEI`, `Seal Code`). |

---

## 4. Anti-Dispute Warranty Verification (When IMEI Is Unavailable)
Because phones often return dead, with black screens, or with worn-off stickers, **IMEI must be optional**. Every warranty-covered job uses a 4-layer verification fallback:

1. **Internal Seal / Marker Code (`seal_code`) — Primary Proof:**
   - Auto-defaults to the Job ID (e.g., `MD-1001`) or a custom short code written on an internal warranty sticker / permanent marker on the display flex or chassis.
   - Even if the phone is completely dead or the customer swapped parts, opening the device verifies the exact job and date.
2. **Phone Number (Last 4 Digits) + Model Smart Search:**
   - Single search box matches `job_id`, `seal_code`, `imei`, `customer_phone` (including last 4 digits like `5566`), `customer_name`, or `device_model`.
3. **Delivery-Locked Warranty Countdown:**
   - Warranty starts strictly from `delivered_at` (set automatically when status changes to `Delivered`), **not** intake date.
   - System calculates `days_elapsed = today - delivered_at` and `warranty_expires_at = delivered_at + warranty_days`.
   - Warranty Checker displays an unmistakable verdict:
     - **Valid:** `ওয়ারেন্টি বৈধ — আর X দিন বাকি (ডেলিভারি: YYYY-MM-DD, Y দিন আগে)`
     - **Expired:** `মেয়াদ শেষ — X দিন আগেই মেয়াদ শেষ (ডেলিভারি: YYYY-MM-DD, Y দিন আগে)`
4. **Physical Identification Mark + WhatsApp Digital Receipt:**
   - Optional `device_color_mark` (e.g., *"Blue body, crack on bottom-right back glass"*) and optional `photo_url`.
   - One-click **WhatsApp Receipt** (`https://wa.me/88<phone>?text=...`) sends Job ID, Delivery Date, Warranty Expiry Date, and Terms directly to the customer's phone as timestamped proof.

---

## 5. Data Schema (Firestore Collections)

### `jobs`
| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | string | Auto-incrementing human ID (`MD-1001`) |
| `created_at` | timestamp | Intake date |
| `delivered_at` | timestamp / null | Locked when status becomes `Delivered` |
| `customer_name` | string | Required |
| `customer_phone` | string | Required (indexed for last-4-digit search) |
| `customer_type` | enum | `Retail` \| `B2B` |
| `device_model` | string | Required (e.g., `Redmi Note 11`) |
| `problem` | string | Required (e.g., `Display Change`, `Charging IC`) |
| `imei` | string | Optional (`*#06#`) |
| `seal_code` | string | Defaults to `job_id`; internal sticker/marker code |
| `device_color_mark` | string | Optional physical description / damage note |
| `photo_url` | string | Optional intake/delivery proof photo |
| `status` | enum | `Pending` \| `Working` \| `Ready` \| `Delivered` \| `Returned` |
| `service_charge` | number | Total bill in BDT (`৳`) |
| `parts_cost` | number | Cost of parts used in this job (`৳`) |
| `paid_amount` | number | Cash received so far (`৳`) |
| `due_amount` | number | Computed: `max(0, service_charge - paid_amount)` |
| `net_profit` | number | Computed: `service_charge - parts_cost` |
| `warranty_days` | number | `0`, `7`, `15`, `30`, `60`, `90` |
| `warranty_expires_at` | timestamp / null | Computed from `delivered_at + warranty_days` |
| `warranty_condition` | string | Default: `ড্যামেজ, ভাঙা বা পানি লাগলে ওয়ারেন্টি বাতিল` |
| `notes` | string | Optional (lock code, SIM tray status, etc.) |

### `job_events` (Subcollection under `jobs/{id}/events`)
- Tracks every status change, partial due payment, and warranty claim/return event with timestamp and note.

### `transactions`
- `id`, `date`, `type` (`income` | `expense`), `category` (`parts`, `tools`, `rent`, `personal`, `emergency`, `accessories`, `other_income`), `amount`, `linked_job_id` (optional), `description`.

### `settings/budget`
- `rules`: `{ parts: 35, tools: 25, rent: 20, personal: 15, emergency: 5 }` (validated to equal `100%`)
- `microscope_goal`: `25000` (editable target in `৳`)
- `next_job_number`: `1001`

### `inventory_parts` (Phase 3)
- `id`, `part_name`, `model_compatibility`, `qty_in_stock`, `unit_buy_price`, `low_stock_threshold`.

---

## 6. Core Screens & Modules
1. **সারসংক্ষেপ (Dashboard):** Flat 5-column KPI strip (`মোট নগদ আয়`, `মোট খরচ`, `হাতে নগদ ব্যালেন্স`, `কাস্টমার বাকি`, `হাতে থাকা কাজ`), Category Cashflow bar chart, Job Status breakdown, Safe-to-Spend limit bars, and Recent 5 Jobs.
2. **রিপেয়ার খাতা (Repair Register):** Searchable/filterable table (by Status, Retail/B2B, IMEI, Seal Code, Phone last 4 digits), inline status dropdown, one-click `Deliver & Pay Full`, Edit, Receipt modal (Print 58mm/80mm + Copy + Send via WhatsApp), and Delete.
3. **ওয়ারেন্টি চেক (Warranty Checker):** Dedicated fast lookup by `Seal Code`, `Phone (last 4 digits)`, `IMEI`, or `Job ID` showing exact `days elapsed`, `delivery date`, `expiry date`, `warranty condition`, and valid/expired verdict.
4. **ক্যাশবুক (Cashbook):** All income & expense entries with type/category filters and quick add modal.
5. **খরচ লিমিট ও ফান্ড (Budget & Microscope Fund):** Percentage allocation sliders (must total 100%), live safe-to-spend remaining amount per bucket (flagging overspent categories in red), and live Microscope & IC Tool Upgrade Fund progress bar.
6. **ব্যাকআপ ও সেটিংস (Backup & Settings):** JSON full backup/restore, CSV export for Excel/Google Sheets, and owner account lock status.

---

## 7. Phased Execution Plan for Antigravity Remote Agents
- **Phase 1 (Core MVP):** Next.js + Tailwind utilitarian UI + Firestore setup + Google Sign-In owner guard + Repair Register + Warranty Checker (`seal_code`, phone last-4, IMEI, delivery-locked countdown, WhatsApp/print receipt).
- **Phase 2 (Accounting & Budget):** Cashbook (`transactions`), automatic due/profit sync from `jobs`, category budget rules, Safe-to-Spend warnings, and Microscope Fund tracker.
- **Phase 3 (Shop Power Tools):** 58mm/80mm thermal print stylesheet, `inventory_parts` low-stock tracker, and JSON/CSV export/import.
- **Phase 4 (Deploy):** Deploy live to Google Cloud Run and verify mobile + desktop responsiveness.

---

## 8. Copy-Paste Master Prompt for Google Antigravity Remote Agent

```text
Build and deploy the "Mobile Doctor" Shop Management Web App using the attached MOBILE_DOCTOR_PRD.md specification.

Follow these strict execution rules:
1. Read MOBILE_DOCTOR_PRD.md completely and use /plan first to confirm the Next.js (TypeScript) + Tailwind CSS + Firestore + Google Sign-In architecture.
2. Strictly enforce the Non-AI-Vibe Utilitarian Ledger UI in Section 3: flat 1px #d1d5db borders, 4px-6px corners, #f3f4f6 desk background, #ffffff panels, #111827 ink, #0f766e teal accent, Noto Sans Bengali + Inter + IBM Plex Mono (tabular-nums) fonts, underline tabs, and zero gradient hero banners or soft SaaS drop shadows.
3. Implement all 4 anti-dispute warranty layers from Section 4: optional IMEI, mandatory seal_code (defaulting to Job ID), last-4-digit phone + model smart search, delivery-locked warranty expiry calculation, physical mark field, and one-click WhatsApp + 58mm/80mm print receipt.
4. Implement Phase 1 and Phase 2 first (Dashboard, Repair Register, Warranty Checker, Cashbook, Budget & Microscope Fund Planner, JSON/CSV Backup), test all CRUD flows and edge cases (zero division, expired vs active warranty dates, 100% budget rule validation) in the browser preview, and fix any console or layout issues.
5. Keep all labels in natural Bengali with English technical terms (BDT ৳ currency), protect the app with Google Sign-In restricted to OWNER_EMAIL, and prepare it for Google Cloud Run deployment.
```

# AGENTS.md — Mobile Doctor Shop Management App (Ubuntu VPS)

This repository contains the codebase for **Mobile Doctor** (Kadamchal Bazar, Sylhet), a self-hosted single-owner mobile repair shop management web application deployed on Ubuntu VPS **without Docker** (Node.js + systemd + Nginx).

## Architectural Rules
- **Stack:** Next.js (App Router, TypeScript), Tailwind CSS, atomic local JSON store (`./data/mobile-doctor-db.json` + automatic daily snapshots in `./data/backups/`), local photo uploads (`./data/uploads/`), and single-owner password auth (`OWNER_PASSWORD` + signed HttpOnly cookie).
- **No Docker / No Firebase:** Keep deployment lightweight and self-hosted on Ubuntu VPS via `deploy/setup-ubuntu.sh` (`systemd` + Nginx).
- **Currency & Locale:** Bengali-first UI (`Noto Sans Bengali`) with natural English technical terms (`IC Repair`, `FRP Unlock`, `B2B`, `Retail`, `Due`, `IMEI`, `Seal Code`). Format all money in BDT (`৳`) using `tabular-nums`.

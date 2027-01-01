#!/usr/bin/env bash
set -euo pipefail

# Mobile Doctor — Read-Only Ubuntu VPS Diagnostics & Permission Auditor (NO Docker)
# Checks systemd service status, file ownership/permissions, .env.local key presence
# (never prints secret values), database/backup/uploads health, disk space, and /api/health.

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE_NAME="${SERVICE_NAME:-mobile-doctor}"
APP_PORT="${PORT:-3000}"

PASS=0
WARN=0
FAIL=0

ok()   { PASS=$((PASS + 1)); echo "  [OK]   $*"; }
warn() { WARN=$((WARN + 1)); echo "  [WARN] $*"; }
fail() { FAIL=$((FAIL + 1)); echo "  [FAIL] $*"; }

# Resolve DATA_DIR and PORT from .env.local if readable (without executing code)
DATA_DIR_REL="./data"
ENV_FILE="$APP_DIR/.env.local"
if [ -f "$ENV_FILE" ] && [ -r "$ENV_FILE" ]; then
  ENV_DATA_DIR="$(grep -E '^DATA_DIR=' "$ENV_FILE" | tail -n 1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || true)"
  ENV_PORT="$(grep -E '^PORT=' "$ENV_FILE" | tail -n 1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || true)"
  [ -n "$ENV_DATA_DIR" ] && DATA_DIR_REL="$ENV_DATA_DIR"
  [ -n "$ENV_PORT" ] && APP_PORT="$ENV_PORT"
fi

if [[ "$DATA_DIR_REL" = /* ]]; then
  DATA_DIR="$DATA_DIR_REL"
else
  DATA_DIR="$APP_DIR/${DATA_DIR_REL#./}"
fi

DB_FILE="$DATA_DIR/mobile-doctor-db.json"
BACKUP_DIR="$DATA_DIR/backups"
UPLOADS_DIR="$DATA_DIR/uploads"

echo "=== Mobile Doctor VPS Health & Diagnostics ==="
echo "App directory : $APP_DIR"
echo "Service name  : $SERVICE_NAME"
echo "Data directory: $DATA_DIR"
echo "Local port    : $APP_PORT"
echo ""

# 1. Systemd service & user detection
echo "[1/5] Systemd Service"
SERVICE_USER=""
if command -v systemctl >/dev/null 2>&1; then
  if systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
    ok "Service '${SERVICE_NAME}' is active (running)."
  else
    fail "Service '${SERVICE_NAME}' is NOT active. Check: sudo journalctl -u ${SERVICE_NAME} -n 30 --no-pager"
  fi
  SERVICE_USER="$(systemctl show -p User --value "$SERVICE_NAME" 2>/dev/null || true)"
  [ -z "$SERVICE_USER" ] && SERVICE_USER="root"
  ok "Configured service user: ${SERVICE_USER}"
else
  warn "systemctl not found (skipping systemd checks)."
fi

# 2. Environment file (.env.local) checks (never print secret values)
echo "[2/5] Environment (.env.local)"
if [ -f "$ENV_FILE" ]; then
  if [ -r "$ENV_FILE" ]; then
    PERM="$(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo "unknown")"
    if [ "$PERM" = "600" ] || [ "$PERM" = "400" ]; then
      ok ".env.local permissions are strict (${PERM})."
    else
      warn ".env.local permissions are ${PERM} (recommended: sudo chmod 600 $ENV_FILE)."
    fi

    if grep -qE '^OWNER_PASSWORD=.+' "$ENV_FILE"; then
      ok "OWNER_PASSWORD is configured (value hidden)."
    else
      warn "OWNER_PASSWORD is missing or empty in .env.local."
    fi

    if grep -qE '^SESSION_SECRET=.+' "$ENV_FILE"; then
      ok "SESSION_SECRET is configured (value hidden)."
    else
      warn "SESSION_SECRET is missing or empty in .env.local."
    fi
  else
    fail ".env.local exists but is NOT readable by '$(id -un)'. Run with sudo: sudo bash $APP_DIR/deploy/check-vps.sh"
  fi
else
  warn ".env.local not found at $ENV_FILE."
fi

# 3. Build & data directory ownership/write checks
echo "[3/5] Filesystem Permissions"
for target in "$APP_DIR/.next" "$DATA_DIR" "$BACKUP_DIR" "$UPLOADS_DIR"; do
  if [ -d "$target" ]; then
    OWNER="$(stat -c '%U:%G' "$target" 2>/dev/null || echo "unknown")"
    if [ -w "$target" ]; then
      ok "$(basename "$target")/ is writable (owner: ${OWNER})."
    else
      fail "$(basename "$target")/ is NOT writable by '$(id -un)' (owner: ${OWNER}). Fix: sudo bash $APP_DIR/deploy/update-vps.sh"
    fi
  else
    warn "Directory missing: $target"
  fi
done

if [ -f "$DB_FILE" ]; then
  DB_OWNER="$(stat -c '%U:%G' "$DB_FILE" 2>/dev/null || echo "unknown")"
  DB_SIZE="$(du -h "$DB_FILE" | cut -f1)"
  if [ -r "$DB_FILE" ] && [ -w "$DB_FILE" ]; then
    ok "Database file readable & writable (${DB_SIZE}, owner: ${DB_OWNER})."
  else
    fail "Database file permissions issue for '$(id -un)' (owner: ${DB_OWNER}). Fix: sudo bash $APP_DIR/deploy/update-vps.sh"
  fi
  if command -v node >/dev/null 2>&1 && [ -r "$DB_FILE" ]; then
    if node -e 'const fs=require("fs"); JSON.parse(fs.readFileSync(process.argv[1],"utf8"));' "$DB_FILE" 2>/dev/null; then
      ok "Database JSON syntax is valid."
    else
      fail "Database JSON is CORRUPT! Inspect $BACKUP_DIR for latest valid snapshot."
    fi
  fi
else
  warn "Database file not yet created at $DB_FILE."
fi

# 4. Backups, uploads, and disk space
echo "[4/5] Backups, Uploads & Disk"
if [ -d "$BACKUP_DIR" ]; then
  BACKUP_COUNT="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.json' 2>/dev/null | wc -l | tr -d ' ')"
  if [ "$BACKUP_COUNT" -gt 0 ]; then
    LATEST_BACKUP="$(ls -1t "$BACKUP_DIR"/*.json 2>/dev/null | head -n 1 || true)"
    ok "Found ${BACKUP_COUNT} backup snapshot(s). Latest: $(basename "$LATEST_BACKUP")"
  else
    warn "No backup snapshots found in $BACKUP_DIR."
  fi
fi

if [ -d "$UPLOADS_DIR" ]; then
  UPLOAD_COUNT="$(find "$UPLOADS_DIR" -maxdepth 1 -type f 2>/dev/null | wc -l | tr -d ' ')"
  UPLOAD_SIZE="$(du -sh "$UPLOADS_DIR" 2>/dev/null | cut -f1 || echo "0")"
  ok "Photo evidence uploads: ${UPLOAD_COUNT} file(s) (${UPLOAD_SIZE})."
fi

if command -v df >/dev/null 2>&1; then
  DISK_USE="$(df -P "$APP_DIR" | awk 'NR==2 {print $5}' | tr -d '%')"
  DISK_AVAIL="$(df -hP "$APP_DIR" | awk 'NR==2 {print $4}')"
  if [ -n "$DISK_USE" ] && [ "$DISK_USE" -ge 90 ]; then
    fail "Disk usage is critical: ${DISK_USE}% used (${DISK_AVAIL} free)."
  elif [ -n "$DISK_USE" ] && [ "$DISK_USE" -ge 80 ]; then
    warn "Disk usage is high: ${DISK_USE}% used (${DISK_AVAIL} free)."
  else
    ok "Disk usage is healthy: ${DISK_USE:-?}% used (${DISK_AVAIL:-?} free)."
  fi
fi

# 5. Live HTTP /api/health endpoint
echo "[5/5] Live Health Endpoint"
if command -v curl >/dev/null 2>&1; then
  HEALTH_URL="http://127.0.0.1:${APP_PORT}/api/health"
  HEALTH_RES="$(curl -sS -m 5 -w '\n%{http_code}' "$HEALTH_URL" 2>/dev/null || true)"
  HTTP_CODE="$(echo "$HEALTH_RES" | tail -n 1)"
  HEALTH_BODY="$(echo "$HEALTH_RES" | sed '$d')"
  if [ "$HTTP_CODE" = "200" ] && echo "$HEALTH_BODY" | grep -q '"status":"ok"'; then
    ok "${HEALTH_URL} returned HTTP 200 (status=ok)."
  else
    fail "${HEALTH_URL} failed (HTTP ${HTTP_CODE:-000}): ${HEALTH_BODY:-no response}"
  fi
else
  warn "curl not installed (skipping /api/health HTTP check)."
fi

echo ""
echo "=== Summary: ${PASS} OK | ${WARN} WARN | ${FAIL} FAIL ==="
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi

#!/usr/bin/env bash
set -euo pipefail

# Mobile Doctor — Safe One-Command Ubuntu VPS Database Restore Script (NO Docker)
# Validates the target JSON snapshot, creates a pre-restore safety backup,
# restores atomically with correct systemd service ownership, restarts the service,
# and verifies /api/health.
#
# Usage:
#   sudo bash deploy/restore-vps.sh                  # list available snapshots
#   sudo bash deploy/restore-vps.sh <filename.json>  # restore specified snapshot

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE_NAME="${SERVICE_NAME:-mobile-doctor}"
APP_PORT="${PORT:-3000}"
SNAPSHOT_ARG="${1:-}"

# Load DATA_DIR / PORT from .env.local if readable (without executing arbitrary code)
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

if [ ! -d "$BACKUP_DIR" ]; then
  echo "ERROR: Backup directory not found: $BACKUP_DIR"
  exit 1
fi

list_snapshots() {
  echo "Available snapshots in $BACKUP_DIR:"
  echo ""
  local found=0
  while IFS= read -r file; do
    [ -z "$file" ] && continue
    found=1
    local name size summary
    name="$(basename "$file")"
    size="$(du -h "$file" 2>/dev/null | cut -f1 || echo "?")"
    if command -v node >/dev/null 2>&1; then
      summary="$(node -e '
        const fs = require("fs");
        try {
          const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
          const j = Array.isArray(d.jobs) ? d.jobs.length : 0;
          const t = Array.isArray(d.transactions) ? d.transactions.length : 0;
          const p = Array.isArray(d.inventory_parts) ? d.inventory_parts.length : 0;
          console.log(`VALID  | jobs=${j} tx=${t} parts=${p}`);
        } catch {
          console.log("CORRUPT");
        }
      ' "$file" 2>/dev/null || echo "UNKNOWN")"
    else
      summary="node unavailable"
    fi
    printf "  %-42s %6s  %s\n" "$name" "$size" "$summary"
  done < <(ls -1t "$BACKUP_DIR"/*.json 2>/dev/null | head -n 25 || true)

  if [ "$found" -eq 0 ]; then
    echo "  (No .json snapshots found)"
  fi
  echo ""
  echo "To restore a snapshot:"
  echo "  sudo bash $APP_DIR/deploy/restore-vps.sh <filename.json>"
}

if [ -z "$SNAPSHOT_ARG" ]; then
  list_snapshots
  exit 0
fi

# Prevent path traversal — only accept a plain filename inside BACKUP_DIR
SAFE_NAME="$(basename "$SNAPSHOT_ARG")"
if [ "$SAFE_NAME" != "$SNAPSHOT_ARG" ] || [[ "$SAFE_NAME" != *.json ]]; then
  echo "ERROR: Invalid snapshot filename '$SNAPSHOT_ARG'. Provide only the .json filename inside $BACKUP_DIR."
  exit 1
fi

SNAPSHOT_PATH="$BACKUP_DIR/$SAFE_NAME"
if [ ! -f "$SNAPSHOT_PATH" ]; then
  echo "ERROR: Snapshot not found: $SNAPSHOT_PATH"
  echo ""
  list_snapshots
  exit 1
fi

# Validate snapshot JSON structure before touching the live DB
echo "[1/5] Validating snapshot: $SAFE_NAME"
if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: node is required to validate snapshot JSON."
  exit 1
fi
node -e '
  const fs = require("fs");
  const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  if (!d || typeof d !== "object" || !Array.isArray(d.jobs) || !Array.isArray(d.transactions)) {
    console.error("ERROR: Snapshot JSON is missing required jobs/transactions arrays.");
    process.exit(1);
  }
  const p = Array.isArray(d.inventory_parts) ? d.inventory_parts.length : 0;
  console.log(`  -> Valid snapshot (jobs=${d.jobs.length}, tx=${d.transactions.length}, parts=${p})`);
' "$SNAPSHOT_PATH"

run_systemctl() {
  if [ "$(id -u)" -eq 0 ]; then
    systemctl "$@"
  else
    sudo systemctl "$@"
  fi
}

# Detect systemd service user/group
SERVICE_USER=""
SERVICE_GROUP=""
if command -v systemctl >/dev/null 2>&1; then
  SERVICE_USER="$(systemctl show -p User --value "$SERVICE_NAME" 2>/dev/null || true)"
  SERVICE_GROUP="$(systemctl show -p Group --value "$SERVICE_NAME" 2>/dev/null || true)"
fi
if [ -z "$SERVICE_USER" ]; then
  SERVICE_USER="$(stat -c '%U' "$APP_DIR" 2>/dev/null || true)"
fi
if [ -z "$SERVICE_GROUP" ] && [ -n "$SERVICE_USER" ]; then
  SERVICE_GROUP="$(id -gn "$SERVICE_USER" 2>/dev/null || stat -c '%G' "$APP_DIR" 2>/dev/null || true)"
fi

# Stop service to prevent concurrent writes during swap
echo "[2/5] Stopping service (${SERVICE_NAME})..."
if command -v systemctl >/dev/null 2>&1 && run_systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
  run_systemctl stop "$SERVICE_NAME"
fi

# Save a pre-restore safety backup of the current live DB
SAFETY_FILE=""
echo "[3/5] Creating pre-restore safety backup..."
if [ -f "$DB_FILE" ]; then
  TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
  SAFETY_FILE="$BACKUP_DIR/pre-restore-${TIMESTAMP}.json"
  cp -p "$DB_FILE" "$SAFETY_FILE"
  echo "  -> Saved safety backup: $SAFETY_FILE"
else
  echo "  -> No existing live database found (creating fresh)."
fi

# Atomic restore into live DB path
echo "[4/5] Restoring snapshot atomically..."
TMP_FILE="${DB_FILE}.restore.tmp"
cp "$SNAPSHOT_PATH" "$TMP_FILE"
if [ "$(id -u)" -eq 0 ] && [ -n "$SERVICE_USER" ] && [ "$SERVICE_USER" != "root" ]; then
  OWNER_SPEC="$SERVICE_USER"
  [ -n "$SERVICE_GROUP" ] && OWNER_SPEC="${SERVICE_USER}:${SERVICE_GROUP}"
  chown "$OWNER_SPEC" "$TMP_FILE"
  [ -n "$SAFETY_FILE" ] && chown "$OWNER_SPEC" "$SAFETY_FILE"
fi
chmod 600 "$TMP_FILE"
mv -f "$TMP_FILE" "$DB_FILE"
echo "  -> Restored $DB_FILE from $SAFE_NAME"

# Restart service and verify /api/health
echo "[5/5] Restarting service (${SERVICE_NAME}) and verifying /api/health..."
run_systemctl start "$SERVICE_NAME"
sleep 2

if command -v curl >/dev/null 2>&1; then
  HEALTH_URL="http://127.0.0.1:${APP_PORT}/api/health"
  HEALTH_RES="$(curl -sS -m 5 -w '\n%{http_code}' "$HEALTH_URL" 2>/dev/null || true)"
  HTTP_CODE="$(echo "$HEALTH_RES" | tail -n 1)"
  HEALTH_BODY="$(echo "$HEALTH_RES" | sed '$d')"
  if [ "$HTTP_CODE" = "200" ] && echo "$HEALTH_BODY" | grep -q '"status":"ok"'; then
    echo "  -> Health check passed (${HEALTH_URL}): HTTP 200 (status=ok)"
  else
    echo "WARNING: Health check returned HTTP ${HTTP_CODE:-000}: ${HEALTH_BODY:-no response}"
    echo "  -> Check logs: sudo journalctl -u ${SERVICE_NAME} -n 50 --no-pager"
  fi
fi

echo ""
echo "=== Restore Complete! ==="
[ -n "$SAFETY_FILE" ] && echo "Previous DB safety copy: $SAFETY_FILE"

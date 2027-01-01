#!/usr/bin/env bash
set -euo pipefail

# Mobile Doctor — Safe One-Command Ubuntu VPS Updater (NO Docker)
# Automatically backs up ./data/mobile-doctor-db.json before pulling, building,
# and restarting the systemd service, then verifies /api/health.

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE_NAME="${SERVICE_NAME:-mobile-doctor}"
BRANCH="${1:-main}"
APP_PORT="${PORT:-3000}"

# Load DATA_DIR / PORT from .env.local if present (without executing arbitrary code)
DATA_DIR_REL="./data"
if [ -f "$APP_DIR/.env.local" ]; then
  ENV_DATA_DIR="$(grep -E '^DATA_DIR=' "$APP_DIR/.env.local" | tail -n 1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || true)"
  ENV_PORT="$(grep -E '^PORT=' "$APP_DIR/.env.local" | tail -n 1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || true)"
  if [ -n "$ENV_DATA_DIR" ]; then
    DATA_DIR_REL="$ENV_DATA_DIR"
  fi
  if [ -n "$ENV_PORT" ]; then
    APP_PORT="$ENV_PORT"
  fi
fi

if [[ "$DATA_DIR_REL" = /* ]]; then
  DATA_DIR="$DATA_DIR_REL"
else
  DATA_DIR="$APP_DIR/${DATA_DIR_REL#./}"
fi

DB_FILE="$DATA_DIR/mobile-doctor-db.json"
BACKUP_DIR="$DATA_DIR/backups"

run_systemctl() {
  if [ "$(id -u)" -eq 0 ]; then
    systemctl "$@"
  else
    sudo systemctl "$@"
  fi
}

echo "=== Mobile Doctor Safe VPS Updater ==="
echo "App directory : $APP_DIR"
echo "Branch        : $BRANCH"
echo "Service       : $SERVICE_NAME"
echo "Data directory: $DATA_DIR"
echo ""

cd "$APP_DIR"

# 1. Pre-flight checks
for cmd in git node npm; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: Required command '$cmd' is not installed."
    exit 1
  fi
done

if [ ! -d "$APP_DIR/.git" ]; then
  echo "ERROR: $APP_DIR is not a Git repository."
  exit 1
fi

PREV_COMMIT="$(git rev-parse --short HEAD)"

# 2. Automatic pre-update database backup
echo "[1/5] Creating pre-update database backup..."
mkdir -p "$BACKUP_DIR"
BACKUP_FILE=""
if [ -f "$DB_FILE" ]; then
  TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
  BACKUP_FILE="$BACKUP_DIR/pre-update-${TIMESTAMP}.json"
  cp -p "$DB_FILE" "$BACKUP_FILE"
  if [ ! -s "$BACKUP_FILE" ]; then
    echo "ERROR: Backup file is empty ($BACKUP_FILE). Aborting update for safety."
    exit 1
  fi
  echo "  -> Saved backup: $BACKUP_FILE"

  # Keep only the 20 most recent pre-update backups
  mapfile -t OLD_BACKUPS < <(ls -1t "$BACKUP_DIR"/pre-update-*.json 2>/dev/null | tail -n +21 || true)
  if [ "${#OLD_BACKUPS[@]}" -gt 0 ]; then
    rm -f "${OLD_BACKUPS[@]}"
    echo "  -> Pruned ${#OLD_BACKUPS[@]} old pre-update backup(s)."
  fi
else
  echo "  -> No existing database found at $DB_FILE (fresh install or first run)."
fi

# 3. Pull latest code from GitHub
echo "[2/5] Pulling latest code from origin/${BRANCH}..."
git fetch origin "$BRANCH"
git pull --ff-only origin "$BRANCH"
NEW_COMMIT="$(git rev-parse --short HEAD)"
echo "  -> Commit: ${PREV_COMMIT} -> ${NEW_COMMIT}"

# 4. Install dependencies & build production bundle
echo "[3/5] Installing npm dependencies..."
npm install

echo "[4/5] Building Next.js production bundle..."
if ! npm run build; then
  echo ""
  echo "ERROR: Production build failed! The running '${SERVICE_NAME}' service was NOT restarted."
  if [ -n "$BACKUP_FILE" ]; then
    echo "Your database backup is safe at: $BACKUP_FILE"
  fi
  echo "To roll back code: git checkout ${PREV_COMMIT}"
  exit 1
fi

# 5. Restart systemd service and verify /api/health
echo "[5/5] Restarting systemd service (${SERVICE_NAME})..."
run_systemctl restart "$SERVICE_NAME"
sleep 2

if run_systemctl is-active --quiet "$SERVICE_NAME"; then
  echo "  -> Service '${SERVICE_NAME}' is active and running."
else
  echo "ERROR: Service '${SERVICE_NAME}' failed to start!"
  run_systemctl status "$SERVICE_NAME" --no-pager || true
  exit 1
fi

if command -v curl >/dev/null 2>&1; then
  HEALTH_OK=0
  HEALTH_URL="http://127.0.0.1:${APP_PORT}/api/health"
  for attempt in 1 2 3 4 5; do
    HEALTH_BODY="$(curl -sS -m 3 -w '\n%{http_code}' "$HEALTH_URL" 2>/dev/null || true)"
    HTTP_CODE="$(echo "$HEALTH_BODY" | tail -n 1)"
    JSON_BODY="$(echo "$HEALTH_BODY" | sed '$d')"
    if [ "$HTTP_CODE" = "200" ] && echo "$JSON_BODY" | grep -q '"status":"ok"'; then
      HEALTH_OK=1
      echo "  -> Health check passed (${HEALTH_URL}): HTTP 200 (status=ok)"
      break
    fi
    sleep 2
  done
  if [ "$HEALTH_OK" -ne 1 ]; then
    echo "WARNING: Health check did not report status=ok at ${HEALTH_URL} (last HTTP=${HTTP_CODE:-000})."
    echo "  -> Check logs: sudo journalctl -u ${SERVICE_NAME} -n 50 --no-pager"
  fi
fi

echo ""
echo "=== Update Complete! (${PREV_COMMIT} -> ${NEW_COMMIT}) ==="
if [ -n "$BACKUP_FILE" ]; then
  echo "Pre-update DB backup: $BACKUP_FILE"
fi

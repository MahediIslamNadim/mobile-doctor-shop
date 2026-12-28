#!/usr/bin/env bash
set -euo pipefail

# Mobile Doctor — Ubuntu VPS One-Shot Setup (NO Docker: Node.js + systemd + Nginx)
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="${SUDO_USER:-$USER}"
SERVICE_NAME="mobile-doctor"
APP_PORT="${PORT:-3000}"

echo "=== Mobile Doctor Ubuntu VPS Setup (No Docker) ==="
echo "App directory: $APP_DIR"

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 18 ]; then
  echo "[1/5] Installing Node.js 20 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
else
  echo "[1/5] Node.js already installed: $(node -v)"
fi

if ! command -v nginx >/dev/null 2>&1; then
  echo "[2/5] Installing Nginx..."
  sudo apt-get update -y
  sudo apt-get install -y nginx
else
  echo "[2/5] Nginx already installed."
fi

if [ ! -f "$APP_DIR/.env.local" ]; then
  echo "[3/5] Creating .env.local..."
  read -rsp "Enter OWNER_PASSWORD for Mobile Doctor login: " OWNER_PWD
  echo ""
  if [ -z "$OWNER_PWD" ]; then
    echo "ERROR: OWNER_PASSWORD cannot be empty."
    exit 1
  fi
  SESSION_SEC="$(openssl rand -hex 32)"
  cat > "$APP_DIR/.env.local" <<EOF
OWNER_PASSWORD=${OWNER_PWD}
SESSION_SECRET=${SESSION_SEC}
DATA_DIR=./data
PORT=${APP_PORT}
EOF
  chmod 600 "$APP_DIR/.env.local"
else
  echo "[3/5] .env.local already exists (keeping existing credentials)."
fi

echo "[4/5] Installing npm packages and building production app..."
cd "$APP_DIR"
npm install
npm run build
mkdir -p "$APP_DIR/data/backups" "$APP_DIR/data/uploads"

echo "[5/5] Configuring systemd service ($SERVICE_NAME)..."
NPM_BIN="$(command -v npm)"
sudo tee "/etc/systemd/system/${SERVICE_NAME}.service" >/dev/null <<EOF
[Unit]
Description=Mobile Doctor Shop Management Web App
After=network.target

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${APP_DIR}
Environment=NODE_ENV=production
Environment=PORT=${APP_PORT}
ExecStart=${NPM_BIN} run start -- -H 127.0.0.1 -p ${APP_PORT}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable "${SERVICE_NAME}"
sudo systemctl restart "${SERVICE_NAME}"

sudo tee "/etc/nginx/sites-available/${SERVICE_NAME}" >/dev/null <<EOF
server {
    listen 80;
    server_name _;
    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF

sudo ln -sf "/etc/nginx/sites-available/${SERVICE_NAME}" "/etc/nginx/sites-enabled/${SERVICE_NAME}"
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

echo ""
echo "=== DONE! Mobile Doctor is now running 24/7 ==="
echo "Check status: sudo systemctl status ${SERVICE_NAME}"
echo "Open in browser: http://YOUR_VPS_IP/"
echo "For HTTPS with a domain, run: sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d yourdomain.com"

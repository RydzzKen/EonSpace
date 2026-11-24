#!/usr/bin/env bash
# Pasang EonSpace Bot sebagai systemd service.
# Jalankan dari mana saja:  sudo ./deploy/install.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
RUN_USER="${SUDO_USER:-$(id -un)}"
NODE_BIN="$(command -v node || true)"

UNIT_SRC="$SCRIPT_DIR/eonspace.service.in"
UNIT_DST="/etc/systemd/system/eonspace.service"
ENV_DIR="/etc/eonspace"
ENV_DST="$ENV_DIR/eonspace.env"
ENV_SRC="$SCRIPT_DIR/eonspace.env.example"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "❌ Jalankan dengan sudo: sudo $0" >&2
  exit 1
fi

if [[ -z "$NODE_BIN" ]]; then
  echo "❌ 'node' tidak ditemukan di PATH. Install Node.js >= 20 dulu." >&2
  exit 1
fi

if [[ ! -d "$APP_DIR/node_modules" ]]; then
  echo "⚠️  node_modules belum ada. Jalankan dulu: cd $APP_DIR && npm install" >&2
fi

if [[ "$RUN_USER" == "root" ]]; then
  echo "⚠️  Tidak mendeteksi user non-root. Set manual: sudo RUN_USER=namauser $0" >&2
  exit 1
fi

echo "→ App dir : $APP_DIR"
echo "→ Run user: $RUN_USER"
echo "→ Node    : $NODE_BIN"

install -d -m 0755 "$ENV_DIR"
if [[ ! -f "$ENV_DST" ]]; then
  install -m 0600 -o root -g root "$ENV_SRC" "$ENV_DST"
  echo "→ Env dibuat: $ENV_DST (isi BOT_TOKEN & OWNER_ID dulu!)"
else
  chmod 0600 "$ENV_DST"
  echo "→ Env sudah ada, tidak ditimpa: $ENV_DST"
fi

sed -e "s|%APP_DIR%|$APP_DIR|g" \
    -e "s|%RUN_USER%|$RUN_USER|g" \
    -e "s|%NODE_BIN%|$NODE_BIN|g" \
    "$UNIT_SRC" > "$UNIT_DST"
chmod 0644 "$UNIT_DST"

systemctl daemon-reload
systemctl enable eonspace.service

if grep -q '^BOT_TOKEN=ganti_dengan_token_bot$' "$ENV_DST"; then
  echo
  echo "⚠️  BOT_TOKEN belum diisi. Service di-enable tapi belum dijalankan."
  echo "    Edit dulu: sudo nano $ENV_DST"
  echo "    Lalu    : sudo systemctl restart eonspace"
  exit 0
fi

systemctl restart eonspace.service
sleep 1
systemctl --no-pager --full status eonspace.service || true

echo
echo "✅ Selesai. Perintah berguna:"
echo "   sudo systemctl status eonspace"
echo "   sudo systemctl restart eonspace"
echo "   sudo journalctl -u eonspace -f"

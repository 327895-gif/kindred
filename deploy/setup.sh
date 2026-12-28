#!/usr/bin/env bash
# hellosame server setup for a fresh Ubuntu 24.04 server. Run as root:  bash deploy/setup.sh
# What it does: installs Node 24, makes a 'hellosame' user, puts the app in /opt/hellosame, data in /var/lib/hellosame,
# installs the service + nightly backup, and a firewall that allows ONLY ssh (the site is reached through Cloudflare Tunnel,
# so no web port is open to the internet at all).
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root (sudo bash deploy/setup.sh)"; exit 1; }
SRC="$(cd "$(dirname "$0")/.." && pwd)"
apt-get update -y && apt-get install -y curl ca-certificates gnupg ufw rsync unattended-upgrades
if ! command -v node >/dev/null || ! node -v | grep -q '^v24'; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && apt-get install -y nodejs
fi
id hellosame >/dev/null 2>&1 || useradd --system --home /var/lib/hellosame --shell /usr/sbin/nologin hellosame
mkdir -p /opt/hellosame /var/lib/hellosame/data /var/lib/hellosame/backups /etc/hellosame
rsync -a --delete --exclude node_modules --exclude .git --exclude data --exclude .models "$SRC"/ /opt/hellosame/
cd /opt/hellosame && npm ci --omit=dev
chown -R hellosame:hellosame /var/lib/hellosame && chown -R root:root /opt/hellosame
mkdir -p /var/lib/hellosame/models && chown hellosame:hellosame /var/lib/hellosame/models
[ -f /etc/hellosame/hellosame.env ] || { cp deploy/hellosame.env.example /etc/hellosame/hellosame.env; echo "MODELS_DIR=/var/lib/hellosame/models" >> /etc/hellosame/hellosame.env; echo ">> Edit /etc/hellosame/hellosame.env now (keys), then run: systemctl restart hellosame"; }
chmod 600 /etc/hellosame/hellosame.env
cp deploy/hellosame.service deploy/hellosame-backup.service deploy/hellosame-backup.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now hellosame hellosame-backup.timer
ufw default deny incoming && ufw default allow outgoing && ufw allow OpenSSH && ufw --force enable
dpkg-reconfigure -f noninteractive unattended-upgrades
sleep 2; curl -fsS localhost:3001/api/health && echo " <- hellosame is running locally. Next: Cloudflare Tunnel (docs/LAUNCH.md step 5)."

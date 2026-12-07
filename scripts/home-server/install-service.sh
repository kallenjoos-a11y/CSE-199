#!/usr/bin/env bash
#
# Installs BeThere as a systemd service so it starts at boot and restarts
# itself if it crashes. Run once, after ./scripts/home-server/deploy.sh:
#
#   ./scripts/home-server/install-service.sh
#
# It runs as your own user (not root), listens only on this laptop
# (127.0.0.1:5069), and keeps the database in ~/bethere/data/bethere.db.
# Tailscale Serve is what makes it reachable from your phone over HTTPS.

set -euo pipefail

install_root="${BETHERE_HOME:-$HOME/bethere}"
dotnet_path="$(command -v dotnet)"

if [ ! -f "$install_root/app/BeThere.dll" ]; then
  echo "No build found in $install_root/app. Run ./scripts/home-server/deploy.sh first." >&2
  exit 1
fi

mkdir -p "$install_root/data"

echo "==> Writing /etc/systemd/system/bethere.service (you may be asked for your password)"
sudo tee /etc/systemd/system/bethere.service >/dev/null <<UNIT
[Unit]
Description=BeThere test server
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
WorkingDirectory=$install_root/app
ExecStart=$dotnet_path $install_root/app/BeThere.dll
Restart=always
RestartSec=5
Environment=ASPNETCORE_ENVIRONMENT=Production
Environment=ASPNETCORE_URLS=http://127.0.0.1:5069
Environment="ConnectionStrings__MeetDatabase=Data Source=$install_root/data/bethere.db"
Environment=SeedDemoData=true
Environment=DOTNET_NOLOGO=1

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now bethere
sleep 3
systemctl --no-pager --lines=5 status bethere || true

echo
echo "==> Checking the site answers on this laptop"
if curl -fsS http://127.0.0.1:5069/bt/meet/code/FALL >/dev/null; then
  echo "OK: BeThere is running at http://127.0.0.1:5069"
else
  echo "Not answering yet. See the logs with: journalctl -u bethere -n 50"
fi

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
#
# It also creates ~/bethere/data/push.env the first time: the web push (VAPID)
# keys that let BeThere send alerts to phones while the app is closed. That
# file is private to this laptop and is never committed. Running this script
# again keeps the existing keys, so phones stay subscribed.

set -euo pipefail

install_root="${BETHERE_HOME:-$HOME/bethere}"
dotnet_path="$(command -v dotnet)"

if [ ! -f "$install_root/app/BeThere.dll" ]; then
  echo "No build found in $install_root/app. Run ./scripts/home-server/deploy.sh first." >&2
  exit 1
fi

mkdir -p "$install_root/data"

push_env="$install_root/data/push.env"
if [ ! -f "$push_env" ]; then
  echo "==> Creating web push keys in $push_env"

  # Push services want a way to reach whoever runs the server. Use the
  # laptop's Tailscale HTTPS address when there is one (Apple rejects
  # localhost addresses), or set BETHERE_PUSH_CONTACT to "mailto:you@example.com".
  contact="${BETHERE_PUSH_CONTACT:-}"
  if [ -z "$contact" ] && command -v tailscale >/dev/null; then
    dns_name="$(tailscale status --json 2>/dev/null | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -n 1)"
    if [ -n "$dns_name" ]; then contact="https://$dns_name"; fi
  fi
  contact="${contact:-mailto:bethere-test@example.com}"

  (
    umask 077
    {
      echo "# BeThere web push keys. Keep this file private; do not commit it."
      echo "# Deleting it and running install-service.sh again makes new keys,"
      echo "# and every phone then has to turn alerts on again."
      dotnet "$install_root/app/BeThere.dll" --generate-vapid-keys
      echo "WebPush__Subject=$contact"
    } > "$push_env"
  )
  echo "    Push contact: $contact"
else
  echo "==> Keeping the existing web push keys in $push_env"
fi

# The Claude or Gemini API key for reading paper schedules (docs/ai-schedule-reader.md).
# Created empty and private; BeThere works without it, and the Import tab
# says the reader is not set up until a key is added.
ai_env="$install_root/data/ai.env"
if [ ! -f "$ai_env" ]; then
  echo "==> Creating $ai_env (add your Anthropic API key there to read paper schedules)"
  (
    umask 077
    {
      echo "# BeThere schedule reader. Keep this file private; do not commit it."
      echo "# Remove the # in front of ONE option and paste your key after the =,"
      echo "# then: sudo systemctl restart bethere"
      echo "#"
      echo "# Claude (paid, for real schedules):"
      echo "# ANTHROPIC_API_KEY=sk-ant-..."
      echo "#"
      echo "# Gemini free tier (sample schedules only: Google may use what you send):"
      echo "# ScheduleReader__Provider=Gemini"
      echo "# GEMINI_API_KEY=..."
      echo "#"
      echo "# Optional: another model, or a thinking level (low, medium, high)."
      echo "# Defaults: Claude high, Gemini low (faster)."
      echo "# ScheduleReader__Model=claude-sonnet-5-5"
      echo "# ScheduleReader__Effort=medium"
    } > "$ai_env"
  )
fi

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
EnvironmentFile=-$push_env
EnvironmentFile=-$ai_env

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable bethere
sudo systemctl restart bethere
sleep 3
systemctl --no-pager --lines=5 status bethere || true

echo
echo "==> Checking the site answers on this laptop"
if curl -fsS http://127.0.0.1:5069/bt/meet/code/FALL >/dev/null; then
  echo "OK: BeThere is running at http://127.0.0.1:5069"
else
  echo "Not answering yet. See the logs with: journalctl -u bethere -n 50"
fi

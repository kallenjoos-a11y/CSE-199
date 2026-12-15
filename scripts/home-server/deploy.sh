#!/usr/bin/env bash
#
# Builds BeThere and (re)starts it on the home server.
#
# Run it from anywhere inside the repository:
#   ./scripts/home-server/deploy.sh          # build what is checked out now
#   ./scripts/home-server/deploy.sh --pull   # first get the latest main from GitHub
#
# What it does:
#   1. (with --pull) switches to main and downloads the newest commits.
#   2. Builds the React frontend into frontend/dist.
#   3. Publishes the .NET API into ~/bethere/app and copies the frontend into
#      ~/bethere/app/wwwroot, so the API serves the whole site on one port.
#   4. Restarts the bethere service if it is installed. A service installed
#      before web push existed is rewritten once by install-service.sh, which
#      also creates the push keys.
#
# The database lives in ~/bethere/data and is never touched by this script.

set -euo pipefail

repo_root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
install_root="${BETHERE_HOME:-$HOME/bethere}"
app_dir="$install_root/app"
new_app_dir="$install_root/app.new"

cd "$repo_root"

if [ "${1:-}" = "--pull" ]; then
  echo "==> Getting the latest main from GitHub"
  git checkout main
  git pull --ff-only
fi

echo "==> Building the frontend"
npm --prefix frontend ci
npm --prefix frontend run build

echo "==> Publishing the API"
rm -rf "$new_app_dir"
dotnet publish backend/BeThere/BeThere.csproj -c Release -o "$new_app_dir"

echo "==> Adding the frontend to the API's wwwroot folder"
mkdir -p "$new_app_dir/wwwroot"
cp -r frontend/dist/. "$new_app_dir/wwwroot/"

echo "==> Swapping in the new build"
mkdir -p "$install_root/data"
rm -rf "$install_root/app.old"
if [ -d "$app_dir" ]; then mv "$app_dir" "$install_root/app.old"; fi
mv "$new_app_dir" "$app_dir"

if [ -f /etc/systemd/system/bethere.service ] &&
  ! grep -q 'ai.env' /etc/systemd/system/bethere.service; then
  # Services installed before web push or the schedule reader existed don't
  # load push.env or ai.env yet.
  echo "==> Updating the bethere service (web push keys and schedule reader key)"
  "$repo_root/scripts/home-server/install-service.sh"
elif [ -f /etc/systemd/system/bethere.service ]; then
  echo "==> Restarting the bethere service (you may be asked for your password)"
  sudo systemctl restart bethere
  sleep 2
  systemctl --no-pager --lines=0 status bethere || true
else
  echo "==> Built. The bethere service is not installed yet; run ./scripts/home-server/install-service.sh"
fi

rm -rf "$install_root/app.old"
echo "==> Done. Commit: $(git rev-parse --short HEAD)"

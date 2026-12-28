#!/bin/bash
# Installs or updates the dashboard on a Raspberry Pi. Safe to run again.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
fail() { echo "Error: $*" >&2; exit 1; }

[ "$(id -u)" != 0 ] || fail "run as your normal user, without sudo"
[ "$root" = "$HOME/monitor" ] || fail "the project must be in $HOME/monitor (it is in $root)"
[ "$(uname -m)" = aarch64 ] || fail "needs the 64-bit Raspberry Pi OS"
for tool in node npm chromium curl openssl; do
  command -v "$tool" >/dev/null || fail "$tool is not installed"
done
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 24 ] || fail "needs Node.js 24 or later"

cd "$root"
npm ci --no-audit --no-fund
npm run build

if [ ! -e .env ]; then
  (umask 077 && sed "s/^MONITOR_TOKEN=.*/MONITOR_TOKEN=$(openssl rand -hex 24)/" .env.example > .env)
  echo "Created .env with a new access token."
fi

mkdir -p ~/.config/systemd/user ~/.config/autostart
cp deploy/monitor.service ~/.config/systemd/user/
cat > ~/.config/autostart/monitor-kiosk.desktop <<DESKTOP
[Desktop Entry]
Type=Application
Name=Monitor dashboard
Exec=/bin/bash $root/deploy/kiosk.sh
DESKTOP

# Lets kiosk.sh hide the mouse cursor.
command -v wtype >/dev/null || sudo apt-get install -y --no-install-recommends wtype
rc=~/.config/labwc/rc.xml
if [ ! -e "$rc" ]; then
  mkdir -p ~/.config/labwc
  cp deploy/labwc-rc.xml "$rc"
elif ! grep -q HideCursor "$rc"; then
  echo "Note: to hide the mouse cursor, add the keybind from deploy/labwc-rc.xml to $rc"
fi

# The dashboard decides when to rest: the system must not cut the video signal.
sudo raspi-config nonint do_blanking 1
sudo loginctl enable-linger "$USER"
systemctl --user daemon-reload
systemctl --user enable monitor.service
systemctl --user restart monitor.service

# An open browser would keep the old pages; kiosk.sh opens it again.
pkill -f "user-data-dir=$HOME/.local/state/monitor/chromium" || true
echo "Installed. If the dashboard is not on the display yet, reboot the Pi."

#!/bin/bash
# Keeps the dashboard open full screen for as long as the desktop session lives.
cd "$(dirname "$0")/.." || exit 1
port=$(sed -n 's/^PORT=\([0-9]\+\).*/\1/p' .env 2>/dev/null)
url="http://localhost:${port:-8080}/"
profile="$HOME/.local/state/monitor/chromium"

while [ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]; do
  until curl -fs -o /dev/null --max-time 2 "$url"; do sleep 1; done
  # password-store=basic: with automatic login the keyring stays locked, and
  # Chromium would wait for it forever, showing a blank page.
  chromium --kiosk --ozone-platform=wayland --user-data-dir="$profile" \
    --password-store=basic --no-first-run --noerrdialogs --hide-crash-restore-bubble \
    --disable-features=Translate "$url" >/dev/null 2>&1
  sleep 2
done

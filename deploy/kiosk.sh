#!/bin/bash
# Keeps the dashboard open full screen for as long as the desktop session lives.
cd "$(dirname "$0")/.." || exit 1
port=$(sed -n 's/^PORT=\([0-9]\+\).*/\1/p' .env 2>/dev/null)
url="http://localhost:${port:-8080}/"
profile="$HOME/.local/state/monitor/chromium"

# The page hides the mouse cursor only once the mouse moves over it. Until then the
# window manager draws it, even with no mouse connected, so ask it to stop.
hide_cursor() {
  for delay in 0 3 5 10 20; do
    sleep "$delay"
    wtype -M logo -M alt -M ctrl -k h -m ctrl -m alt -m logo
  done
}

while [ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]; do
  until curl -fs -o /dev/null --max-time 2 "$url"; do sleep 1; done
  hide_cursor &
  # password-store=basic: with automatic login the keyring stays locked, and
  # Chromium would wait for it forever, showing a blank page.
  chromium --kiosk --ozone-platform=wayland --user-data-dir="$profile" \
    --password-store=basic --no-first-run --noerrdialogs --hide-crash-restore-bubble \
    --disable-features=Translate "$url" >/dev/null 2>&1
  sleep 2
done

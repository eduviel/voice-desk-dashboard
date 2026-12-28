# Raspberry Pi setup

Needs a Raspberry Pi 4 with the 64-bit Raspberry Pi OS (desktop version), automatic login, and Node.js 24 or later.

1. Put the project in `~/monitor`.
2. Run `~/monitor/deploy/install.sh`, then reboot.

To update, get the new code and run `install.sh` again.

## Useful commands

| Task | Command |
|---|---|
| See the server's status | `systemctl --user status monitor` |
| Read its log | `journalctl _SYSTEMD_USER_UNIT=monitor.service` |
| Restart it | `systemctl --user restart monitor` |
| Rest | `curl -X POST localhost:8080/api/commands -H 'content-type: application/json' -d '{"type":"rest"}'` |

## From another device

Other devices need the `MONITOR_TOKEN` value from `~/monitor/.env`. Open `http://monitor.local:8080/?token=...` once in a browser, or send it as an `Authorization: Bearer` header. Traffic on the local network is not encrypted, so use it only on a network you trust.

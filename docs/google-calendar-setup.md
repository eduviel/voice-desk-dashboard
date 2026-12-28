# Google Calendar setup

The Pi reads one calendar through a service account: a robot user that sees only what you share with it.

1. In the [Google Cloud console](https://console.cloud.google.com), create a project, for example `monitor`. No billing is needed.
2. Go to **APIs & Services → Library**, find **Google Calendar API**, and select **Enable**.
3. Go to **IAM & Admin → Service Accounts** and select **Create service account**. Name it `monitor` and give it no roles.
4. Open the account, then **Keys → Add key → Create new key → JSON**. A file is downloaded. Treat it like a password.
5. Copy the account's email address, which ends in `.iam.gserviceaccount.com`.
6. In [Google Calendar](https://calendar.google.com), open the calendar's **Settings and sharing**. Under **Share with specific people**, add that address with **See all event details**.
7. On the same page, under **Integrate calendar**, copy the **Calendar ID**. For your main calendar it is your email address.
8. On the Pi, save the key as `~/monitor/secrets/google.json`, run `chmod 600` on it, and set `GOOGLE_CALENDAR_ID` in `~/monitor/.env`.
9. Restart with `systemctl --user restart monitor`.

If the screen still says "Agenda indisponível", the reason is in the log: `journalctl _SYSTEMD_USER_UNIT=monitor.service`.

To revoke access, stop sharing the calendar with the service account or delete its key.

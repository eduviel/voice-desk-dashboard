# Voice Desk Dashboard

A voice-controlled desk dashboard: a 10.1" car monitor driven by a Raspberry Pi 4, with Alexa as the remote.

![Calendar screen with the next appointment, a countdown, and the month](docs/images/calendar.png)

> **Status: in progress.** The dashboard runs on the Pi and shows a real Google Calendar, including events added by voice. Next: switching screens by voice, through Matter.

## Try it

Needs Node.js 24 or later.

```
npm ci
npm run demo
```

Then open http://localhost:8080. To switch screens:

```
curl -X POST localhost:8080/api/commands -H 'content-type: application/json' -d '{"type":"show","screen":"relogio"}'
```

Other commands are `{"type":"rest"}`, `{"type":"wake"}`, and the `calendario` screen.

## What it does

- Shows the next appointment with a live countdown, plus upcoming events and the month.
- Picks up events added by voice through Alexa and Google Calendar within seconds.
- Switches screens, rests, or wakes over HTTP. *Voice commands are in progress.*
- Keeps showing the last known events during an outage, and says how old they are.
- Runs in demo mode with fictional events, with no Raspberry Pi, Alexa, or Google account needed.

## Architecture

```
You → Alexa → Google Calendar ──(read-only)──┐
                                             ▼
You → Alexa ──Matter──┐               ┌────────────┐
PC ───────────HTTP────┴─────────────→ │ Pi server  │ → full-screen browser
                                      └────────────┘
```

## Key decisions

- **Matter over the local network** for voice commands: no custom Alexa skill and no port exposed to the internet. Each command is a virtual outlet triggered by an Alexa routine.
- **Read-only calendar access:** Alexa writes events; the Pi only displays them.
- **One command core:** Matter and HTTP are thin inputs to the same logic.
- **Screens as folders:** each screen is a self-contained web page.
- **Resting is a black page**, not a cut signal: this monitor shows a bright blue "no signal" screen otherwise ([details](docs/hardware-validation.md)).
- **TypeScript throughout**, in a single repository. Node.js runs it directly, and only the screens need a build.

## Set it up

- [Raspberry Pi](docs/raspberry-pi.md)
- [Google Calendar](docs/google-calendar-setup.md)

To add a screen, create a folder in `screens/` with a `screen.json`, an `index.html`, and a `main.ts`. The server finds it on the next start.

## Development

```
npm test
npm run typecheck
```

The [design document](docs/superpowers/specs/2026-12-28-monitor-design.md) and the [implementation plan](docs/superpowers/plans/2026-12-28-monitor.md) are in Portuguese.

## License

[MIT](LICENSE)

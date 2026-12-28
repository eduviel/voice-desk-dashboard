# Monitor

A voice-controlled desk dashboard: a 10.1" car monitor driven by a Raspberry Pi 4, with Alexa as the remote.

> **Status: in progress.** The screens and demo mode work. Google Calendar, Alexa, and display control are still to come.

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

## What the first version will do

- Show the next appointment with a live countdown, plus upcoming events and the month.
- Pick up events added by voice through Alexa and Google Calendar.
- Switch screens, rest, or wake the display by voice or over HTTP.
- Run in demo mode with fictional events, with no Raspberry Pi, Alexa, or Google account needed.

## Architecture

```
You → Alexa → Google Calendar ──(read-only)──┐
                                             ▼
You → Alexa ──Matter──┐               ┌────────────┐
PC ───────────HTTP────┴─────────────→ │ Pi server  │ → full-screen browser
                                      └────────────┘ → display on/off
```

## Key decisions

- **Matter over the local network** for voice commands: no custom Alexa skill and no port exposed to the internet. Each command is a virtual outlet triggered by an Alexa routine.
- **Read-only calendar access:** Alexa writes events; the Pi only displays them.
- **One command core:** Matter and HTTP are thin inputs to the same logic.
- **Screens as folders:** each screen is a self-contained web page.
- **TypeScript throughout**, in a single repository.

See the [design document](docs/superpowers/specs/2026-12-28-monitor-design.md) (in Portuguese) for details.

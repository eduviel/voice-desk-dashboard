# Hardware validation

Tested on 2026-12-28 with a Raspberry Pi 4 Model B (8 GB), Raspberry Pi OS 64-bit (Debian 13), and a Yieqin 210E HD 10.1" monitor.

| Question | Result |
|---|---|
| Video mode | Accepts 1280×720 at 60 Hz, sharp. The monitor reports generic controller data, so the panel's native resolution is unconfirmed. |
| Does it go dark without a signal? | No. It shows a blue "no signal" screen, still there after 1 minute. |
| Can it be controlled over HDMI (DDC/CI)? | No, it does not answer. |

**Consequence:** resting keeps the signal on and shows a fully black page. The backlight stays on. Turning it off for real would need cutting the monitor's power with a relay or smart plug.

Alexa writes events added by voice to Google Calendar: confirmed.

Alexa pairs with the Pi's virtual Matter outlets, and routines switch screens through them: confirmed.

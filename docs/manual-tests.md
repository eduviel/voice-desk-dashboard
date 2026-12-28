# Manual tests

What automated tests cannot cover. Run these on the Pi after changes to deployment, Matter, or Google Calendar.

| Test | Expected |
|---|---|
| Rest and wake five times | Black page, then the last screen, every time |
| Rest, then reboot the Pi | The dashboard comes back still resting |
| Kill the server process | The server restarts and the page reconnects by itself |
| Rest for 10 minutes | The display stays black |
| Add an event by voice, then delete it | It appears and disappears within 30 seconds of reaching Google Calendar |
| Say each routine's phrase | The screen changes within 2 seconds |
| Turn off every outlet in the Alexa app | Nothing changes |
| Reboot the Pi, then use a routine | It works without pairing again |

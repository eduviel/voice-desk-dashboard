# Alexa setup

The Pi appears in Alexa as a Matter bridge with one virtual outlet per command. A routine connects each phrase to its outlet.

You need an Echo that works as a Matter controller, on the same local network as the Pi. Only Alexa has been tested, but other Matter controllers should work too.

## Pair

1. On the Pi, check that `~/monitor/.env` has `MATTER=on`, and restart with `systemctl --user restart monitor`.
2. Run `cd ~/monitor && npm run pair` to show the QR code. Keep it private.
3. In the Alexa app, go to **Devices → + → Add device**, choose **Matter**, and scan the code. Accept the warning about an uncertified device.

## Create the routines

For each row, create a routine in the Alexa app with the phrase as its trigger and the outlet set to **On** as its action.

| Phrase | Outlet |
|---|---|
| Alexa, descansar | Descansar |
| Alexa, acordar | Acordar |
| Alexa, calendário | Calendário |
| Alexa, relógio | Relógio |

If Alexa answers with a built-in feature instead, use a longer phrase, such as "mostrar calendário".

The outlets work like buttons: they turn themselves off after a second. Turning one off does nothing, so "turn everything off" does not affect the dashboard.

## Good to know

- The bridge uses port 5540, the only one Alexa looks at. Another Matter device on the same Pi would conflict with it.
- New screens show up as new outlets, without pairing again.
- To pair again, remove the bridge in the Alexa app. It gets a new code within seconds, which `npm run pair` shows.

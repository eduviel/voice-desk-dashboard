import type { CalendarSnapshot } from "../../server/calendar/types.ts";
import { subscribe } from "../_shared/live.ts";
import { buildView } from "./model.ts";
import { render } from "./render.ts";

let snapshot: CalendarSnapshot | undefined;
let shown = "";

function update(): void {
  if (!snapshot) return;
  const view = buildView(snapshot, new Date());
  const next = JSON.stringify(view);
  if (next === shown) return;
  shown = next;
  render(document.body, view);
}

subscribe<CalendarSnapshot>("calendar", (value) => {
  snapshot = value;
  update();
});
setInterval(update, 1000);

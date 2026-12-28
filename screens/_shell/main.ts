import { subscribe } from "../_shared/live.ts";

const frame = document.querySelector<HTMLIFrameElement>("#screen")!;
let current = "";

subscribe<{ screen: string; resting: boolean }>("state", ({ screen, resting }) => {
  if (screen !== current) {
    current = screen;
    frame.src = `/screens/${encodeURIComponent(screen)}/`;
  }
  frame.hidden = resting;
});

import { join } from "node:path";
import { DemoSource } from "./calendar/demo.ts";
import { CalendarService } from "./calendar/service.ts";
import type { CalendarSource } from "./calendar/types.ts";
import { loadConfig } from "./config.ts";
import { Core } from "./core/core.ts";
import { SimulatedDisplay } from "./display/display.ts";
import { buildApp } from "./http/app.ts";
import { discoverScreens } from "./screens.ts";

const root = join(import.meta.dirname, "..");
const config = loadConfig(process.env, process.argv);
const screens = await discoverScreens(join(root, "screens"));

const core = new Core({
  screens: screens.map((screen) => screen.id),
  defaultScreen: "calendario",
  statePath: join(config.dataDir, "state.json"),
  display: new SimulatedDisplay(),
});
await core.start();

const noCalendar: CalendarSource = { fetch: () => Promise.reject(new Error("no calendar configured")) };
const calendar = new CalendarService({
  source: config.demo ? new DemoSource(config.timezone) : noCalendar,
  cachePath: join(config.dataDir, "calendar.json"),
  timezone: config.timezone,
});
await calendar.start();

const app = buildApp({
  core,
  screens,
  staticDir: join(root, "dist/screens"),
  token: config.token,
  topics: { calendar },
});
await app.listen({ host: config.host, port: config.port });
console.log(`Monitor running at http://localhost:${config.port}${config.demo ? " (demo)" : ""}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    calendar.stop();
    void app.close().then(() => process.exit(0));
  });
}

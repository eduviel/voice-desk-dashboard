import { join } from "node:path";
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
  defaultScreen: "relogio",
  statePath: join(config.dataDir, "state.json"),
  display: new SimulatedDisplay(),
});
await core.start();

const app = buildApp({ core, screens, staticDir: join(root, "dist/screens"), token: config.token });
await app.listen({ host: config.host, port: config.port });
console.log(`Monitor running at http://localhost:${config.port}${config.demo ? " (demo)" : ""}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}

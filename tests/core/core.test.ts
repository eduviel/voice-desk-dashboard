import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { Core, type State, UnknownScreenError } from "../../server/core/core.ts";
import { type Display, SimulatedDisplay } from "../../server/display/display.ts";
import { tempDir } from "../helpers/tmp.ts";

async function setup(opts: { statePath?: string; display?: Display; log?: (m: string) => void } = {}) {
  const statePath = opts.statePath ?? join(await tempDir(), "state.json");
  const display = new SimulatedDisplay();
  const core = new Core({
    screens: ["calendario", "relogio"],
    defaultScreen: "calendario",
    statePath,
    display: opts.display ?? display,
    log: opts.log,
  });
  await core.start();
  return { core, display, statePath };
}

test("starts awake on the default screen", async () => {
  const { core, display } = await setup();
  expect(core.state).toEqual({ screen: "calendario", resting: false });
  expect(display.calls).toEqual([true]);
});

test("show switches screen", async () => {
  const { core } = await setup();
  expect(await core.execute({ type: "show", screen: "relogio" })).toEqual({ screen: "relogio", resting: false });
});

test("rest turns display off and keeps screen", async () => {
  const { core, display } = await setup();
  await core.execute({ type: "show", screen: "relogio" });
  expect(await core.execute({ type: "rest" })).toEqual({ screen: "relogio", resting: true });
  expect(display.calls.at(-1)).toBe(false);
});

test("wake returns to last screen", async () => {
  const { core, display } = await setup();
  await core.execute({ type: "show", screen: "relogio" });
  await core.execute({ type: "rest" });
  expect(await core.execute({ type: "wake" })).toEqual({ screen: "relogio", resting: false });
  expect(display.calls.at(-1)).toBe(true);
});

test("show while resting wakes", async () => {
  const { core, display } = await setup();
  await core.execute({ type: "rest" });
  expect((await core.execute({ type: "show", screen: "calendario" })).resting).toBe(false);
  expect(display.calls.at(-1)).toBe(true);
});

test("unknown screen is rejected without side effects", async () => {
  const { core, display } = await setup();
  await core.execute({ type: "rest" });
  const calls = display.calls.length;
  await expect(core.execute({ type: "show", screen: "nada" })).rejects.toThrow(UnknownScreenError);
  expect(core.state).toEqual({ screen: "calendario", resting: true });
  expect(display.calls).toHaveLength(calls);
});

test("repeating a command drives the display again", async () => {
  const { core, display } = await setup();
  await core.execute({ type: "rest" });
  await core.execute({ type: "rest" });
  expect(display.calls).toEqual([true, false, false]);
});

test("rest survives restart", async () => {
  const { core, statePath } = await setup();
  await core.execute({ type: "rest" });
  const again = await setup({ statePath });
  expect(again.core.state.resting).toBe(true);
  expect(again.display.calls).toEqual([false]);
});

test("corrupt state file falls back", async () => {
  const statePath = join(await tempDir(), "state.json");
  await writeFile(statePath, "{oops");
  const { core } = await setup({ statePath });
  expect(core.state).toEqual({ screen: "calendario", resting: false });
});

test("saved screen that no longer exists falls back but keeps resting", async () => {
  const statePath = join(await tempDir(), "state.json");
  await writeFile(statePath, JSON.stringify({ screen: "antiga", resting: true }));
  const { core } = await setup({ statePath });
  expect(core.state).toEqual({ screen: "calendario", resting: true });
});

test("display failure keeps the command", async () => {
  const log = vi.fn();
  const { core } = await setup({ log, display: { set: () => Promise.reject(new Error("no output")) } });
  expect((await core.execute({ type: "rest" })).resting).toBe(true);
  expect(log).toHaveBeenCalledWith(expect.stringContaining("no output"));
});

test("a state file that cannot be written does not block commands", async () => {
  const log = vi.fn();
  const blocker = join(await tempDir(), "file");
  await writeFile(blocker, "");
  const { core } = await setup({ log, statePath: join(blocker, "state.json") });
  expect((await core.execute({ type: "rest" })).resting).toBe(true);
  expect(log).toHaveBeenCalled();
});

test("commands run in arrival order", async () => {
  const seen: boolean[] = [];
  const { core } = await setup({
    display: {
      async set(on) {
        await new Promise((r) => setTimeout(r, on ? 1 : 15));
        seen.push(on);
      },
    },
  });
  await Promise.all([core.execute({ type: "rest" }), core.execute({ type: "wake" })]);
  expect(seen).toEqual([true, false, true]);
  expect(core.state.resting).toBe(false);
});

test("onChange fires and unsubscribes", async () => {
  const { core } = await setup();
  const states: State[] = [];
  const off = core.onChange((s) => states.push(s));
  await core.execute({ type: "rest" });
  off();
  await core.execute({ type: "wake" });
  expect(states).toEqual([{ screen: "calendario", resting: true }]);
});

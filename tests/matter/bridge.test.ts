import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { ServerNode } from "@matter/main";
import { expect, onTestFinished, test, vi } from "vitest";
import type { Command } from "../../server/core/core.ts";
import { type Bridge, startBridge } from "../../server/matter/bridge.ts";
import { buildSwitches, type Switch } from "../../server/matter/switches.ts";
import { tempDir } from "../helpers/tmp.ts";

const screen = (id: string) => ({ id, name: id, voiceName: id });
const SWITCHES = buildSwitches([screen("relogio")]);
const PORT = 5597;

async function start(opts: { dir?: string; switches?: Switch[]; fail?: boolean; resetMs?: number } = {}) {
  const dir = opts.dir ?? (await tempDir());
  const onCommand = vi.fn(async (_: Command) => {
    if (opts.fail) throw new Error("boom");
  });
  const log = vi.fn();
  const bridge = await startBridge({
    switches: opts.switches ?? SWITCHES, onCommand, dataDir: dir, port: PORT, resetMs: opts.resetMs ?? 50, log,
  });
  let open = true;
  const close = async () => {
    if (open) await bridge.close();
    open = false;
  };
  onTestFinished(close);
  return { bridge, onCommand, log, dir, close };
}
const isOn = (bridge: Bridge, id: string) => bridge.endpoints.get(id)!.state.onOff.onOff;
const turn = (bridge: Bridge, id: string, onOff: boolean) => bridge.endpoints.get(id)!.set({ onOff: { onOff } });

test("pressing runs the command once and resets to off, every time", async () => {
  const { bridge, onCommand } = await start();
  for (const times of [1, 2]) {
    await turn(bridge, "screen-relogio", true);
    await vi.waitFor(() => expect(isOn(bridge, "screen-relogio")).toBe(false));
    expect(onCommand).toHaveBeenCalledTimes(times);
  }
  expect(onCommand).toHaveBeenLastCalledWith({ type: "show", screen: "relogio" });
});

test("turning off runs nothing", async () => {
  const { bridge, onCommand } = await start();
  await turn(bridge, "rest", false);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(onCommand).not.toHaveBeenCalled();
});

test("command failure is logged and still resets to off", async () => {
  const { bridge, log } = await start({ fail: true });
  await turn(bridge, "rest", true);
  await vi.waitFor(() => expect(isOn(bridge, "rest")).toBe(false));
  expect(log).toHaveBeenCalledWith(expect.stringContaining("boom"));
});

test("restart keeps pairing codes and endpoint numbers, even with a new screen added before the others", async () => {
  const first = await start();
  const codes = first.bridge.pairingCodes;
  const numbers = new Map([...first.bridge.endpoints].map(([id, e]) => [id, e.number]));
  await first.close();
  const second = await start({ dir: first.dir, switches: buildSwitches([screen("agenda"), screen("relogio")]) });
  expect(second.bridge.pairingCodes).toEqual(codes);
  for (const [id, number] of numbers) expect(second.bridge.endpoints.get(id)!.number).toBe(number);
  expect([...numbers.values()]).not.toContain(second.bridge.endpoints.get("screen-agenda")!.number);
});

test("a switch left on by a shutdown starts off without running its command", async () => {
  const first = await start({ resetMs: 60_000 });
  await turn(first.bridge, "rest", true);
  await first.close();
  const second = await start({ dir: first.dir });
  expect(isOn(second.bridge, "rest")).toBe(false);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(second.onCommand).not.toHaveBeenCalled();
});

test("each installation gets its own pairing code, saved for the owner only", async () => {
  const first = await start();
  const path = join(first.dir, "pairing.json");
  expect(JSON.parse(await readFile(path, "utf8"))).toEqual(first.bridge.pairingCodes);
  expect((await stat(path)).mode & 0o077).toBe(0);
  await first.close();
  const second = await start();
  expect(second.bridge.pairingCodes.manual).not.toBe(first.bridge.pairingCodes.manual);
  // 34970112332 is the public example code (passcode 20202021, discriminator 3840).
  expect([first.bridge.pairingCodes.manual, second.bridge.pairingCodes.manual]).not.toContain("34970112332");
});

test("after being removed from the voice assistant, it can be paired again without a restart", async () => {
  const { bridge, onCommand, dir } = await start();
  const before = bridge.pairingCodes.manual;
  // matter.js does this when the last controller removes the device.
  await (bridge.endpoints.get("rest")!.owner!.owner as ServerNode).erase();
  await vi.waitFor(async () => {
    expect(bridge.pairingCodes.manual).not.toBe(before);
    expect(JSON.parse(await readFile(join(dir, "pairing.json"), "utf8"))).toEqual(bridge.pairingCodes);
  });
  await turn(bridge, "rest", true);
  await vi.waitFor(() => expect(isOn(bridge, "rest")).toBe(false));
  expect(onCommand.mock.calls).toEqual([[{ type: "rest" }]]);
  expect(bridge.endpoints.get("rest")!.state.bridgedDeviceBasicInformation.nodeLabel).toBe("Descansar");
});

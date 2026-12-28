import { expect, test } from "vitest";
import { buildSwitches } from "../../server/matter/switches.ts";

const screen = (id: string, voiceName: string) => ({ id, name: voiceName, voiceName });

test("builds rest, wake and one switch per screen", () => {
  expect(buildSwitches([screen("calendario", "Calendário"), screen("relogio", "Relógio")])).toEqual([
    { id: "rest", name: "Descansar", command: { type: "rest" } },
    { id: "wake", name: "Acordar", command: { type: "wake" } },
    { id: "screen-calendario", name: "Calendário", command: { type: "show", screen: "calendario" } },
    { id: "screen-relogio", name: "Relógio", command: { type: "show", screen: "relogio" } },
  ]);
});

test.each([
  [[screen("a", "Relógio"), screen("b", "relógio")], /relógio/i],
  [[screen("a", "Descansar")], /Descansar/],
  [[screen("a", "x".repeat(33))], /32/],
  [[screen("a", " ")], /empty/],
])("rejects names a voice assistant could not tell apart or accept (%#)", (screens, message) => {
  expect(() => buildSwitches(screens)).toThrow(message);
});

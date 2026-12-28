import type { Command } from "../core/core.ts";
import type { ScreenInfo } from "../screens.ts";

/** One virtual outlet. Turning it on, usually from a voice routine, runs its command. */
export interface Switch {
  id: string;
  name: string;
  command: Command;
}

/** Matter does not allow longer device names. */
const MAX_NAME = 32;

export function buildSwitches(screens: ScreenInfo[]): Switch[] {
  const switches: Switch[] = [
    { id: "rest", name: "Descansar", command: { type: "rest" } },
    { id: "wake", name: "Acordar", command: { type: "wake" } },
    ...screens.map(({ id, voiceName }): Switch => ({
      id: `screen-${id}`,
      name: voiceName,
      command: { type: "show", screen: id },
    })),
  ];
  const seen = new Set<string>();
  for (const { name } of switches) {
    const spoken = name.trim().toLowerCase();
    if (!spoken) throw new Error("A voice name is empty");
    if (name.length > MAX_NAME) throw new Error(`Voice name is longer than ${MAX_NAME} characters: ${name}`);
    if (seen.has(spoken)) throw new Error(`Two switches share the voice name ${name}`);
    seen.add(spoken);
  }
  return switches;
}

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export interface ScreenInfo {
  id: string;
  name: string;
  voiceName: string;
}

/** Every folder in `dir` is a screen, except those starting with "_". */
export async function discoverScreens(dir: string): Promise<ScreenInfo[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const ids = entries.filter((e) => e.isDirectory() && !e.name.startsWith("_")).map((e) => e.name);
  return Promise.all(ids.sort().map((id) => readScreen(dir, id)));
}

async function readScreen(dir: string, id: string): Promise<ScreenInfo> {
  const path = join(dir, id, "screen.json");
  try {
    const { name, voiceName } = JSON.parse(await readFile(path, "utf8"));
    if (typeof name !== "string" || typeof voiceName !== "string") {
      throw new Error('"name" and "voiceName" must be text');
    }
    return { id, name, voiceName };
  } catch (error) {
    throw new Error(`Invalid screen file ${path}: ${(error as Error).message}`);
  }
}

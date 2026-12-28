import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/** Returns null when the file is missing, unreadable, or not what we expect. */
export async function readJson<T>(path: string, isValid: (v: unknown) => v is T): Promise<T | null> {
  try {
    const value: unknown = JSON.parse(await readFile(path, "utf8"));
    return isValid(value) ? value : null;
  } catch {
    return null;
  }
}

/** Writes through a temporary file, so a power cut never leaves half a file behind. */
export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, JSON.stringify(value), { mode: 0o600, flush: true });
  await rename(temporary, path);
}

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { discoverScreens } from "../server/screens.ts";
import { tempDir } from "./helpers/tmp.ts";

async function folder(files: Record<string, string>) {
  const dir = await tempDir();
  for (const [id, json] of Object.entries(files)) {
    await mkdir(join(dir, id));
    await writeFile(join(dir, id, "screen.json"), json);
  }
  return dir;
}

test("lists screens by id and ignores folders starting with _", async () => {
  const dir = await folder({
    relogio: '{"name":"Relógio","alexaName":"Relógio"}',
    agenda: '{"name":"Agenda","alexaName":"Agenda"}',
    _shell: "{}",
  });
  expect(await discoverScreens(dir)).toEqual([
    { id: "agenda", name: "Agenda", alexaName: "Agenda" },
    { id: "relogio", name: "Relógio", alexaName: "Relógio" },
  ]);
});

test.each(["{oops", '{"name":"X"}'])("invalid screen.json %s names the file in the error", async (json) => {
  await expect(discoverScreens(await folder({ quebrada: json }))).rejects.toThrow(/quebrada\/screen\.json/);
});

test("the real screens folder is valid", async () => {
  const ids = (await discoverScreens(join(import.meta.dirname, "../screens"))).map((s) => s.id);
  expect(ids).toContain("relogio");
});

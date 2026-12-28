import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { readJson, writeJson } from "../../server/core/json-file.ts";
import { tempDir } from "../helpers/tmp.ts";

const isBox = (v: unknown): v is { n: number } =>
  typeof v === "object" && v !== null && typeof (v as { n?: unknown }).n === "number";

test("round-trips a value, creating the folder and leaving no temporary files", async () => {
  const dir = join(await tempDir(), "nested");
  await writeJson(join(dir, "box.json"), { n: 7 });
  expect(await readJson(join(dir, "box.json"), isBox)).toEqual({ n: 7 });
  expect(await readdir(dir)).toEqual(["box.json"]);
});

test("missing file is null", async () => {
  expect(await readJson(join(await tempDir(), "nope.json"), isBox)).toBeNull();
});

test("broken JSON is null", async () => {
  const path = join(await tempDir(), "box.json");
  await writeFile(path, "{oops");
  expect(await readJson(path, isBox)).toBeNull();
});

test("invalid shape is null", async () => {
  const path = join(await tempDir(), "box.json");
  await writeFile(path, '{"n":"seven"}');
  expect(await readJson(path, isBox)).toBeNull();
});

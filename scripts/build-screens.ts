import { cp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";

const source = join(import.meta.dirname, "../screens");
const output = join(import.meta.dirname, "../dist/screens");

const folders = (await readdir(source, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && entry.name !== "_shared")
  .map((entry) => entry.name);

await rm(output, { recursive: true, force: true });
await cp(source, output, { recursive: true, filter: (path) => !/\.ts$|screen\.json$/.test(path) });
await build({
  entryPoints: folders.map((id) => ({ in: join(source, id, "main.ts"), out: `${id}/main` })),
  outdir: output,
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
});

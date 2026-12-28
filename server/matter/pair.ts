import { join } from "node:path";
import { QrCode } from "@matter/main/types";
import { loadConfig } from "../config.ts";
import { readJson } from "../core/json-file.ts";
import type { PairingCodes } from "./bridge.ts";

const isCodes = (v: unknown): v is PairingCodes =>
  typeof (v as PairingCodes | null)?.manual === "string" && typeof (v as PairingCodes).qr === "string";

const { dataDir } = loadConfig(process.env, []);
const codes = await readJson(join(dataDir, "pairing.json"), isCodes);
if (codes) {
  console.log(`${QrCode.get(codes.qr)}\nManual code: ${codes.manual}\n\nKeep this code private.`);
} else {
  console.error("No pairing code yet. Set MATTER=on in .env and start the server first.");
  process.exitCode = 1;
}

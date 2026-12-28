import "./library.ts";
import { join } from "node:path";
import { Endpoint, Environment, Logger, LogLevel, ServerNode, VendorId } from "@matter/main";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { OnOffPlugInUnitDevice } from "@matter/main/devices/on-off-plug-in-unit";
import { AggregatorEndpoint } from "@matter/main/endpoints/aggregator";
import type { Command } from "../core/core.ts";
import { writeJson } from "../core/json-file.ts";
import type { Switch } from "./switches.ts";

/** Alexa only finds Matter devices on this port. */
const MATTER_PORT = 5540;
const RESET_MS = 1000;
const NAME = "Voice Desk Dashboard";
/** Vendor and product numbers reserved for uncertified test devices. */
const VENDOR_ID = 0xfff1;
const PRODUCT_ID = 0x8000;

const SwitchDevice = OnOffPlugInUnitDevice.with(BridgedDeviceBasicInformationServer);

export interface PairingCodes {
  manual: string;
  qr: string;
}

export interface Bridge {
  endpoints: Map<string, Endpoint<typeof SwitchDevice>>;
  readonly pairingCodes: PairingCodes;
  close(): Promise<void>;
}

export interface BridgeOptions {
  switches: Switch[];
  onCommand: (command: Command) => Promise<unknown>;
  dataDir: string;
  port?: number;
  resetMs?: number;
  log?: ((message: string) => void) | undefined;
}

/** Shows up as a Matter bridge with one outlet per command. */
export async function startBridge(options: BridgeOptions): Promise<Bridge> {
  const { switches, dataDir, port = MATTER_PORT, resetMs = RESET_MS, log = console.error } = options;
  // Lower levels print the pairing code.
  Logger.level = LogLevel.WARN;
  const environment = new Environment("voice-desk-dashboard", Environment.default);
  environment.vars.set("storage.path", join(dataDir, "matter"));

  const node = await ServerNode.create({
    id: "bridge",
    environment,
    network: { port },
    productDescription: { name: NAME, deviceType: AggregatorEndpoint.deviceType },
    basicInformation: {
      vendorName: NAME,
      vendorId: VendorId(VENDOR_ID),
      productName: NAME,
      productLabel: "Virtual switches",
      productId: PRODUCT_ID,
      hardwareVersion: 1,
      hardwareVersionString: "1",
      softwareVersion: 1,
      softwareVersionString: "1",
      nodeLabel: NAME,
    },
  });
  const listeners: (() => void)[] = [];
  const timers = new Set<NodeJS.Timeout>();
  const endpoints: Bridge["endpoints"] = new Map();
  const close = async () => {
    for (const timer of timers) clearTimeout(timer);
    await node.close();
  };

  try {
    const aggregator = new Endpoint(AggregatorEndpoint, { id: "aggregator" });
    await node.add(aggregator);

    for (const { id, name, command } of switches) {
      const endpoint = new Endpoint(SwitchDevice, {
        // Endpoint numbers are saved under this id, so existing routines survive new screens.
        id,
        bridgedDeviceBasicInformation: { nodeLabel: name, productName: name, productLabel: name, reachable: true },
      });
      await aggregator.add(endpoint);
      const turnOff = () => endpoint.set({ onOff: { onOff: false } });
      await turnOff();
      endpoints.set(id, endpoint);

      const onChanged = (on: boolean) => {
        if (!on) return;
        const timer = setTimeout(() => {
          timers.delete(timer);
          turnOff().catch((error) => log(`Could not reset the ${id} switch: ${String(error)}`));
        }, resetMs);
        timers.add(timer);
        options.onCommand(command).catch((error) => log(`Voice command ${id} failed: ${String(error)}`));
      };
      listeners.push(() => {
        endpoint.events.onOff.onOff$Changed.off(onChanged);
        endpoint.events.onOff.onOff$Changed.on(onChanged);
      });
    }

    let codes = readCodes(node);
    const connect = async () => {
      for (const listen of listeners) listen();
      codes = readCodes(node);
      await writeJson(join(dataDir, "pairing.json"), codes);
    };
    await node.start();
    await connect();
    // Removing the bridge in the voice assistant's app resets the node: it comes
    // back online with a new pairing code and without our listeners.
    node.lifecycle.online.on(() => {
      connect().catch((error) => log(`Could not recover after the Matter reset: ${String(error)}`));
    });
    return {
      endpoints,
      get pairingCodes() {
        return codes;
      },
      close,
    };
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

function readCodes(node: ServerNode): PairingCodes {
  const { manualPairingCode: manual, qrPairingCode: qr } = node.state.commissioning.pairingCodes;
  return { manual, qr };
}

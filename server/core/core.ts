import type { Display } from "../display/display.ts";
import { readJson, writeJson } from "./json-file.ts";

export type Command = { type: "show"; screen: string } | { type: "rest" } | { type: "wake" };

export interface State {
  screen: string;
  resting: boolean;
}

export class UnknownScreenError extends Error {
  constructor(screen: string) {
    super(`Unknown screen: ${screen}`);
    this.name = "UnknownScreenError";
  }
}

export interface CoreOptions {
  screens: string[];
  defaultScreen: string;
  statePath: string;
  display: Display;
  log?: ((message: string) => void) | undefined;
}

const isState = (v: unknown): v is State =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as State).screen === "string" &&
  typeof (v as State).resting === "boolean";

/** Single owner of what the monitor shows. Every input ends up in `execute`. */
export class Core {
  readonly #options: CoreOptions;
  readonly #listeners = new Set<(state: State) => void>();
  #state: State;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(options: CoreOptions) {
    this.#options = options;
    this.#state = { screen: options.defaultScreen, resting: false };
  }

  get state(): State {
    return { ...this.#state };
  }

  async start(): Promise<void> {
    const saved = await readJson(this.#options.statePath, isState);
    if (saved) {
      const known = this.#options.screens.includes(saved.screen);
      this.#state = { screen: known ? saved.screen : this.#options.defaultScreen, resting: saved.resting };
    }
    await this.#applyDisplay();
  }

  execute(command: Command): Promise<State> {
    const result = this.#queue.then(() => this.#run(command));
    this.#queue = result.catch(() => {});
    return result;
  }

  onChange(listener: (state: State) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async #run(command: Command): Promise<State> {
    this.#state = this.#next(command);
    for (const listener of this.#listeners) listener(this.state);
    try {
      await writeJson(this.#options.statePath, this.#state);
    } catch (error) {
      this.#log(`Could not save state: ${String(error)}`);
    }
    // Always drive the display, so repeating a command recovers from an earlier failure.
    await this.#applyDisplay();
    return this.state;
  }

  #next(command: Command): State {
    switch (command.type) {
      case "show":
        if (!this.#options.screens.includes(command.screen)) throw new UnknownScreenError(command.screen);
        return { screen: command.screen, resting: false };
      case "rest":
        return { ...this.#state, resting: true };
      case "wake":
        return { ...this.#state, resting: false };
    }
  }

  async #applyDisplay(): Promise<void> {
    try {
      await this.#options.display.set(!this.#state.resting);
    } catch (error) {
      this.#log(`Could not switch the display: ${String(error)}`);
    }
  }

  #log(message: string): void {
    (this.#options.log ?? console.error)(message);
  }
}

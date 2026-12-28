import { readJson, writeJson } from "../core/json-file.ts";
import type { CalendarEvent, CalendarSnapshot, CalendarSource } from "./types.ts";

const POLL_MS = 15_000;
/** Unchanged events are still saved now and then, to refresh their age without wearing out the SD card. */
const SAVE_MS = 10 * 60_000;

export interface CalendarServiceOptions {
  source: CalendarSource;
  cachePath: string;
  timezone: string;
  intervalMs?: number;
  now?: () => Date;
  log?: ((message: string) => void) | undefined;
}

type Cache = Pick<CalendarSnapshot, "events"> & { updatedAt: string };

const isEvent = (v: unknown): v is CalendarEvent => {
  const e = v as CalendarEvent | null;
  return (
    typeof e === "object" && e !== null && typeof e.allDay === "boolean" && typeof e.title === "string" &&
    typeof e.id === "string" && !Number.isNaN(Date.parse(e.start)) && !Number.isNaN(Date.parse(e.end))
  );
};

const isCache = (v: unknown): v is Cache => {
  const c = v as Cache | null;
  return typeof c === "object" && c !== null && Array.isArray(c.events) && c.events.every(isEvent) &&
    !Number.isNaN(Date.parse(c.updatedAt));
};

/** Keeps the latest known events, surviving outages and restarts. */
export class CalendarService {
  readonly #options: CalendarServiceOptions;
  readonly #listeners = new Set<(snapshot: CalendarSnapshot) => void>();
  #snapshot: CalendarSnapshot;
  #timer: ReturnType<typeof setInterval> | undefined;
  #busy = false;
  #failing = false;
  #savedEvents = "";
  #savedAt = 0;

  constructor(options: CalendarServiceOptions) {
    this.#options = options;
    this.#snapshot = { events: [], updatedAt: null, timezone: options.timezone };
  }

  async start(): Promise<void> {
    const cache = await readJson(this.#options.cachePath, isCache);
    if (cache) this.#publish(cache.events, cache.updatedAt);
    void this.#poll();
    this.#timer = setInterval(() => void this.#poll(), this.#options.intervalMs ?? POLL_MS);
  }

  stop(): void {
    clearInterval(this.#timer);
  }

  current(): CalendarSnapshot {
    return this.#snapshot;
  }

  subscribe(listener: (snapshot: CalendarSnapshot) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async #poll(): Promise<void> {
    if (this.#busy) return;
    this.#busy = true;
    try {
      const events = await this.#options.source.fetch();
      const now = this.#options.now?.() ?? new Date();
      this.#publish(events, now.toISOString());
      this.#failing = false;
      await this.#save(now);
    } catch (error) {
      if (!this.#failing) this.#log(`Calendar update failed: ${(error as Error).message}`);
      this.#failing = true;
    } finally {
      this.#busy = false;
    }
  }

  #publish(events: CalendarEvent[], updatedAt: string): void {
    this.#snapshot = { events, updatedAt, timezone: this.#options.timezone };
    for (const listener of this.#listeners) listener(this.#snapshot);
  }

  async #save(now: Date): Promise<void> {
    const { events, updatedAt } = this.#snapshot;
    const serialized = JSON.stringify(events);
    if (serialized === this.#savedEvents && now.getTime() - this.#savedAt < SAVE_MS) return;
    await writeJson(this.#options.cachePath, { events, updatedAt });
    this.#savedEvents = serialized;
    this.#savedAt = now.getTime();
  }

  #log(message: string): void {
    (this.#options.log ?? console.error)(message);
  }
}

import type { CalendarEvent, CalendarSource } from "./types.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Fictional events placed around the current time, for screenshots and for trying the project out. */
export class DemoSource implements CalendarSource {
  readonly #timezone: string;
  readonly #now: () => Date;
  #anchor: number;

  constructor(timezone: string, now: () => Date = () => new Date()) {
    this.#timezone = timezone;
    this.#now = now;
    this.#anchor = now().getTime();
  }

  async fetch(): Promise<CalendarEvent[]> {
    const now = this.#now().getTime();
    if (now >= this.#anchor + 42 * MINUTE) this.#anchor = now;
    const base = this.#anchor;

    const timed = (id: string, title: string, start: number, minutes: number): CalendarEvent => ({
      id,
      title,
      start: new Date(start).toISOString(),
      end: new Date(start + minutes * MINUTE).toISOString(),
      allDay: false,
    });
    const hour = (time: number) => Math.floor(time / (60 * MINUTE)) * 60 * MINUTE;
    return [
      timed("demo-now", "Revisar o projeto", base - 20 * MINUTE, 50),
      timed("demo-next", "Dentista", base + 42 * MINUTE, 60),
      timed("demo-tomorrow", "Reunião de planejamento", hour(base + DAY), 45),
      timed("demo-later", "Aniversário da Ana", hour(base + 9 * DAY), 180),
      {
        id: "demo-bill",
        title: "Pagar a conta de luz",
        start: this.#date(base + 2 * DAY),
        end: this.#date(base + 3 * DAY),
        allDay: true,
      },
    ];
  }

  #date(time: number): string {
    // "en-CA" formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", { timeZone: this.#timezone }).format(time);
  }
}

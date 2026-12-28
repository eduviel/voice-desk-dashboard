import { expect, test } from "vitest";
import { DemoSource } from "../../server/calendar/demo.ts";

const ZONE = "America/Sao_Paulo";
const day = (iso: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(iso));

test.each(["2026-12-28T14:18:00-03:00", "2026-12-28T00:05:00-03:00", "2026-12-31T23:50:00-03:00"])(
  "at %s has one timed event within 60 min, one all-day, one tomorrow",
  async (iso) => {
    const now = new Date(iso);
    const events = await new DemoSource(ZONE, () => now).fetch();
    const minutes = (e: { start: string }) => (Date.parse(e.start) - now.getTime()) / 60_000;
    const timed = events.filter((e) => !e.allDay);
    expect(timed.filter((e) => minutes(e) > 0 && minutes(e) <= 60)).toHaveLength(1);
    expect(events.filter((e) => e.allDay && /^\d{4}-\d\d-\d\d$/.test(e.start) && e.end > e.start)).toHaveLength(1);
    const tomorrow = day(new Date(now.getTime() + 86_400_000));
    expect(timed.some((e) => minutes(e) > 60 && day(e.start) === tomorrow)).toBe(true);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  },
);

test("the countdown really counts down, and restarts after the event passes", async () => {
  let now = new Date("2026-12-28T14:18:00-03:00");
  const source = new DemoSource(ZONE, () => now);
  const next = async () => (await source.fetch()).find((e) => e.id === "demo-next")!.start;
  const first = await next();
  now = new Date(now.getTime() + 10 * 60_000);
  expect(await next()).toBe(first);
  now = new Date(now.getTime() + 24 * 3_600_000);
  expect(Date.parse(await next())).toBeGreaterThan(now.getTime());
});

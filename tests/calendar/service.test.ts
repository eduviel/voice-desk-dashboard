import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { CalendarService } from "../../server/calendar/service.ts";
import type { CalendarEvent, CalendarSource } from "../../server/calendar/types.ts";
import { tempDir } from "../helpers/tmp.ts";

const dentist: CalendarEvent = {
  id: "1", title: "Dentista", start: "2026-12-28T15:00:00-03:00", end: "2026-12-28T16:00:00-03:00", allDay: false,
};
const NOW = new Date("2026-12-28T14:18:00-03:00");

beforeEach(() => void vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: NOW }));
afterEach(() => void vi.useRealTimers());

async function setup(fetch: CalendarSource["fetch"], cachePath?: string) {
  const path = cachePath ?? join(await tempDir(), "calendar.json");
  const log = vi.fn();
  const service = new CalendarService({ source: { fetch }, cachePath: path, timezone: "America/Sao_Paulo", log });
  onTestFinished(() => service.stop());
  return { service, path, log };
}

/**
 * Files are written in real time while the clock is fake, so wait for the first poll to finish saving.
 * Not vi.waitFor: it moves the fake clock forward on its own.
 */
async function firstPollSaved(path: string) {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
  for (let i = 0; i < 100 && !existsSync(path); i++) await pause();
  await pause();
}

test("is empty before the first fetch", async () => {
  const { service } = await setup(async () => []);
  expect(service.current()).toEqual({ events: [], updatedAt: null, timezone: "America/Sao_Paulo" });
});

test("publishes events and updatedAt after fetch", async () => {
  const { service } = await setup(async () => [dentist]);
  const listener = vi.fn();
  service.subscribe(listener);
  await service.start();
  const expected = { events: [dentist], updatedAt: NOW.toISOString(), timezone: "America/Sao_Paulo" };
  await vi.waitFor(() => expect(listener).toHaveBeenLastCalledWith(expected));
  expect(service.current()).toEqual(expected);
});

test("polls every 15 s until stopped", async () => {
  const fetch = vi.fn(async () => [dentist]);
  const { service, path } = await setup(fetch);
  await service.start();
  await firstPollSaved(path);
  await vi.advanceTimersByTimeAsync(14_999);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetch).toHaveBeenCalledTimes(2);
  service.stop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("does not overlap slow fetches", async () => {
  const fetch = vi.fn(() => new Promise<CalendarEvent[]>(() => {}));
  const { service } = await setup(fetch);
  await service.start();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("failure keeps events and updatedAt, and the log has no event titles", async () => {
  const fetch = vi.fn<CalendarSource["fetch"]>().mockResolvedValueOnce([dentist]).mockRejectedValue(new Error("offline"));
  const { service, log, path } = await setup(fetch);
  await service.start();
  await firstPollSaved(path);
  const before = service.current();
  await vi.advanceTimersByTimeAsync(15_000);
  await vi.waitFor(() => expect(log).toHaveBeenCalled());
  expect(service.current()).toEqual(before);
  expect(log.mock.calls.flat().join()).toContain("offline");
  expect(log.mock.calls.flat().join()).not.toContain("Dentista");
});

test("a long outage is logged once, not every 15 s", async () => {
  const { service, log } = await setup(async () => Promise.reject(new Error("offline")));
  await service.start();
  await vi.waitFor(() => expect(log).toHaveBeenCalled());
  await vi.advanceTimersByTimeAsync(150_000);
  expect(log).toHaveBeenCalledTimes(1);
});

test("starts from cache when offline", async () => {
  const first = await setup(async () => [dentist]);
  await first.service.start();
  await firstPollSaved(first.path);
  first.service.stop();
  vi.setSystemTime(new Date("2026-12-28T20:00:00-03:00"));
  const second = await setup(async () => Promise.reject(new Error("offline")), first.path);
  await second.service.start();
  expect(second.service.current()).toMatchObject({ events: [dentist], updatedAt: NOW.toISOString() });
});

test("corrupt cache starts empty", async () => {
  const path = join(await tempDir(), "calendar.json");
  await writeFile(path, '{"events":[{"id":1}],"updatedAt":"x"}');
  const { service } = await setup(() => new Promise(() => {}), path);
  await service.start();
  expect(service.current()).toMatchObject({ events: [], updatedAt: null });
});

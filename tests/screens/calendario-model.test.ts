import { expect, test } from "vitest";
import { buildView } from "../../screens/calendario/model.ts";
import type { CalendarEvent } from "../../server/calendar/types.ts";

const NOW = new Date("2026-12-28T14:18:00-03:00"); // a Monday
const timed = (title: string, start: string, end: string): CalendarEvent => ({ id: title, title, start, end, allDay: false });
const allDay = (title: string, start: string, end: string): CalendarEvent => ({ id: title, title, start, end, allDay: true });
const dentist = timed("Dentista", "2026-12-28T15:00:00-03:00", "2026-12-28T16:00:00-03:00");

const view = (events: CalendarEvent[], now = NOW, updatedAt: string | null = now.toISOString()) =>
  buildView({ events, updatedAt, timezone: "America/Sao_Paulo" }, now);

test("next timed event is highlighted with a countdown", () => {
  expect(view([dentist]).highlight).toMatchObject({ title: "Dentista", when: "hoje 15:00", countdown: "em 42 min" });
  expect(view([dentist]).upcoming).toEqual([]);
});

test.each([
  ["2026-12-28T14:18:30-03:00", "em 1 min"],
  ["2026-12-28T15:17:00-03:00", "em 59 min"],
  ["2026-12-28T15:18:00-03:00", "em 1 h"],
  ["2026-12-28T16:33:00-03:00", "em 2 h 15 min"],
  ["2026-12-29T14:18:00-03:00", "em 1 dia"],
  ["2026-12-30T13:00:00-03:00", "em 2 dias"],
  ["2026-12-31T14:18:00-03:00", "em 3 dias"],
])("event at %s is %s", (start, countdown) => {
  expect(view([timed("x", start, "2027-01-05T00:00:00-03:00")]).highlight?.countdown).toBe(countdown);
});

test.each([
  ["2026-12-28T20:00:00-03:00", "hoje 20:00"],
  ["2026-12-29T09:00:00-03:00", "amanhã 09:00"],
  ["2026-12-31T14:00:00-03:00", "qui 14:00"],
  ["2027-01-03T14:00:00-03:00", "dom 14:00"],
  ["2027-01-04T14:00:00-03:00", "4 jan 14:00"],
  ["2027-01-12T14:00:00-03:00", "12 jan 14:00"],
  ["2026-12-29T02:00:00Z", "hoje 23:00"],
])("event at %s reads %s", (start, when) => {
  expect(view([timed("x", start, "2027-02-01T00:00:00-03:00")]).highlight?.when).toBe(when);
});

test("ongoing event is listed first, not highlighted", () => {
  const work = timed("Foco", "2026-12-28T14:00:00-03:00", "2026-12-28T16:00:00-03:00");
  const { highlight, upcoming } = view([dentist, allDay("Feriado", "2026-12-28", "2026-12-29"), work]);
  expect(highlight?.title).toBe("Dentista");
  expect(upcoming.map((i) => [i.title, i.when, i.ongoing])).toEqual([
    ["Foco", "agora · até 16:00", true],
    ["Feriado", "hoje", false],
  ]);
});

test("ongoing event is highlighted when nothing else is scheduled", () => {
  const work = timed("Foco", "2026-12-28T14:00:00-03:00", "2026-12-28T16:00:00-03:00");
  expect(view([work]).highlight).toMatchObject({ title: "Foco", countdown: null, ongoing: true });
});

test("ended events disappear", () => {
  const { highlight, upcoming } = view([
    timed("a", "2026-12-28T13:00:00-03:00", "2026-12-28T14:18:00-03:00"),
    allDay("b", "2026-12-27", "2026-12-28"),
  ]);
  expect([highlight, upcoming]).toEqual([null, []]);
});

test("all-day event is highlighted, without countdown, only when there is no timed one", () => {
  const bill = allDay("Pagar luz", "2026-12-31", "2027-01-01");
  expect(view([bill, dentist]).highlight?.title).toBe("Dentista");
  expect(view([bill]).highlight).toMatchObject({ title: "Pagar luz", when: "qui", countdown: null });
});

test("list has at most 5 items, all-day before timed on the same day", () => {
  const items = [1, 2, 3, 4, 5, 6].map((h) => timed(`t${h}`, `2026-12-29T0${h}:00:00-03:00`, `2026-12-29T0${h}:30:00-03:00`));
  const { upcoming } = view([...items.reverse(), allDay("dia", "2026-12-29", "2026-12-30"), dentist]);
  expect(upcoming.map((i) => i.title)).toEqual(["dia", "t1", "t2", "t3", "t4"]);
});

test("month grid starts on Sunday", () => {
  const { month } = view([]);
  expect(month.title).toBe("Dezembro 2026");
  expect(month.weeks[0]).toEqual([null, null, 1, 2, 3, 4, 5]);
  expect(month.weeks.at(-1)).toEqual([27, 28, 29, 30, 31, null, null]);
  expect(month.today).toBe(28);
});

test("busy days respect exclusive ends, the time zone and the month", () => {
  const { month } = view([
    allDay("um dia", "2026-12-28", "2026-12-29"),
    timed("23h de 9", "2026-12-10T02:00:00Z", "2026-12-10T03:00:00Z"),
    allDay("virada", "2026-12-30", "2027-01-03"),
  ]);
  expect(month.busyDays).toEqual([9, 28, 30, 31]);
});

test("a page left open rolls over to the next day, month and year", () => {
  const party = timed("Almoço", "2027-01-01T12:00:00-03:00", "2027-01-01T15:00:00-03:00");
  expect(view([party]).highlight?.when).toBe("sex 12:00");
  const later = view([party], new Date("2027-01-01T00:01:00-03:00"));
  expect(later.highlight?.when).toBe("hoje 12:00");
  expect(later.month).toMatchObject({ title: "Janeiro 2027", today: 1, busyDays: [1] });
});

test.each([
  ["2026-12-28T14:16:30-03:00", null],
  ["2026-12-28T13:58:00-03:00", "atualizado há 20 min"],
  ["2026-12-28T11:18:00-03:00", "atualizado há 3 h"],
  ["2026-12-26T14:18:00-03:00", "atualizado há 2 dias"],
  ["2026-12-28T19:00:00-03:00", null],
  [null, "sem conexão com a agenda"],
])("last update at %s shows %s", (updatedAt, notice) => {
  expect(view([], NOW, updatedAt).staleNotice).toBe(notice);
});

test.each([
  ["2026-12-28T17:18:59Z", "14:18"],
  ["2026-12-28T03:05:00Z", "00:05"],
])("at %s the clock reads %s in the calendar's time zone", (now, clock) => {
  expect(view([], new Date(now)).clock).toBe(clock);
});

test.each([
  ["2026-12-29T00:00:00-03:00", "até amanhã 00:00"],
  ["2027-01-12T18:00:00-03:00", "até 12 jan 18:00"],
])("ongoing event ending on another day (%s) has a label short enough for its column", (end, when) => {
  expect(view([dentist, timed("Plantão", "2026-12-28T08:00:00-03:00", end)]).upcoming[0]?.when).toBe(when);
});

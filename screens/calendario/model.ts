import type { CalendarEvent, CalendarSnapshot } from "../../server/calendar/types.ts";

export interface Item {
  id: string;
  title: string;
  when: string;
  countdown: string | null;
  ongoing: boolean;
}

export interface View {
  clock: string;
  highlight: Item | null;
  /** Shown in place of the highlight when there is none. */
  emptyMessage: string;
  upcoming: Item[];
  month: { title: string; weeks: (number | null)[][]; today: number; busyDays: number[] };
  staleNotice: string | null;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAX_UPCOMING = 5;
const STALE_AFTER = 2 * MINUTE;
const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

/**
 * Calendar days are counted as whole days since 1970 ("day numbers"), always in
 * the calendar's own time zone, so comparing and subtracting them is plain math.
 */
interface Entry {
  event: CalendarEvent;
  startDay: number;
  /** Last day the event touches. */
  endDay: number;
  /** Epoch milliseconds; for all-day events only the day numbers matter. */
  start: number;
  end: number;
  ongoing: boolean;
}

export function buildView(snapshot: CalendarSnapshot, now: Date): View {
  const clock = zoneClock(snapshot.timezone);
  const time = now.getTime();
  const today = clock.day(time);
  const all = snapshot.events.map((event) => toEntry(event, clock, time));

  const entries = all
    .filter((e) => (e.event.allDay ? e.endDay >= today : e.end > time || e.start > time))
    .sort((a, b) => compare(a, b, today));
  const highlight =
    entries.filter((e) => !e.event.allDay && !e.ongoing).sort((a, b) => a.start - b.start)[0] ??
    entries.find((e) => e.event.allDay) ??
    entries[0] ??
    null;
  const item = (e: Entry) => toItem(e, clock, time, today);

  return {
    clock: clock.time(time),
    highlight: highlight && item(highlight),
    emptyMessage: snapshot.updatedAt === null ? "Agenda indisponível" : "Nada agendado",
    upcoming: entries.filter((e) => e !== highlight).slice(0, MAX_UPCOMING).map(item),
    month: buildMonth(all, today),
    staleNotice: staleNotice(snapshot.updatedAt, time),
  };
}

function toEntry(event: CalendarEvent, clock: ZoneClock, now: number): Entry {
  const start = Date.parse(event.start);
  const end = Date.parse(event.end);
  // A bare "YYYY-MM-DD" parses as midnight UTC, so dividing gives its day number directly.
  if (event.allDay) return { event, start, end, startDay: start / DAY, endDay: end / DAY - 1, ongoing: false };
  const startDay = clock.day(start);
  const endDay = Math.max(startDay, clock.day(end - 1));
  return { event, start, end, startDay, endDay, ongoing: start <= now && now < end };
}

/** Ongoing first, then by day, with all-day events ahead of timed ones. */
function compare(a: Entry, b: Entry, today: number): number {
  const day = (e: Entry) => Math.max(e.startDay, today);
  return (
    Number(b.ongoing) - Number(a.ongoing) ||
    day(a) - day(b) ||
    Number(b.event.allDay) - Number(a.event.allDay) ||
    a.start - b.start
  );
}

function toItem(entry: Entry, clock: ZoneClock, now: number, today: number): Item {
  const { event, start, end, ongoing } = entry;
  const startDay = Math.max(entry.startDay, today);
  let when = dayLabel(startDay, today);
  if (ongoing) {
    const endDay = clock.day(end);
    // Shorter when the day is needed too, to fit the list's first column.
    when = endDay === today ? `agora · até ${clock.time(end)}` : `até ${dayLabel(endDay, today)} ${clock.time(end)}`;
  } else if (!event.allDay) {
    when += ` ${clock.time(start)}`;
  }
  return {
    id: event.id,
    title: event.title,
    when,
    countdown: event.allDay || ongoing ? null : countdown(start - now, startDay - today),
    ongoing,
  };
}

function dayLabel(day: number, today: number): string {
  const distance = day - today;
  if (distance === 0) return "hoje";
  if (distance === 1) return "amanhã";
  const date = new Date(day * DAY);
  if (distance > 1 && distance < 7) return WEEKDAYS[date.getUTCDay()]!;
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]!.slice(0, 3).toLowerCase()}`;
}

function countdown(remaining: number, days: number): string {
  const minutes = Math.ceil(remaining / MINUTE);
  if (minutes >= 24 * 60) return `em ${plural(days)}`;
  if (minutes < 60) return `em ${minutes} min`;
  const rest = minutes % 60;
  return `em ${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}

function plural(days: number): string {
  return days === 1 ? "1 dia" : `${days} dias`;
}

function buildMonth(entries: Entry[], today: number): View["month"] {
  const date = new Date(today * DAY);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const first = Date.UTC(year, month, 1) / DAY;
  const length = Date.UTC(year, month + 1, 1) / DAY - first;

  const cells: (number | null)[] = [
    ...Array<null>(new Date(first * DAY).getUTCDay()).fill(null),
    ...Array.from({ length }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const busyDays = Array.from({ length }, (_, i) => i + 1).filter((day) =>
    entries.some((e) => e.startDay <= first + day - 1 && first + day - 1 <= e.endDay),
  );
  return { title: `${MONTHS[month]} ${year}`, weeks, today: date.getUTCDate(), busyDays };
}

function staleNotice(updatedAt: string | null, now: number): string | null {
  if (updatedAt === null) return "sem conexão com a agenda";
  const age = now - Date.parse(updatedAt);
  // A negative age means the clock was corrected after the update: nothing worth showing.
  if (age <= STALE_AFTER) return null;
  const minutes = Math.floor(age / MINUTE);
  if (minutes < 60) return `atualizado há ${minutes} min`;
  if (minutes < 24 * 60) return `atualizado há ${Math.floor(minutes / 60)} h`;
  return `atualizado há ${plural(Math.floor(age / DAY))}`;
}

interface ZoneClock {
  day(time: number): number;
  time(time: number): string;
}

const clocks = new Map<string, ZoneClock>();

/** Formatters are slow to create and the page asks for one every second. */
function zoneClock(timeZone: string): ZoneClock {
  let clock = clocks.get(timeZone);
  if (!clock) {
    // "en-CA" formats as YYYY-MM-DD.
    const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    const hour = new Intl.DateTimeFormat("pt-BR", { timeZone, hour: "2-digit", minute: "2-digit" });
    clock = { day: (t) => Date.parse(day.format(t)) / DAY, time: (t) => hour.format(t) };
    clocks.set(timeZone, clock);
  }
  return clock;
}

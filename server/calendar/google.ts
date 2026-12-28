import { readFile } from "node:fs/promises";
import { JWT } from "google-auth-library";
import type { CalendarEvent, CalendarSource } from "./types.ts";

const DAY_MS = 24 * 3_600_000;
const REFRESH_MS = 3_600_000;
const TIMEOUT_MS = 10_000;
const DAYS_BEFORE_MONTH = 7;
const DAYS_AHEAD = 90;

export type GoogleRequest = (url: string) => Promise<{ status: number; data: any }>;

export interface GoogleSourceOptions {
  calendarId: string;
  timezone: string;
  request: GoogleRequest;
  now?: () => Date;
}

interface GoogleTime {
  date?: string;
  dateTime?: string;
}

interface GoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  start: GoogleTime;
  end: GoogleTime;
  /** `self` marks the owner of the calendar being read. */
  attendees?: { self?: boolean; responseStatus?: string }[];
}

class GoogleError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Google Calendar answered ${status}${HINTS[status] ? `: ${HINTS[status]}` : ""}`);
    this.status = status;
  }
}

const HINTS: Record<number, string> = {
  401: "check the service account key",
  403: "check that the Google Calendar API is enabled in the project",
  404: "share the calendar with the service account and check GOOGLE_CALENDAR_ID",
};

/**
 * Asks Google "what changed?" on every fetch, which is cheap, and downloads the
 * events only when something did. Google then expands recurring events for us.
 */
export class GoogleSource implements CalendarSource {
  readonly #options: GoogleSourceOptions;
  #last: { syncToken: string; events: CalendarEvent[]; day: string; time: number } | undefined;

  constructor(options: GoogleSourceOptions) {
    this.#options = options;
  }

  async fetch(): Promise<CalendarEvent[]> {
    const now = this.#options.now?.() ?? new Date();
    const day = this.#localDay(now);
    const { changed, syncToken } = await this.#checkChanges();

    if (this.#last && !changed && this.#last.day === day && now.getTime() - this.#last.time < REFRESH_MS) {
      this.#last.syncToken = syncToken;
      return this.#last.events;
    }
    const events = await this.#fetchWindow(now, day);
    // Kept only now: if the download fails, the next fetch must see the same change again.
    this.#last = { syncToken, events, day, time: now.getTime() };
    return events;
  }

  async #checkChanges(): Promise<{ changed: boolean; syncToken: string }> {
    const fields = "nextPageToken,nextSyncToken,items(id)";
    const previous = this.#last?.syncToken;
    if (previous) {
      try {
        const { items, syncToken } = await this.#list({ fields, syncToken: previous });
        return { changed: items.length > 0, syncToken };
      } catch (error) {
        // 410: Google no longer knows this token.
        if (!(error instanceof GoogleError && error.status === 410)) throw error;
      }
    }
    return { changed: true, syncToken: (await this.#list({ fields })).syncToken };
  }

  async #fetchWindow(now: Date, day: string): Promise<CalendarEvent[]> {
    const firstOfMonth = Date.parse(`${day.slice(0, 7)}-01T00:00:00Z`);
    const { items } = await this.#list({
      singleEvents: "true",
      orderBy: "startTime",
      timeMin: new Date(firstOfMonth - DAYS_BEFORE_MONTH * DAY_MS).toISOString(),
      timeMax: new Date(now.getTime() + DAYS_AHEAD * DAY_MS).toISOString(),
      fields: "nextPageToken,items(id,status,summary,start,end,attendees(self,responseStatus))",
    });
    return items.filter(isAttending).map(toCalendarEvent);
  }

  async #list(params: Record<string, string>): Promise<{ items: GoogleEvent[]; syncToken: string }> {
    const items: GoogleEvent[] = [];
    let pageToken: string | undefined;
    for (;;) {
      const query = new URLSearchParams({ maxResults: "2500", ...params, ...(pageToken ? { pageToken } : {}) });
      const calendar = encodeURIComponent(this.#options.calendarId);
      const { status, data } = await this.#options.request(
        `https://www.googleapis.com/calendar/v3/calendars/${calendar}/events?${query}`,
      );
      if (status !== 200) throw new GoogleError(status);
      items.push(...(data.items ?? []));
      pageToken = data.nextPageToken;
      if (!pageToken) return { items, syncToken: data.nextSyncToken ?? "" };
    }
  }

  #localDay(date: Date): string {
    // "en-CA" formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", { timeZone: this.#options.timezone }).format(date);
  }
}

function isAttending({ status, attendees }: GoogleEvent): boolean {
  return status !== "cancelled" && !attendees?.some((a) => a.self && a.responseStatus === "declined");
}

function toCalendarEvent({ id, summary, start, end }: GoogleEvent): CalendarEvent {
  return {
    id,
    title: summary?.trim() || "(sem título)",
    start: (start.dateTime ?? start.date)!,
    end: (end.dateTime ?? end.date)!,
    allDay: start.dateTime === undefined,
  };
}

type TokenClient = Pick<JWT, "getAccessToken">;

/** Signs requests as a service account that can only read calendars shared with it. */
export function googleRequest(
  keyFile: string,
  { signIn = loadKey, timeoutMs = TIMEOUT_MS }: { signIn?: (keyFile: string) => Promise<TokenClient>; timeoutMs?: number } = {},
): GoogleRequest {
  let client: TokenClient | undefined;
  const getToken = async () => {
    client ??= await signIn(keyFile);
    return (await client.getAccessToken()).token;
  };
  return async (url) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const token = await Promise.race([getToken(), timedOut(signal)]).catch((error) => {
      // The client would hand the same stuck sign-in to every later request.
      client = undefined;
      throw error;
    });
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal });
    return { status: response.status, data: await response.json().catch(() => ({})) };
  };
}

async function loadKey(keyFile: string): Promise<JWT> {
  try {
    const { client_email: email, private_key: key } = JSON.parse(await readFile(keyFile, "utf8"));
    if (!email || !key) throw new Error();
    return new JWT({ email, key, scopes: ["https://www.googleapis.com/auth/calendar.readonly"] });
  } catch {
    throw new Error(`Google key file is missing or is not a service account key: ${keyFile}`);
  }
}

function timedOut(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("Google sign-in timed out")), { once: true });
  });
}

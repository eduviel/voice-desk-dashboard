export interface CalendarEvent {
  id: string;
  title: string;
  /** Timed: ISO date-time with offset. All-day: "YYYY-MM-DD". */
  start: string;
  /** Same format as `start`. For all-day events, the first day after the event. */
  end: string;
  allDay: boolean;
}

export interface CalendarSnapshot {
  events: CalendarEvent[];
  /** When the source last answered, or null if it never did. */
  updatedAt: string | null;
  timezone: string;
}

export interface CalendarSource {
  fetch(): Promise<CalendarEvent[]>;
}

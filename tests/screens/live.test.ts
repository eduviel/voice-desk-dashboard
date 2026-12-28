import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { subscribe } from "../../screens/_shared/live.ts";

class FakeEventSource {
  static CLOSED = 2;
  static all: FakeEventSource[] = [];
  readyState = 1;
  onerror: (() => void) | null = null;
  handlers = new Map<string, (e: { data: string }) => void>();
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeEventSource.all.push(this);
  }
  addEventListener(name: string, fn: (e: { data: string }) => void) {
    this.handlers.set(name, fn);
  }
  close() {
    this.readyState = 2;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeEventSource.all = [];
  vi.stubGlobal("EventSource", FakeEventSource);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("delivers parsed values of its topic", () => {
  const seen: unknown[] = [];
  subscribe("state", (v) => seen.push(v));
  FakeEventSource.all[0]!.handlers.get("state")!({ data: '{"a":1}' });
  expect(seen).toEqual([{ a: 1 }]);
  expect(FakeEventSource.all[0]!.url).toBe("/api/stream");
});

test("reconnects 3 s after the connection closes", () => {
  subscribe("state", () => {});
  FakeEventSource.all[0]!.readyState = 2;
  FakeEventSource.all[0]!.onerror!();
  vi.advanceTimersByTime(2999);
  expect(FakeEventSource.all).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(FakeEventSource.all).toHaveLength(2);
});

test("leaves a drop to the browser while it is already retrying", () => {
  subscribe("state", () => {});
  FakeEventSource.all[0]!.readyState = 0;
  FakeEventSource.all[0]!.onerror!();
  vi.advanceTimersByTime(10_000);
  expect(FakeEventSource.all).toHaveLength(1);
});

test("unsubscribe cancels a pending reconnection", () => {
  const stop = subscribe("state", () => {});
  FakeEventSource.all[0]!.readyState = 2;
  FakeEventSource.all[0]!.onerror!();
  stop();
  vi.advanceTimersByTime(10_000);
  expect(FakeEventSource.all).toHaveLength(1);
});

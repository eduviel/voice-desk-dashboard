import { expect, onTestFinished, test, vi } from "vitest";
import { type GoogleRequest, googleRequest, GoogleSource } from "../../server/calendar/google.ts";

type Reply = { status: number; data: any };
const START = "2026-12-28T14:18:00-03:00";
const dentist = {
  id: "1", status: "confirmed", summary: "Dentista",
  start: { dateTime: "2026-12-28T15:00:00-03:00" }, end: { dateTime: "2026-12-28T16:00:00-03:00" },
};

/** A tiny Google: `sync` answers change queries and `window` answers event queries, in order; the last one repeats. */
function setup(replies: { sync: Reply[]; window: Reply[] }) {
  const calls: { kind: "sync" | "window"; url: URL }[] = [];
  let now = new Date(START);
  const request: GoogleRequest = async (address) => {
    const url = new URL(address);
    const kind = url.searchParams.has("singleEvents") ? "window" : "sync";
    calls.push({ kind, url });
    const queue = replies[kind];
    return queue.length > 1 ? queue.shift()! : queue[0]!;
  };
  const source = new GoogleSource({ calendarId: "me@example.com", timezone: "America/Sao_Paulo", request, now: () => now });
  return { source, calls, kinds: () => calls.splice(0).map((c) => c.kind), at: (iso: string) => void (now = new Date(iso)) };
}
const token = (nextSyncToken: string, items: object[] = []): Reply => ({ status: 200, data: { items, nextSyncToken } });
const list = (...items: object[]): Reply => ({ status: 200, data: { items } });

test("maps timed and all-day events", async () => {
  const bill = { id: "2", status: "confirmed", summary: "Pagar luz", start: { date: "2026-12-31" }, end: { date: "2027-01-01" } };
  const { source } = setup({ sync: [token("t1")], window: [list(dentist, bill)] });
  expect(await source.fetch()).toEqual([
    { id: "1", title: "Dentista", start: "2026-12-28T15:00:00-03:00", end: "2026-12-28T16:00:00-03:00", allDay: false },
    { id: "2", title: "Pagar luz", start: "2026-12-31", end: "2027-01-01", allDay: true },
  ]);
});

test("missing or blank title becomes (sem título)", async () => {
  const { summary: _, ...untitled } = dentist;
  const { source } = setup({ sync: [token("t1")], window: [list(untitled, { ...dentist, summary: "  " })] });
  expect((await source.fetch()).map((e) => e.title)).toEqual(["(sem título)", "(sem título)"]);
});

test("skips cancelled events", async () => {
  const { source } = setup({ sync: [token("t1")], window: [list({ id: "9", status: "cancelled" }, dentist)] });
  expect((await source.fetch()).map((e) => e.id)).toEqual(["1"]);
});

test("asks for expanded recurrences from before this month to 90 days ahead", async () => {
  const { source, calls } = setup({ sync: [token("t1")], window: [list()] });
  await source.fetch();
  const { url } = calls.find((c) => c.kind === "window")!;
  expect(url.pathname).toContain("/calendars/me%40example.com/events");
  expect(url.searchParams.get("singleEvents")).toBe("true");
  expect(url.searchParams.get("timeMin")!.slice(0, 10)).toBe("2026-11-24");
  expect(url.searchParams.get("timeMax")!.slice(0, 10)).toBe("2027-03-28");
});

test("follows nextPageToken in both queries", async () => {
  const { source, calls } = setup({
    sync: [{ status: 200, data: { items: [], nextPageToken: "s2" } }, token("t1")],
    window: [{ status: 200, data: { items: [dentist], nextPageToken: "w2" } }, list({ ...dentist, id: "2" })],
  });
  expect((await source.fetch()).map((e) => e.id)).toEqual(["1", "2"]);
  expect(calls.map((c) => c.url.searchParams.get("pageToken"))).toEqual([null, "s2", null, "w2"]);
});

test("without changes, makes one request and returns the same events", async () => {
  const { source, calls, kinds } = setup({ sync: [token("t1")], window: [list(dentist)] });
  const first = await source.fetch();
  kinds();
  expect(await source.fetch()).toEqual(first);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.url.searchParams.get("syncToken")).toBe("t1");
});

test("a change triggers a full window fetch", async () => {
  const { source, kinds } = setup({
    sync: [token("t1"), token("t2", [{ id: "1" }])],
    window: [list(dentist), list({ ...dentist, summary: "Dentista (novo horário)" })],
  });
  await source.fetch();
  kinds();
  expect((await source.fetch())[0]!.title).toBe("Dentista (novo horário)");
  expect(kinds()).toEqual(["sync", "window"]);
});

test.each([
  ["an hour later", "2026-12-28T15:18:00-03:00", ["sync", "window"]],
  ["59 minutes later", "2026-12-28T15:17:00-03:00", ["sync"]],
])("refreshes the window %s", async (_, later, expected) => {
  const { source, kinds, at } = setup({ sync: [token("t1")], window: [list(dentist)] });
  await source.fetch();
  kinds();
  at(later);
  await source.fetch();
  expect(kinds()).toEqual(expected);
});

test("refreshes the window when the local day changes", async () => {
  const { source, kinds, at } = setup({ sync: [token("t1")], window: [list(dentist)] });
  at("2026-12-28T23:50:00-03:00");
  await source.fetch();
  kinds();
  at("2026-12-29T00:01:00-03:00");
  await source.fetch();
  expect(kinds()).toEqual(["sync", "window"]);
});

test("410 discards the sync token and starts over", async () => {
  const { source, calls } = setup({ sync: [token("t1"), { status: 410, data: {} }, token("t3")], window: [list(dentist)] });
  await source.fetch();
  calls.length = 0;
  expect(await source.fetch()).toHaveLength(1);
  expect(calls.map((c) => [c.kind, c.url.searchParams.get("syncToken")])).toEqual([["sync", "t1"], ["sync", null], ["window", null]]);
});

test("a change is not lost when the window fetch fails", async () => {
  const { source, calls } = setup({
    sync: [token("t1"), token("t2", [{ id: "1" }])],
    window: [list(dentist), { status: 503, data: {} }, list({ ...dentist, summary: "Novo" })],
  });
  await source.fetch();
  await expect(source.fetch()).rejects.toThrow("503");
  calls.length = 0;
  expect((await source.fetch())[0]!.title).toBe("Novo");
  expect(calls[0]!.url.searchParams.get("syncToken")).toBe("t1");
});

test.each([
  [401, /key/],
  [403, /Calendar API/],
  [404, /share/i],
])("status %i explains what to check, without private data", async (status, hint) => {
  const data = { error: { message: "me@example.com Dentista" } };
  const { source } = setup({ sync: [{ status, data }], window: [list()] });
  const error = await source.fetch().then(() => null, (e: Error) => e);
  expect(error?.message).toMatch(hint);
  expect(error?.message).toContain(String(status));
  expect(error?.message).not.toMatch(/example\.com|Dentista/);
});

test("invitations the owner declined are left out; other people's answers do not matter", async () => {
  const invited = (id: string, ...attendees: object[]) => ({ ...dentist, id, attendees });
  const { source, calls } = setup({
    sync: [token("t1")],
    window: [
      list(
        invited("declined", { self: true, responseStatus: "declined" }),
        invited("accepted", { self: true, responseStatus: "accepted" }, { responseStatus: "declined" }),
        invited("unanswered", { self: true, responseStatus: "needsAction" }),
      ),
    ],
  });
  expect((await source.fetch()).map((e) => e.id)).toEqual(["accepted", "unanswered"]);
  expect(calls.at(-1)!.url.searchParams.get("fields")).toContain("attendees(self,responseStatus)");
});

test("a sign-in that hangs is abandoned, and the next request starts a new one", async () => {
  vi.stubGlobal("fetch", async () => new Response('{"items":[]}'));
  onTestFinished(() => void vi.unstubAllGlobals());
  const hanging = { getAccessToken: () => new Promise<never>(() => {}) };
  const working = { getAccessToken: async () => ({ token: "abc" }) };
  const signIn = vi.fn().mockResolvedValueOnce(hanging).mockResolvedValue(working);
  const request = googleRequest("key.json", { signIn, timeoutMs: 30 });
  await expect(request("https://example.com")).rejects.toThrow(/timed out/);
  expect((await request("https://example.com")).status).toBe(200);
  await request("https://example.com");
  expect(signIn).toHaveBeenCalledTimes(2);
});

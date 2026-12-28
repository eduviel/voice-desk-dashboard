import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { Core } from "../../server/core/core.ts";
import { SimulatedDisplay } from "../../server/display/display.ts";
import { buildApp } from "../../server/http/app.ts";
import { tempDir } from "../helpers/tmp.ts";

const LAN = { remoteAddress: "192.168.0.9", headers: { host: "monitor.local:8080" } };
const LOCAL = { headers: { host: "localhost:8080" } };

async function setup(token?: string) {
  const dir = await tempDir();
  await mkdir(join(dir, "static/_shell"), { recursive: true });
  await writeFile(join(dir, "static/_shell/index.html"), "<title>shell</title>");
  const core = new Core({
    screens: ["calendario", "relogio"],
    defaultScreen: "calendario",
    statePath: join(dir, "state.json"),
    display: new SimulatedDisplay(),
  });
  await core.start();
  let publish: (v: unknown) => void = () => {};
  const app = buildApp({
    core,
    screens: [{ id: "relogio", name: "Relógio", voiceName: "Relógio" }],
    staticDir: join(dir, "static"),
    token,
    topics: {
      numbers: {
        current: () => 1,
        subscribe: (fn) => {
          publish = fn;
          return () => {};
        },
      },
    },
  });
  onTestFinished(() => app.close());
  return { app, core, publish: (v: unknown) => publish(v) };
}

const command = (payload: object | string, extra: object = LOCAL) =>
  ({ method: "POST", url: "/api/commands", payload, ...extra }) as const;

test("POST show returns new state", async () => {
  const { app } = await setup();
  const res = await app.inject(command({ type: "show", screen: "relogio" }));
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({ screen: "relogio", resting: false });
});

test("POST unknown screen is 404 and changes nothing", async () => {
  const { app, core } = await setup();
  expect((await app.inject(command({ type: "show", screen: "nada" }))).statusCode).toBe(404);
  expect(core.state.screen).toBe("calendario");
});

test.each([[{ type: "explode" }], [{ type: "show" }], [{ type: "show", screen: 3 }], [[]]])(
  "POST malformed command %j is 400",
  async (body) => {
    const { app } = await setup();
    expect((await app.inject(command(body))).statusCode).toBe(400);
  },
);

test("POST text/plain is 415, so other websites cannot send commands", async () => {
  const { app, core } = await setup();
  const res = await app.inject(
    command('{"type":"rest"}', { headers: { host: "localhost", "content-type": "text/plain" } }),
  );
  expect(res.statusCode).toBe(415);
  expect(core.state.resting).toBe(false);
});

test("GET /api/state includes the screens", async () => {
  const { app } = await setup();
  expect((await app.inject({ url: "/api/state", ...LOCAL })).json()).toEqual({
    screen: "calendario",
    resting: false,
    screens: [{ id: "relogio", name: "Relógio", voiceName: "Relógio" }],
  });
});

test("GET / serves the shell", async () => {
  const { app } = await setup();
  expect((await app.inject({ url: "/", ...LOCAL })).body).toContain("shell");
});

test("localhost address with a foreign host is refused (DNS rebinding)", async () => {
  const { app } = await setup("s3cret");
  expect((await app.inject({ url: "/api/state", headers: { host: "evil.example" } })).statusCode).toBe(401);
});

test.each(["/", "/screens/_shell/index.html", "/api/state", "/api/stream", "/nope"])(
  "LAN without token gets 401 on %s",
  async (url) => {
    const { app } = await setup("s3cret");
    expect((await app.inject({ url, ...LAN })).statusCode).toBe(401);
  },
);

test("LAN without token cannot send commands", async () => {
  const { app, core } = await setup("s3cret");
  expect((await app.inject(command({ type: "rest" }, LAN))).statusCode).toBe(401);
  expect(core.state.resting).toBe(false);
});

test.each([
  ["s3cret", "s3cret", 200],
  ["s3cret", "wrong", 401],
  [undefined, "s3cret", 401],
  ["", "", 401],
])("server token %j with bearer %j gives %i", async (server, sent, status) => {
  const { app } = await setup(server);
  const headers = { ...LAN.headers, authorization: `Bearer ${sent}` };
  expect((await app.inject({ url: "/api/state", ...LAN, headers })).statusCode).toBe(status);
});

test("X-Forwarded-For cannot fake a local request", async () => {
  const { app } = await setup("s3cret");
  const headers = { host: "localhost", "x-forwarded-for": "127.0.0.1" };
  expect((await app.inject({ url: "/api/state", remoteAddress: "192.168.0.9", headers })).statusCode).toBe(401);
});

test("?token= sets a cookie, redirects to the clean URL, and the cookie works", async () => {
  const { app } = await setup("s3cret");
  const res = await app.inject({ url: "/?token=s3cret&a=1", ...LAN });
  expect(res.statusCode).toBe(302);
  expect(res.headers.location).toBe("/?a=1");
  const cookie = String(res.headers["set-cookie"]);
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
  const headers = { ...LAN.headers, cookie: cookie.split(";")[0] };
  expect((await app.inject({ url: "/api/state", ...LAN, headers })).statusCode).toBe(200);
});

test("?token= never redirects to another site", async () => {
  const { app } = await setup("s3cret");
  const res = await app.inject({ url: "//evil.example/?token=s3cret", ...LAN });
  expect(String(res.headers.location ?? "/")).not.toMatch(/^\/\//);
});

test("wrong ?token= is 401", async () => {
  const { app } = await setup("s3cret");
  expect((await app.inject({ url: "/?token=nope", ...LAN })).statusCode).toBe(401);
});

test("stream sends current values, then changes", async () => {
  const { app, core, publish } = await setup();
  const base = await app.listen({ port: 0, host: "127.0.0.1" });
  const abort = new AbortController();
  const res = await fetch(`${base}/api/stream`, { signal: abort.signal });
  expect(res.headers.get("content-type")).toContain("text/event-stream");
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  const until = async (part: string) => {
    while (!text.includes(part)) {
      const { value, done } = await reader.read();
      if (done) throw new Error(`stream ended before ${part}`);
      text += value;
    }
  };
  await until('event: state\ndata: {"screen":"calendario","resting":false}\n\n');
  await until("event: numbers\ndata: 1\n\n");
  await core.execute({ type: "show", screen: "relogio" });
  await until('event: state\ndata: {"screen":"relogio","resting":false}\n\n');
  publish(2);
  await until("event: numbers\ndata: 2\n\n");
  abort.abort();
});

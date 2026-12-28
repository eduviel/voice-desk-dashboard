import { expect, test } from "vitest";
import { loadConfig } from "../server/config.ts";

test("defaults", () => {
  expect(loadConfig({}, [])).toEqual({
    host: "0.0.0.0", port: 8080, dataDir: "./data", token: undefined, timezone: "America/Sao_Paulo", demo: false, matter: false,
  });
});

test("reads the environment", () => {
  const env = { PORT: "9000", DATA_DIR: "/d", MONITOR_TOKEN: "abc", TIMEZONE: "Europe/Lisbon" };
  expect(loadConfig(env, [])).toMatchObject({ port: 9000, dataDir: "/d", token: "abc", timezone: "Europe/Lisbon" });
});

test("demo ignores personal settings and stays on this computer", () => {
  const env = { DATA_DIR: "/d", MONITOR_TOKEN: "abc", PORT: "9000" };
  expect(loadConfig(env, ["--demo"])).toMatchObject({
    demo: true, host: "127.0.0.1", port: 9000, dataDir: "./data/demo", token: undefined,
  });
});

test.each([{ PORT: "abc" }, { PORT: "70000" }, { TIMEZONE: "Mars/Base" }])("rejects %j by name", (env) => {
  expect(() => loadConfig(env, [])).toThrow(Object.keys(env)[0]);
});

test("Matter is opt-in and never runs in the demo", () => {
  expect(loadConfig({}, []).matter).toBe(false);
  expect(loadConfig({ MATTER: "on" }, []).matter).toBe(true);
  expect(loadConfig({ MATTER: "on" }, ["--demo"]).matter).toBe(false);
});

test("reads the Google settings, but never in the demo", () => {
  const env = { GOOGLE_CALENDAR_ID: "me@example.com", GOOGLE_KEY_FILE: "/k.json" };
  expect(loadConfig(env, []).google).toEqual({ calendarId: "me@example.com", keyFile: "/k.json" });
  expect(loadConfig({ GOOGLE_CALENDAR_ID: "me@example.com" }, []).google?.keyFile).toBe("./secrets/google.json");
  expect(loadConfig({}, []).google).toBeUndefined();
  expect(loadConfig(env, ["--demo"]).google).toBeUndefined();
});

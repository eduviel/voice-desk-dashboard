export interface Config {
  host: string;
  port: number;
  dataDir: string;
  token: string | undefined;
  timezone: string;
  demo: boolean;
  matter: boolean;
  google: { calendarId: string; keyFile: string } | undefined;
}

export function loadConfig(env: NodeJS.ProcessEnv, argv: string[]): Config {
  const demo = argv.includes("--demo");
  const port = Number(env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535");
  const timezone = env.TIMEZONE || "America/Sao_Paulo";
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    throw new Error(`TIMEZONE is not a known time zone: ${timezone}`);
  }
  return {
    // The demo needs no token because nothing outside this computer can reach it.
    host: demo ? "127.0.0.1" : "0.0.0.0",
    port,
    dataDir: demo ? "./data/demo" : env.DATA_DIR || "./data",
    token: demo ? undefined : env.MONITOR_TOKEN || undefined,
    timezone,
    demo,
    matter: !demo && env.MATTER === "on",
    google:
      !demo && env.GOOGLE_CALENDAR_ID
        ? { calendarId: env.GOOGLE_CALENDAR_ID, keyFile: env.GOOGLE_KEY_FILE || "./secrets/google.json" }
        : undefined,
  };
}

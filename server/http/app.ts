import type { ServerResponse } from "node:http";
import { resolve } from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { type Command, type Core, UnknownScreenError } from "../core/core.ts";
import type { ScreenInfo } from "../screens.ts";
import { isAllowed, tokenMatches } from "./auth.ts";

const COOKIE = "monitor_token";
const PING_MS = 15_000;

export interface Topic {
  current(): unknown;
  subscribe(listener: (value: any) => void): () => void;
}

export interface AppOptions {
  core: Core;
  screens: ScreenInfo[];
  staticDir: string;
  token?: string | undefined;
  topics?: Record<string, Topic>;
}

export function buildApp({ core, screens, staticDir, token, topics = {} }: AppOptions): FastifyInstance {
  const app = Fastify();
  // JSON only: a plain-text POST could be sent by any website without a preflight check.
  app.removeContentTypeParser("text/plain");

  app.addHook("onRequest", async (request, reply) => {
    reply.header("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; frame-ancestors 'self'");
    reply.header("X-Content-Type-Options", "nosniff");

    const url = new URL(request.raw.url ?? "/", "http://monitor");
    const urlToken = url.searchParams.get("token");
    if (urlToken !== null && tokenMatches(urlToken, token)) {
      url.searchParams.delete("token");
      reply.header(
        "Set-Cookie",
        `${COOKIE}=${encodeURIComponent(urlToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`,
      );
      return reply.redirect(url.pathname.replace(/^\/+/, "/") + url.search, 302);
    }
    const allowed = isAllowed(
      { ip: request.socket.remoteAddress ?? "", host: request.headers.host ?? "", token: requestToken(request) },
      token,
    );
    if (!allowed) return reply.code(401).send({ error: "Token required" });
  });

  app.register(fastifyStatic, { root: resolve(staticDir), prefix: "/screens/" });
  app.get("/", (_request, reply) => reply.sendFile("_shell/index.html"));

  app.get("/api/state", () => ({ ...core.state, screens }));

  app.post("/api/commands", async (request, reply) => {
    const command = parseCommand(request.body);
    if (!command) return reply.code(400).send({ error: "Invalid command" });
    try {
      return await core.execute(command);
    } catch (error) {
      if (error instanceof UnknownScreenError) return reply.code(404).send({ error: error.message });
      throw error;
    }
  });

  const streams = new Set<ServerResponse>();
  const allTopics: Record<string, Topic> = {
    state: { current: () => core.state, subscribe: (listener) => core.onChange(listener) },
    ...topics,
  };

  app.get("/api/stream", (_request, reply) => {
    reply.hijack();
    const response = reply.raw;
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    streams.add(response);
    const send = (name: string, value: unknown) =>
      response.write(`event: ${name}\ndata: ${JSON.stringify(value)}\n\n`);
    const stops = Object.entries(allTopics).map(([name, topic]) => {
      send(name, topic.current());
      return topic.subscribe((value) => send(name, value));
    });
    const ping = setInterval(() => response.write(": ping\n\n"), PING_MS);
    response.on("close", () => {
      clearInterval(ping);
      for (const stop of stops) stop();
      streams.delete(response);
    });
  });
  // Open streams would otherwise keep the server from shutting down.
  app.addHook("preClose", async () => {
    for (const stream of streams) stream.end();
  });

  return app;
}

function requestToken(request: FastifyRequest): string | undefined {
  const bearer = request.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (bearer) return bearer;
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const [name, value = ""] = part.trim().split("=", 2);
    if (name !== COOKIE) continue;
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function parseCommand(body: unknown): Command | null {
  if (typeof body !== "object" || body === null) return null;
  const { type, screen } = body as Record<string, unknown>;
  if (type === "rest" || type === "wake") return { type };
  if (type === "show" && typeof screen === "string") return { type, screen };
  return null;
}

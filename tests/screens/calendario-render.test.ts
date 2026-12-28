// @vitest-environment happy-dom
import { beforeEach, expect, test } from "vitest";
import { buildView } from "../../screens/calendario/model.ts";
import { render } from "../../screens/calendario/render.ts";

const NOW = new Date("2026-12-28T14:18:00-03:00");
const show = (title?: string, updatedAt: string | null = NOW.toISOString()) => {
  const events = title
    ? [{ id: "1", title, start: "2026-12-28T18:00:00Z", end: "2026-12-28T19:00:00Z", allDay: false }]
    : [];
  render(document.body, buildView({ events, updatedAt, timezone: "America/Sao_Paulo" }, NOW));
};

beforeEach(() => void (document.body.innerHTML = ""));

test("title is text, not HTML", () => {
  const nasty = "<img src=x onerror=alert(1)>";
  show(nasty);
  expect(document.querySelector("img")).toBeNull();
  expect(document.querySelector(".highlight .title")?.textContent).toBe(nasty);
});

test("shows when, countdown and today", () => {
  show("Dentista");
  expect(document.body.textContent).toContain("hoje 15:00");
  expect(document.body.textContent).toContain("em 42 min");
  expect(document.querySelector('[aria-current="date"]')?.textContent).toBe("28");
});

test("empty state shows Nada agendado", () => {
  show();
  expect(document.body.textContent).toContain("Nada agendado");
});

test("stale notice appears only when needed, and rendering again replaces the content", () => {
  show("Dentista", null);
  expect(document.querySelector(".stale")?.textContent).toBe("sem conexão com a agenda");
  show("Dentista");
  expect(document.querySelector(".stale")).toBeNull();
  expect(document.querySelectorAll(".highlight")).toHaveLength(1);
});

test("shows the current time", () => {
  show();
  expect(document.querySelector(".clock")?.textContent).toBe("14:18");
});

test("does not claim the day is free before the calendar was ever read", () => {
  show(undefined, null);
  expect(document.body.textContent).toContain("Agenda indisponível");
  expect(document.body.textContent).not.toContain("Nada agendado");
});

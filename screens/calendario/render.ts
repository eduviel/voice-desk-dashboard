import type { Item, View } from "./model.ts";

export function render(root: HTMLElement, view: View): void {
  root.replaceChildren(
    element("main", "", [
      highlight(view.highlight, view.emptyMessage),
      element("ul", "upcoming", view.upcoming.map(row)),
      ...(view.staleNotice ? [element("p", "stale", view.staleNotice)] : []),
    ]),
    element("aside", "month", [element("time", "clock", view.clock), ...month(view.month)]),
  );
}

function highlight(item: Item | null, emptyMessage: string): HTMLElement {
  if (!item) return element("section", "highlight empty", [element("h1", "title", emptyMessage)]);
  return element("section", "highlight", [
    element("p", "label", item.ongoing ? "Agora" : "Próximo"),
    element("h1", "title", item.title),
    element("p", "when", item.when),
    ...(item.countdown ? [element("p", "countdown", item.countdown)] : []),
  ]);
}

function row(item: Item): HTMLElement {
  return element("li", item.ongoing ? "ongoing" : "", [
    element("span", "when", item.when),
    element("span", "title", item.title),
  ]);
}

function month({ title, weeks, today, busyDays }: View["month"]): HTMLElement[] {
  const cells = weeks.flat().map((day) => {
    const cell = element("span", day !== null && busyDays.includes(day) ? "day busy" : "day", String(day ?? ""));
    if (day === today) cell.setAttribute("aria-current", "date");
    return cell;
  });
  const names = ["D", "S", "T", "Q", "Q", "S", "S"].map((name) => element("span", "weekday", name));
  return [element("h2", "", title), element("div", "grid", [...names, ...cells])];
}

/** Text always goes in as text, so an event title can never become markup. */
function element(tag: string, className: string, content: string | HTMLElement[]): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof content === "string") node.textContent = content;
  else node.append(...content);
  return node;
}

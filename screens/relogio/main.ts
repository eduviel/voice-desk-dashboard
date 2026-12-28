const time = document.querySelector("#time")!;
const date = document.querySelector("#date")!;
const timeFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

function tick(): void {
  const now = new Date();
  time.textContent = timeFormat.format(now);
  date.textContent = dateFormat.format(now);
}

tick();
setInterval(tick, 1000);

// As telas do produto no tema claro ou no escuro. "where" é o lugar do botão: "bar", "top" ou "widths".
// O tema do canvas não muda com ele.
import { canvas } from "../../system/canvas/part.mjs";
import { deviceOf, icon } from "../../system/icon/part.mjs";
import { portList } from "../../system/toolbar/part.mjs";
import { home, project } from "../example.mjs";

const DARK = { "../photo-overview-1440.jpg": "../photo-dark-overview-1440.jpg", "../photo-overview-390.jpg": "../photo-dark-overview-390.jpg", "../photo-menu-390.jpg": "../photo-dark-menu-390.jpg" };
const HALF = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" style="fill:currentColor"/></svg>';
const NAMES = { light: "Claro", dark: "Escuro" };
const gap = '<i class="gap"></i>';

export function themes({ where, start = "light", proto = "", open = "", go = {} }) {
  let now = start;
  let frame = proto;
  const one = (s) => document.querySelector(s);
  const other = () => (now === "light" ? "dark" : "light");
  const button = (kind = "text", key = true) => `<button class="${kind} product" data-switch data-mk="theme.switch" title="Ver as telas no ${NAMES[other()].toLowerCase()}  D" aria-label="Tema das telas: ${NAMES[now].toLowerCase()}">${HALF}<b>${NAMES[now]}</b>${key ? "<kbd>D</kbd>" : ""}</button>`;
  const sides = () => `<div class="seg" role="group" aria-label="Tema das telas" data-mk="theme.sides">${Object.entries(NAMES).map(([id, name]) => `<button data-theme-to="${id}" aria-pressed="${id === now}" title="Tema das telas  D">${name}</button>`).join("")}</div>`;
  const wide = { frame: "overview@Desktop", name: "Início", port: "Desktop", width: 1440 };
  const plain = home(); // Sem o tema que o canvas já desenha: cada opção põe o seu.
  plain.screens = plain.screens.map((x) => ({ ...x, ports: x.ports.map(({ dark, ...p }) => p) }));
  canvas({ project: project(), board: plain, notes: 3, ...(proto ? { mode: "use", proto: { ...wide, shade: "" } } : { selected: "overview" }), go });

  const put = (html, at, place) => at.insertAdjacentHTML(place, html);
  const menu = () => `${portList([{ id: "overview@Desktop", port: "Desktop", width: 1440 }, { id: "overview@Mobile", port: "Mobile", width: 390 }], frame)}<div class="line"></div>${Object.entries(NAMES).map(([id, name]) => `<button data-theme-to="${id}" role="menuitemradio" aria-checked="${id === now}">${icon("ok")}${HALF}<b>${name}</b></button>`).join("")}`;
  function show() {
    for (const img of document.querySelectorAll(".frame img")) {
      img.dataset.light ||= img.getAttribute("src");
      img.src = now === "dark" ? DARK[img.dataset.light] : img.dataset.light;
      img.parentElement.classList.toggle("dark", now === "dark");
    }
    for (const e of document.querySelectorAll(".themed")) e.remove();
    const themed = (html) => html.replaceAll('class="', 'class="themed ');
    if (where === "bar") put(themed(proto ? button("text", false) : gap + button()), one(proto ? "#port" : "#resolved"), "afterend");
    if (where === "top") put(sides().replace('class="seg', 'class="themed seg'), one(proto ? "#port" : ".lists"), proto ? "afterend" : "afterbegin");
    if (where === "widths" && proto) {
      one("#port span").textContent = `${frame.split("@")[1]}, ${NAMES[now].toLowerCase()}`;
      one("#menu").innerHTML = menu();
    }
    if (where === "widths" && !proto) chips();
  }
  function chips() {
    for (const p of document.querySelectorAll("#marks .port")) {
      p.querySelector("[data-switch]")?.remove();
      put(button("", false), p, "beforeend");
    }
  }
  if (where === "widths" && !proto) new MutationObserver((list) => list.some((m) => m.addedNodes.length) && chips()).observe(one("#marks"), { childList: true });
  const turn = (to) => { now = to; show(); };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    const list = one("#menu");
    if (b?.id === "port" && where === "widths") {
      list.hidden = !list.hidden;
      list.dataset.kind = "ports";
      list.style.left = `${b.offsetLeft}px`;
      b.setAttribute("aria-expanded", !list.hidden);
      return;
    }
    if (b?.dataset.use && open) dispatchEvent(new CustomEvent("muza:go", { detail: open })); // A barra é refeita a cada desenho.
    if (b?.dataset.port) {
      frame = wide.frame = b.dataset.port;
      list.hidden = true;
      one("#port").setAttribute("aria-expanded", false);
      one("#port svg").outerHTML = icon(deviceOf(frame.endsWith("Mobile") ? 390 : 1440));
      show();
      one("#repeat").click(); // Desenha de novo, na outra largura.
    } else if (b?.hasAttribute("data-switch")) turn(other());
    else if (b?.dataset.themeTo) turn(b.dataset.themeTo);
    else if (list && !list.hidden && !e.target.closest("#menu")) { list.hidden = true; one("#port").setAttribute("aria-expanded", false); }
  });
  document.addEventListener("keydown", (e) => e.key.toLowerCase() === "d" && !e.metaKey && !e.ctrlKey && turn(other()));
  for (const src of Object.values(DARK)) new Image().src = src;
  show();
}

// O que responde nas telas da interface. Cada tela já abre no estado que ela mostra; aqui só há o que se vê, nada é gravado.
const one = (s, r = document) => r.querySelector(s);
const all = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const stage = one("#stage");
const MOON = '<path d="M12.5 9.5A5 5 0 0 1 6.5 3.5a5 5 0 1 0 6 6z"/>';
const SUN = '<circle cx="8" cy="8" r="2.5"/><path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14M3.8 3.8l1 1M11.2 11.2l1 1M3.8 12.2l1-1M11.2 4.8l1-1"/>';
const keys = one("#keys");
const box = one("#pop");
const panel = one("#panel");

one("#toggle-side").onclick = () => document.body.classList.toggle("no-side");
one("#toggle-theme").onclick = () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  one("#toggle-theme svg").innerHTML = root.dataset.theme === "dark" ? SUN : MOON;
};
one("#show-keys").onclick = () => keys?.showModal();
if (keys) {
  keys.showModal();
  one("#close-keys").onclick = () => keys.close();
}

const mode = (name) => {
  for (const b of all("[data-mode]")) {
    b.setAttribute("aria-pressed", b.dataset.mode === name);
    stage.classList.toggle(`m-${b.dataset.mode}`, b.dataset.mode === name);
  }
};
for (const b of all("[data-mode]")) b.onclick = () => mode(b.dataset.mode);
one("#slow")?.addEventListener("click", (e) => e.currentTarget.setAttribute("aria-pressed", e.currentTarget.getAttribute("aria-pressed") !== "true"));

const showPanel = (on) => {
  panel.hidden = !on;
  stage.style.setProperty("--covered", on ? "344px" : "0px");
  one(panel.dataset.kind === "notes" ? "#notes" : "#toggle-list")?.setAttribute("aria-pressed", on);
};
if (panel) {
  one("[data-close-panel]").onclick = () => showPanel(false);
  if (panel.dataset.kind === "comments") one("#toggle-list").onclick = () => showPanel(panel.hidden);
  if (panel.dataset.kind === "notes") one("#notes").onclick = () => showPanel(panel.hidden);
}
for (const group of all(".seg")) for (const b of all("button", group)) b.onclick = () => all("button", group).forEach((o) => o.setAttribute("aria-pressed", o === b));

if (box) {
  const pin = one(".pin.on, .pin.new");
  const show = (on) => {
    box.hidden = !on;
    pin?.classList.toggle("on", on && !pin.classList.contains("new"));
    if (pin?.classList.contains("new")) for (const e of [pin, one(".target")]) e.hidden = !on;
  };
  for (const b of all("[data-close]", box)) b.onclick = () => show(false);
  if (pin && !pin.classList.contains("new")) pin.onclick = () => show(box.hidden);
  const opener = box.classList.contains("confirm") ? one("[data-approve]") : box.classList.contains("uses") ? one("[data-uses]") : null;
  if (opener) opener.onclick = () => show(box.hidden);
  one("textarea", box)?.addEventListener("focus", () => box.classList.add("writing"));
}

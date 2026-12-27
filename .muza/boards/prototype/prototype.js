// O protótipo em uso. As telas do projeto são fotos com lugares que respondem; nada é gravado.
const one = (s, r = document) => r.querySelector(s);
const all = (s, r = document) => [...r.querySelectorAll(s)];
const node = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const CLOSE = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const CHECK = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>';

// Cada lugar: nome, texto, [x, y, largura, altura] e o que faz: "go:tela", "state:foto" ou "dead".
const BOARDS = {
  booking: [
    { id: "desktop", name: "Desktop", width: 1280, src: "../foto-booking-desktop.jpg", status: "draft", parts: [
      ["back", "Voltar aos horários", [1060, 22, 150, 30], "dead"], ["title", "Reservar travessia", [172, 140, 430, 72]],
      ["field.name", "Nome", [172, 338, 544, 82]], ["field.email", "E-mail para o bilhete", [172, 443, 544, 82]], ["seats", "Lugares", [172, 549, 166, 86]],
      ["send", "Reservar", [172, 658, 544, 52], "go:desktop-done"], ["summary", "Ilha do Farol", [788, 148, 320, 200]]] },
    { id: "desktop-done", name: "Desktop, reservado", width: 1280, src: "../foto-booking-desktop-done.jpg", status: "draft", parts: [
      ["back", "Voltar aos horários", [1060, 22, 150, 30], "dead"], ["again", "Reservar outra", [172, 393, 168, 52], "go:desktop"]] },
    { id: "mobile", name: "Mobile", width: 390, height: 844, src: "../foto-booking-mobile.jpg", status: "draft", parts: [
      ["back", "Voltar aos horários", [220, 14, 152, 30], "dead"], ["title", "Reservar travessia", [20, 80, 330, 50]],
      ["field.email", "E-mail para o bilhete", [20, 366, 350, 82]], ["send", "Reservar", [20, 580, 350, 52], "go:mobile-done"]] },
    { id: "mobile-done", name: "Mobile, reservado", width: 390, height: 844, src: "../foto-booking-done.jpg", status: "draft", parts: [
      ["back", "Voltar aos horários", [220, 14, 152, 30], "dead"], ["again", "Reservar outra", [20, 341, 168, 52], "go:mobile"]] },
  ],
  home: [
    { id: "desktop", name: "Desktop", width: 1440, src: "../foto-home-desktop.jpg", status: "approved", parts: [
      ["hero.title", "A ilha fica a 35 minutos", [72, 112, 420, 180]], ["hero.book", "Reservar travessia", [72, 411, 197, 52], "dead"],
      ["hero.ferry", "Balsa", [760, 405, 592, 225]], ["today.list", "Saídas do dia", [464, 745, 904, 354]]] },
    { id: "desktop-b", name: "Desktop, horários primeiro", width: 1440, src: "../foto-home-desktop-b.jpg", status: "draft", alternative: true, parts: [] },
    { id: "mobile", name: "Mobile", width: 390, height: 844, src: "../foto-home-mobile.jpg", status: "approved", parts: [
      ["top.menu", "Menu", [322, 22, 44, 44], "state:menu"], ["hero.title", "A ilha fica a 35 minutos", [20, 108, 280, 120]],
      ["hero.book", "Reservar travessia", [20, 371, 197, 52], "dead"], ["today.list", "Saídas do dia", [20, 768, 350, 490]]],
      states: { menu: { src: "../foto-home-mobile-menu.jpg", parts: [
        ["top.menu", "Menu", [322, 22, 44, 44], "state:"], ["menu.hours", "Horários", [20, 86, 350, 57], "dead"], ["menu.islands", "Ilhas", [20, 143, 350, 59], "dead"],
        ["menu.car", "Com carro", [20, 203, 350, 57], "dead"], ["hero.title", "A ilha fica a 35 minutos", [20, 310, 280, 120]], ["hero.book", "Reservar travessia", [20, 572, 197, 52], "dead"]] } } },
  ],
};
const COMMENTS = {
  "home/mobile": [
    { part: "menu.car", at: [0.42, 0.5], state: "menu", steps: ["Menu"], talk: [["user", "Você", "26 de dez., 18:40", "Aqui eu esperava ver o preço. Levar o carro custa mais?"], ["agent", "Agente", "26 de dez., 18:52", "Custa R$ 48. Mostro o valor ao lado de “Com carro” ou só na página dela?"]] },
    { part: "hero.title", at: [0.86, 0.2], state: "", steps: [], talk: [["user", "Você", "26 de dez., 18:41", "O título está ótimo neste tamanho."]] },
  ],
  "booking/desktop": [{ part: "summary", at: [0.9, 0.1], state: "", steps: [], talk: [["user", "Você", "26 de dez., 18:32", "O total também podia aparecer aqui."]] }],
};
const NOTES = { "booking/desktop": ["field.email", "send"], "home/desktop": ["hero.ferry", "today.list"] };

const stage = one("#stage");
const view = one("#view");
const page = one("#page");
const marks = one("#marks");
const bar = one("#bar");
const menu = one("#menu");
const panel = one("#panel");
const board = stage.dataset.board;
const screens = BOARDS[board];
let current = null;
let state = "";
let steps = [];
let past = [];
let mode = stage.dataset.mode;
let opened = null; // { pin } ou { draft: { part, at } }
let chosen = -1;
let hovered = "";
let scale = 1;

const key = () => `${board}/${current.id}`;
const shown = () => (state ? current.states[state] : current);
const partOf = (name) => shown().parts.find((p) => p[0] === name);
const pins = () => COMMENTS[key()] || [];

function size() {
  const covered = panel && !panel.hidden ? 344 : 0;
  stage.style.setProperty("--covered", `${covered}px`);
  scale = Math.min(1, (stage.clientWidth - covered) / current.width);
  view.style.width = `${current.width * scale}px`;
  view.style.height = `${Math.min(stage.clientHeight, (current.height || Infinity) * scale)}px`;
  for (const b of all("button", page)) {
    const [x, y, w, h] = partOf(b.dataset.part)[2];
    b.style.cssText = `left:${x * scale}px;top:${y * scale}px;width:${w * scale}px;height:${h * scale}px`;
  }
  place();
}
function render(enter) {
  page.innerHTML = `<img alt="${esc(current.name)}" src="${shown().src}"${enter ? ' class="enter"' : ""}>${shown().parts.filter((p) => p[3]).map((p) => `<button data-part="${p[0]}" aria-label="${esc(p[1])}"></button>`).join("")}`;
  one("img", page).onload = place;
  one("#where span").textContent = current.name;
  one("#back").disabled = !past.length;
  for (const b of all("[data-screen]", menu)) b.setAttribute("aria-current", b.dataset.screen === current.id);
  size();
}
function open(id, keep) {
  if (current && !keep) past.push(current.id);
  current = screens.find((s) => s.id === id);
  state = "";
  steps = [];
  opened = null;
  chosen = -1;
  view.scrollTop = 0;
  one("#toast")?.remove();
  if (panel && !NOTES[key()]) panel.hidden = true;
  one("#notes").disabled = !panel || !NOTES[key()];
  one("#notes").setAttribute("aria-pressed", !!panel && !panel.hidden);
  render(true);
}

/* o que fica por cima da tela */
const box = (part) => {
  const v = view.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const [x, y, w, h] = part[2];
  return { x: v.left - s.left + x * scale, y: v.top - s.top + y * scale - view.scrollTop, w: w * scale, h: h * scale };
};
const inView = (y) => y > 0 && y < stage.clientHeight;
function place() {
  marks.replaceChildren();
  one("#pop")?.remove();
  const outline = (name, kind) => {
    const b = box(partOf(name));
    marks.append(node(`<div class="target ${kind}" style="transform:translate(${b.x}px,${b.y}px);width:${b.w}px;height:${b.h}px"></div>`));
  };
  if (mode === "use" && panel && !panel.hidden) {
    NOTES[key()].forEach((name, i) => {
      const b = box(partOf(name));
      if (i === chosen) outline(name, "notes");
      const m = node(`<button class="mark notes${i === chosen ? " on" : ""}" aria-label="Nota ${i + 1}" style="transform:translate(${b.x}px,${b.y}px)">${i + 1}</button>`);
      m.onclick = () => choose(i);
      marks.append(m);
    });
  }
  if (mode !== "comment") return;
  if (opened?.draft) outline(opened.draft.part, "");
  else if (hovered && partOf(hovered)) outline(hovered, "");
  let at = null;
  pins().forEach((c, i) => {
    const part = c.state === state && partOf(c.part);
    if (!part) return;
    const b = box(part);
    const p = { x: b.x + b.w * c.at[0], y: b.y + b.h * c.at[1] };
    if (!inView(p.y)) return;
    if (opened?.pin === c) at = p;
    const e = node(`<button class="pin${opened?.pin === c ? " on" : ""}" aria-label="Comentário ${i + 1}" style="transform:translate(${p.x}px,${p.y}px)">${i + 1}</button>`);
    e.onclick = () => { opened = opened?.pin === c ? null : { pin: c }; place(); };
    marks.append(e);
  });
  if (opened?.draft) {
    const b = box(partOf(opened.draft.part));
    at = { x: b.x + b.w * opened.draft.at[0], y: b.y + b.h * opened.draft.at[1] };
    marks.append(node(`<div class="pin new" style="transform:translate(${at.x}px,${at.y}px)">${pins().length + 1}</div>`));
  }
  if (at) talk(at);
}
function talk(at) {
  const c = opened.pin;
  const path = c ? c.steps : steps;
  const pop = node(`<div id="pop" role="dialog" data-mk="box" aria-label="${c ? "Comentário" : "Novo comentário"}"${c ? "" : ' class="writing"'}>
    <header><span class="where">${esc(current.name)}</span>${c ? `<button class="btn" data-resolve>${CHECK}Resolver</button>` : ""}<button aria-label="Fechar" class="icon" data-close>${CLOSE}</button></header>
    ${path.length ? `<p class="steps" data-mk="box.steps">Depois de clicar em <b>${path.map(esc).join("</b>, <b>")}</b></p>` : ""}
    ${c ? `<div class="talk">${c.talk.map(([who, name, when, text]) => `<div class="msg ${who}"><div><b>${name}</b><time>${when}</time></div><p>${esc(text)}</p></div>`).join("")}</div>` : ""}
    <footer><textarea aria-label="${c ? "Responder" : "Comentário"}" placeholder="${c ? "Responder" : "O que você mudaria aqui?"}"></textarea><div class="act"><span class="hint"><kbd>⌘</kbd><kbd>↵</kbd></span><button class="btn main" data-send>${c ? "Responder" : "Comentar"}</button></div></footer></div>`);
  stage.append(pop);
  const text = one("textarea", pop);
  text.value = opened.text || "";
  text.oninput = () => { opened.text = text.value; };
  text.onfocus = () => pop.classList.add("writing");
  const send = () => {
    if (!text.value.trim()) return text.focus();
    const line = ["user", "Você", "agora", text.value.trim()];
    if (c) c.talk.push(line);
    else (COMMENTS[key()] ||= []).push({ ...opened.draft, state, steps: [...steps], talk: [line] });
    opened = { pin: c || pins().at(-1) };
    return place();
  };
  one("[data-send]", pop).onclick = send;
  text.onkeydown = (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); };
  one("[data-close]", pop).onclick = () => { opened = null; place(); };
  one("[data-resolve]", pop)?.addEventListener("click", () => { COMMENTS[key()].splice(pins().indexOf(c), 1); opened = null; place(); });
  const right = at.x + 34 + 308 < stage.clientWidth;
  pop.style.transform = `translate(${right ? at.x + 34 : Math.max(8, at.x - 316)}px,${Math.max(8, Math.min(at.y - 34, stage.clientHeight - pop.offsetHeight - 64))}px)`;
  if (!c) text.focus({ preventScroll: true });
}

/* usar e comentar */
function setMode(next) {
  mode = next;
  stage.classList.toggle("m-comment", mode === "comment");
  for (const b of all("[data-mode]", bar)) b.setAttribute("aria-pressed", b.dataset.mode === mode);
  if (mode === "use") opened = null;
  if (mode === "comment") showBar();
  hovered = "";
  place();
}
page.onclick = (e) => {
  if (mode === "comment") {
    const v = view.getBoundingClientRect();
    const x = (e.clientX - v.left) / scale;
    const y = (e.clientY - v.top + view.scrollTop) / scale;
    const part = shown().parts.findLast(([, , r]) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]);
    opened = part && !opened ? { draft: { part: part[0], at: [(x - part[2][0]) / part[2][2], (y - part[2][1]) / part[2][3]] } } : null;
    return place();
  }
  const part = e.target.dataset.part && partOf(e.target.dataset.part);
  if (!part) return undefined;
  const [what, to] = part[3].split(":");
  if (what === "dead") return toast("Este link ainda não leva a uma tela");
  if (what === "go") return open(to);
  state = to;
  steps = state ? [...steps, part[1]] : []; // De volta ao começo, não há passos.
  return render(false);
};
page.onpointermove = (e) => {
  if (mode !== "comment" || opened) return;
  const v = view.getBoundingClientRect();
  const x = (e.clientX - v.left) / scale;
  const y = (e.clientY - v.top + view.scrollTop) / scale;
  const name = shown().parts.findLast(([, , r]) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3])?.[0] || "";
  if (name !== hovered) { hovered = name; place(); }
};
view.onscroll = place;
addEventListener("resize", size);

/* a barra: some no modo Usar e volta com o ponteiro embaixo */
let leaving = 0;
function showBar() {
  bar.classList.remove("away");
  clearTimeout(leaving);
  leaving = 0;
}
stage.addEventListener("pointermove", (e) => {
  if (mode === "comment" || !menu.hidden || e.clientY > stage.clientHeight - 80) return showBar();
  leaving ||= setTimeout(() => bar.classList.add("away"), 3000);
  return undefined;
});
let gone = 0;
function toast(text) {
  one("#toast")?.remove();
  stage.append(node(`<div id="toast" role="status">${esc(text)}</div>`));
  clearTimeout(gone);
  gone = setTimeout(() => one("#toast")?.remove(), 3600);
}

/* notas, telas e o resto da barra */
function choose(i) {
  chosen = chosen === i ? -1 : i;
  all(".fact", panel).forEach((f, n) => f.classList.toggle("on", n === chosen));
  if (chosen >= 0) view.scrollTop = partOf(NOTES[key()][i])[2][1] * scale - 160;
  place();
}
function showNotes(on) {
  if (!panel) return;
  panel.hidden = !on;
  one("#notes").setAttribute("aria-pressed", on);
  size();
}
const showMenu = (on) => {
  menu.hidden = !on;
  one("#where").setAttribute("aria-expanded", on);
};
const repeat = () => open(current.id, true);
const slow = () => {
  const on = stage.classList.toggle("slow");
  one("#slow").setAttribute("aria-pressed", on);
  if (on) repeat();
};
const back = () => past.length && open(past.pop(), true);
for (const b of all("[data-mode]", bar)) b.onclick = () => setMode(b.dataset.mode);
for (const b of all("[data-screen]", menu)) b.onclick = () => { showMenu(false); if (b.dataset.screen !== current.id) open(b.dataset.screen); };
all(".fact", panel || document.createElement("i")).forEach((f, i) => { f.onclick = () => choose(i); });
panel && (one("[data-close-panel]", panel).onclick = () => showNotes(false));
one("#where").onclick = () => showMenu(menu.hidden);
one("#notes").onclick = () => showNotes(panel?.hidden);
one("#repeat").onclick = repeat;
one("#slow").onclick = slow;
one("#back").onclick = back;
addEventListener("keydown", (e) => {
  if (e.target.matches("textarea") && e.key !== "Escape") return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const run = { c: () => setMode(mode === "use" ? "comment" : "use"), b: () => !one("#notes").disabled && showNotes(panel?.hidden), r: repeat, s: slow, Escape: () => {
    if (!menu.hidden) return showMenu(false);
    if (opened) { opened = null; return place(); }
    return panel && !panel.hidden ? showNotes(false) : undefined;
  } }[e.key];
  if (run) { e.preventDefault(); run(); }
});

current = null;
open(stage.dataset.screen, true);
if (stage.dataset.state) {
  state = stage.dataset.state;
  steps = ["Menu"];
  render(false);
}
setMode(mode);
if (stage.dataset.pin) { opened = { pin: pins()[stage.dataset.pin] }; place(); }
if (panel && !panel.hidden) choose(1);
showMenu("menu" in stage.dataset);

// O canvas montado: a lateral, a barra superior, as telas nos seus lugares e o que fica sobre elas.
// Uma tela do Muza chama "canvas" com os dados que mostra. As contas de lugar são as mesmas do app (geometry.mjs).
import { TITLE, PORT, GAP, actionsAt, apart, areaAt, beside, fit, place, prototypeSize, regionAt, roomOf, spread } from "./geometry.mjs";
import { esc } from "../icon/part.mjs";
import { STATES, markOf } from "../status/part.mjs";
import { markOfBoard, sidebar } from "../sidebar/part.mjs";
import { bar, protoBar, topbar } from "../toolbar/part.mjs";
import { SHADES, area, label, port } from "../label/part.mjs";
import { actions, option } from "../actions/part.mjs";
import { head, kindOf } from "../proposal/part.mjs";

const node = (html) => Object.assign(document.createElement("div"), { innerHTML: html }).firstElementChild;
const one = (s) => document.querySelector(s);
const put = (e, at) => {
  e.style.visibility = at ? "" : "hidden";
  if (!at) return;
  e.style.transform = `translate(${at.x}px,${at.y}px)`;
  for (const k of ["width", "height"]) if (at[k] !== undefined) e.style[k] = `${at[k]}px`;
};
// A largura de um nome ou de uma barra em cada forma, da que tem mais texto à que tem menos.
const sizesOf = (e, states, set) => states.map((s) => (set(e, s), { width: e.offsetWidth, height: e.offsetHeight }));
const cut = (e, n) => { e.dataset.cut = n; };
const form = (e, s) => { e.classList.toggle("over", s === "over"); e.classList.toggle("short", s === "short"); };

// project: a lateral. board: { id, name, screens, options }. O resto é o estado que a tela mostra:
// selected, mode, shade (o tema das telas), pins, marks, targets, panel, box, extra (avisos e janelas), proto, page, camera. "go" liga uma peça a outra tela.
export function canvas(s) {
  const { project, board, proto } = s;
  const about = project.boards.find((b) => b.id === board?.id);
  s.shade ||= "light";
  const dark = document.documentElement.dataset.theme === "dark";
  document.body.classList.toggle("proto", Boolean(proto));
  const frames = (board?.screens || []).flatMap((x) => (x.ports || []).map((p) => ({ id: `${p.name ? `${x.id}@${p.name}` : x.id}${p.theme === "dark" ? "~dark" : ""}`, set: x.id, screen: x, alternativeOf: x.alternativeOf, region: x.region !== false, ...p })));
  const won = (board?.options || []).filter((o) => o.won).flatMap((o) => o.screens);
  const open = project.boards.reduce((n, b) => n + (b.open || 0), 0);
  document.body.innerHTML = `${sidebar({ ...project, at: board?.id, dark })}
<div class="main">${topbar({ board: about, mark: about && markOfBoard(about), state: about && (about.title || STATES[about.state]), rounds: s.rounds, pins: s.boardPins, notes: s.notes, open, side: s.side, moreOpen: s.moreOpen === ":board" })}
  <main class="stage m-${s.mode || "move"}${s.page ? " bare" : ""}${won.length ? " decided" : ""}" id="stage" aria-label="Canvas" data-mk="canvas">
    <div id="areas"></div><div id="world"></div><div id="over"><div id="marks"></div>${s.box ? `<div id="pop" role="dialog" class="${s.box.kind || ""}" data-mk="box">${s.box.html}</div>` : ""}</div>
    ${s.page ? `<section id="page" aria-label="Princípios" data-mk="page">${s.page}</section>` : ""}
    <div class="foot">${proto ? protoBar({ shade: s.shade, ...proto }) : frames.length ? bar({ mode: s.mode, resolved: s.resolved, showing: s.showing }) : ""}</div>
    ${s.panel ? `<section id="panel" data-mk="panel">${s.panel}</section>` : ""}${s.extra || ""}
  </main>
</div>${s.dialog || ""}`;
  for (const f of frames) one("#world").append(node(`<div class="frame${won.includes(f.set) ? " won" : ""}" data-id="${esc(f.id)}">${f.src ? `<img ${proto ? 'style="display:block;width:100%"' : 'class="photo"'} alt="${esc(f.screen.name)}" src="${s.shade === "dark" && f.dark || f.src}">` : ""}</div>`));
  if (s.dialog) one("dialog").showModal();
  const draw = () => arrange(s, frames);
  new ResizeObserver(draw).observe(one("#stage"));
  draw();
  react(draw);
  turn(s, frames, draw);
  for (const [what, screen] of Object.entries(s.go || {})) for (const e of document.querySelectorAll(what)) e.setAttribute("data-go", screen);
}

function arrange(s, frames) {
  const [stage, marks, areas, world] = ["#stage", "#marks", "#areas", "#world"].map(one);
  const bounds = stage.getBoundingClientRect();
  const panel = one("#panel");
  const wide = bounds.width >= 700; // Numa janela estreita o painel fica por cima do canvas.
  const covered = panel && wide ? 344 : 0;
  stage.style.setProperty("--covered", `${covered}px`);
  stage.classList.toggle("narrow", !wide);
  const view = { width: bounds.width - covered, height: bounds.height };
  marks.replaceChildren();
  areas.replaceChildren();
  if (!frames.length) return s.box && box(s, view, () => null);
  const add = (html, layer = marks) => layer.appendChild(node(html));
  let layout, cam;
  if (s.proto) {
    const f = frames.find((x) => x.id === s.proto.frame);
    const { width, height, scale } = prototypeSize({ ...f, view: f.height, fixed: false }, view);
    layout = { boxes: { [f.id]: { x: 0, y: 0, width, height } }, areas: [], sets: {} };
    cam = { x: (view.width - width * scale) / 2, y: (view.height - height * scale) / 2, z: scale };
    for (const e of world.children) e.classList.toggle("on", e.dataset.id === f.id);
  } else {
    layout = place(frames, s.board.options ? s.board.options.map((o) => frames.filter((f) => o.screens.includes(f.set)).map((f) => f.id)) : null);
    cam = s.camera ? s.camera(layout, view) : fit(layout.size, view, layout.over);
    one("#zoom").textContent = `${Math.round(cam.z * 100)}%`;
  }
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
  stage.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
  for (const e of world.children) if (layout.boxes[e.dataset.id]) put(e, layout.boxes[e.dataset.id]);
  const onScreen = (o) => ({ x: cam.x + o.x * cam.z, y: cam.y + o.y * cam.z, width: o.width * cam.z, height: o.height * cam.z });
  // Um elemento dentro de uma tela: { frame, x, y, width, height }, nas medidas dela.
  const inside = (p) => { const b = layout.boxes[p.frame]; return onScreen({ x: b.x + p.x, y: b.y + p.y, width: p.width || 0, height: p.height || 0 }); };
  const spot = (p) => (({ x, y }) => ({ x, y }))(inside(p));
  const around = (o, by) => ({ x: o.x - by, y: o.y - by, width: o.width + 2 * by, height: o.height + 2 * by });
  const bars = [];
  const named = (html, width, at, canGrow = false) => {
    const e = add(html);
    const sizes = sizesOf(e, [0, 1, 2, 3], cut);
    const room = width(sizes[0].width);
    const fits = sizes.findIndex((x) => x.width <= room);
    cut(e, fits === -1 ? 3 : fits);
    const tall = canGrow && fits === -1 && room >= 100; // O nome que não cabe usa uma segunda linha, para cima.
    e.classList.toggle("tall", tall);
    put(e, { x: at.x, y: at.y - (tall ? 16 : 0), width: room });
    return tall;
  };
  const edge = (a) => (a.region === undefined ? areaAt : regionAt)(a, cam, layout.room);
  for (const a of layout.areas) {
    const o = edge(a);
    if (a.region !== undefined) { put(add(`<div class="region${s.board.system ? " system" : ""}"></div>`, areas), o); continue; }
    const about = a.group === undefined ? null : s.board.options[a.group];
    put(add(`<div class="area ${about ? kindOf(about) : ""}"></div>`, areas), o);
    const n = about ? a.group - (s.board.options[0].current ? 1 : 0) : 0;
    const name = s.board.screens.find((x) => x.id === a.id)?.name;
    named(about ? head(about, { n, pins: about.pins }) : area(`${a.others === 1 ? "1 alternativa" : `${a.others} alternativas`} para ${name}`), (w) => Math.max(26, o.width, Math.min(o.width + layout.room.across * cam.z - 2 * o.side - 8, w)), { x: o.x, y: o.y - TITLE });
    if (about) bars.push({ e: add(option(about, { closed: Boolean(s.closed), n })), o, room: roomOf(Object.fromEntries(layout.areas.map((x) => [x.group, x])), a.group), always: true });
  }
  for (const x of s.proto ? [] : s.board.screens) {
    const own = frames.filter((f) => f.set === x.id);
    if (!own.length) continue;
    const home = layout.areas.find((a) => a.region === x.id);
    const set = onScreen(layout.sets[x.id]);
    const r = home ? edge(home) : null;
    const up = !home && layout.sets[x.id].region ? PORT : 0;
    const o = r || { ...set, y: set.y - up, height: set.height + up };
    const roomy = r ? r.level === "full" : layout.areas.every((a) => edge(a).level === "full");
    const role = s.board.options ? "" : x.alternativeOf ? "alternativa" : s.board.screens.some((y) => y.alternativeOf === x.id) ? "atual" : "";
    let tall = false;
    if (roomy) {
      const free = o.width < 330 ? Math.min(330, o.width + GAP * cam.z - 8) : o.width;
      tall = named(label(x, { selected: s.selected === x.id, pins: x.pins, role, inProposal: Boolean(s.board.options) }), (w) => Math.max(26, o.width, Math.min(free, w)), { x: o.x, y: o.y - TITLE }, true);
      if (layout.sets[x.id].region) for (const f of own) {
        const b = onScreen(layout.boxes[f.id]);
        const e = add(port(f.name, f.width, { now: f.dark && s.shade, theme: f.theme }));
        const at = sizesOf(e, [0, 1, 2, 3], cut).findIndex((z) => z.width <= b.width + GAP * cam.z - 6);
        cut(e, Math.max(0, at));
        put(e, at === -1 ? null : { x: b.x, y: b.y - PORT });
      }
    }
    if (x.broken) for (const f of own) put(add('<div class="broken"><b>Esta tela não abriu</b></div>'), onScreen(layout.boxes[f.id]));
    if (s.selected === x.id) put(add(`<div class="outline${home ? " round" : ""}"></div>`), home ? o : around(set, 2));
    if (!s.board.options) bars.push({ e: add(actions(x, { archived: s.closed, moreOpen: s.moreOpen === x.id })), o, room: roomOf(layout.sets, x.id), over: tall ? TITLE + 16 : TITLE, first: s.selected === x.id });
  }
  const wanted = bars.map((b) => {
    const [full, plain, short] = sizesOf(b.e, ["over", "", "short"], form);
    const fits = [plain, short].find((z) => z.width <= b.room * cam.z - 8);
    if (!b.first && !(fits && (b.always || cam.z >= 0.6 || b.o.width >= plain.width + 24))) return { b };
    const now = fits || plain;
    let at = actionsAt(b.o, now, view, b.over);
    const over = at?.over;
    if (over) at = actionsAt(b.o, full, view, b.over);
    if (over && s.mode === "comment" && !b.first) at = null;
    return { b, at, state: over ? "over" : now === short ? "short" : "", box: at && { ...at, ...(over ? full : now) } };
  }).sort((a, b) => Boolean(b.b.first) - Boolean(a.b.first));
  const shown = wanted.filter((w) => w.at);
  const free = apart(shown.map((w) => w.box));
  for (const w of wanted) {
    const ok = w.at && free[shown.indexOf(w)];
    form(w.b.e, w.state);
    put(w.b.e, ok ? { x: w.at.x, y: w.at.y } : null);
  }
  for (const t of s.targets || []) put(add(t.html), around(inside(t), 1.5));
  for (const p of s.pins || []) put(add(p.html), spot(p));
  const points = spread((s.marks || []).map((m) => inside(m)), 24);
  (s.marks || []).forEach((m, n) => put(add(m.html), { x: points[n].x, y: points[n].y }));
  if (s.box) box(s, view, inside);
  return undefined;
}

// A caixa fica ao lado do pino, ou embaixo do que a abriu.
function box(s, view, inside) {
  const pop = one("#pop");
  const own = { width: pop.offsetWidth, height: pop.offsetHeight };
  const { under, beside: point, right } = s.box;
  if (point) return put(pop, (({ x, y }) => ({ x, y }))(beside(inside(point), own, view)));
  const r = one(under)?.getBoundingClientRect();
  const b = one("#stage").getBoundingClientRect();
  const x = !r ? 8 : right ? r.right - b.left - own.width : r.left - b.left - 8;
  const y = r ? r.bottom - b.top + 8 : 8;
  return put(pop, { x: Math.max(8, Math.min(x, view.width - own.width - 8)), y: Math.max(8, Math.min(y, view.height - own.height - 8)) });
}

// Trocar o tema das telas muda as fotos, e nada mais no canvas.
function turn(s, frames, draw) {
  const flip = () => {
    if (!frames.some((f) => f.dark)) return;
    s.shade = s.shade === "dark" ? "light" : "dark";
    for (const f of frames) if (f.dark) one(`.frame[data-id="${f.id}"] img`).src = s.shade === "dark" ? f.dark : f.src;
    if (one("#shade")) one("#shade span").textContent = SHADES[s.shade];
    draw();
  };
  document.addEventListener("click", (e) => e.target.closest("[data-shade],#shade") && flip());
  document.addEventListener("keydown", (e) => e.key.toLowerCase() === "d" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest("input,textarea") && flip());
}

// O que responde em qualquer tela: a lateral, o tema, as pastas e as escolhas lado a lado. Nada é gravado.
function react(draw) {
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "toggle-side") document.body.classList.toggle("no-side");
    if (b.id === "toggle-theme") document.documentElement.dataset.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    if (b.id === "close-keys") one("dialog").close();
    if (b.id === "show-keys") one("dialog")?.showModal();
    if (b.dataset.fold !== undefined) {
      const on = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", on);
      document.getElementById(b.getAttribute("aria-controls")).hidden = !on;
    }
    if (b.dataset.mode && !b.closest("#proto")) {
      for (const o of document.querySelectorAll("#bar [data-mode]")) o.setAttribute("aria-pressed", o === b);
      one("#stage").classList.replace(b.dataset.mode === "comment" ? "m-move" : "m-comment", `m-${b.dataset.mode}`);
    }
    if (b.closest(".seg")) for (const o of b.parentElement.children) o.setAttribute("aria-pressed", o === b);
    draw();
  });
  // O olho do pino do que mudou segue o mouse.
  document.addEventListener("pointermove", (e) => {
    for (const p of document.querySelectorAll(".pupil")) {
      const r = p.closest("svg").getBoundingClientRect();
      const [x, y] = [e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2];
      const far = Math.hypot(x, y) || 1;
      const by = (13 * Math.min(1, far / 40)) / far;
      p.style.transform = `translate(${x * by}px,${y * by}px)`;
    }
  });
  document.addEventListener("input", (e) => e.target.closest("#pop")?.classList.toggle("writing", e.target.value !== ""));
}

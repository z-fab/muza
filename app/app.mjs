import { GAP, PORT, TITLE, actionsAt, apart, areaAt, beside, center, destination, elementAt, fit, fromCenter, inWidth, isMissing, near, partOf, place, pointOf, prototypeSize, regionAt, roomOf, seenOf, spread, toWorld, withStep, zoomAt } from "./geometry.mjs";
import { line, quick, renamed, unwritten, withPending, without } from "./pending.mjs";
import { EYE, audit, compose, count, day, deviceOf, dot, esc, filtered, hint, icon, isFree, list, mark, notes, ports, principles, screens, textOf, thread } from "./views.mjs";
import { WORDS } from "./words.mjs";

const $ = (s) => document.querySelector(s);
const node = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstChild;
};
const stored = (name) => {
  try {
    return localStorage.getItem(name) || "";
  } catch { // private window
    return "";
  }
};
const store = (name, value) => {
  try {
    localStorage.setItem(name, value);
  } catch { /* private window */ }
};
const still = matchMedia("(prefers-reduced-motion:reduce)");

const stage = $("#stage");
const world = $("#world");
const areas = $("#areas");
const marks = $("#marks");
const pop = $("#pop");
const panel = $("#panel");
const page = $("#page"); // The principles, that are read and not seen on the canvas.
const protoBar = $("#proto");
const menu = $("#menu");
const COMMAND = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
let T = WORDS.en;
let data = null; // What the page shows: the last data of the server ("truth") with what is still being written.
let truth = null;
let pending = []; // What the user did and is not in "truth" yet, in order.
let working = ""; // The button that waits for the server: "choose 0", "confirm", "file" or "undo <what>".
let board = null; // The one on the canvas; null when there is none.
let selected = ""; // The first frame of the screen, that names the ones of its other widths.
const picked = new Map(); // The round that the user chose to see, by proposal.
let listing = false; // The list of rounds is open.
let cam = { x: 0, y: 0, z: 1 };
let layout = place([]);
let untouched = true; // Nobody moved the camera since the board opened: keep it fitted while the screens load.
let mode = "move"; // "move" or "comment" on the canvas; "use" or "comment" in the prototype
let proto = null; // The screen open as a prototype: { id, width, first, cam, untouched, past, steps }, with the width that the user chose
let slow = false;
let opened = null; // The box on the canvas: { kind: "new", frame, anchor, at }, { kind: "new", whole, frame, on, name }, { kind: "file", board }, { kind: "stuck", why, target }, { kind: "thread", id } { kind: "confirm", frame, seen }, { kind: "uses", frame } or { kind: "more", place, frame }
let side = { kind: "", frame: "", item: -1 }; // The panel: "comments", "audit" or "notes", and the item chosen in it.
let filter = "open";
let search = "";
let shade = "light"; // The theme of the screens, for a project with both. The one of the canvas is another thing.
let showDone = stored("muza-resolved") === "yes"; // The faded pins of what was resolved.
let erased = null; // The conversation as it was before the last thing deleted, for its Undo.
let flyTo = ""; // The comment that waits for its screen to say where the element is.
const drafts = new Map(); // What was typed and not sent yet, by box.
const heights = new Map(); // By screen and width: what each screen said, kept while it is out of the canvas.
const spots = new Map(); // By screen and width: where its elements are.
const entering = new Set(); // The ones that are still entering: what is not seen may still appear.
const frames = new Map(); // By id: { info, element, iframe, old, src }: "old" is the version before, shown until the new one is ready, and "photo" what is there from far.
let drawn = []; // What follows the camera: { element, at() }
let names = []; // The name over each screen and each width: { element, at(), spot }.
let bars = []; // The actions of each screen: { id, element, name, edge(), room, sizes, spot }
let eyes = []; // The pupils of the pins of what changed.
let points = []; // The marks of an audit or of the notes: { n, frame, anchor, spot }

/* ---------- the screens ---------- */
// A proposal shows one round at a time: the one that was chosen, or the last.
const roundOf = (b) => {
  const n = picked.get(b.id) ?? b.choice?.round ?? b.rounds.length - 1;
  return Math.min(n, b.rounds.length - 1);
};
const groupsOf = (b) => {
  const r = b.rounds?.[roundOf(b)];
  return r ? [...(r.current.length ? [{ current: true, frames: r.current }] : []), ...r.options] : [];
};
const framesOf = (b) => {
  if (!b) return [];
  if (!b.rounds) return b.frames.map(inShade);
  return groupsOf(b).flatMap((g) => g.frames.map((id) => ({ ...inShade(b.frames.find((f) => f.id === id)), letter: g.letter || "" })));
};
/* the two themes: a screen has one frame that shows either, and an item of the Design System has one for each */
const THEMES = ["light", "dark"];
const hasBoth = () => data.themes?.length > 1;
const otherShade = (t = shade) => THEMES.find((x) => x !== t);
const inShade = (f) => (f.dark && shade === "dark" ? { ...f, ...f.dark, theme: "dark", key: `${f.key}~dark`, place: f.key } : f);
const placeOfFrame = (f) => f.place || f.key; // The same in both themes of a screen.
// In the prototype there is only one frame, so the ones of the other theme are out.
const ofShade = (list) => list.filter((f) => !hasBoth() || !f.theme || f.theme === shade);
const twin = (f) => [...frames.values()].find((o) => o.info.set === f.set && o.info.width === f.width && o.info.theme === otherShade(f.theme))?.info;
// A comment is seen in the theme where it was made. What is about the whole has none.
const isHere = (c) => !c.theme || !hasBoth() || !frames.get(c.frame)?.info.theme || frames.get(c.frame).info.theme === c.theme;
const looked = new Map(); // By screen, width and theme: the version that was on the screen.
// The other theme, when some of these were not seen in it as they are now.
const notSeen = (ids) => {
  const missed = !hasBoth() ? null : ids.map((id) => frames.get(id)?.info).find((f) => f?.dark && looked.get(f.theme === "dark" ? f.place : `${f.key}~dark`) !== f.seen);
  return missed ? T.notSeenIn[otherShade(missed.theme)] : "";
};
function keepShade(next) {
  shade = next;
  store(`muza-shade ${data.root}`, next);
}
function turnShade(next = otherShade()) {
  if (!hasBoth() || next === shade) return;
  const other = proto && !frames.get(proto.id).info.dark && twin(frames.get(proto.id).info);
  keepShade(next);
  if (other) return visit(other.id, true);
  if (!board) return;
  sync();
  if (untouched && !proto) fitAll(false, layout.size && opening());
  mount();
  draw();
}
const shadeButton = () => `<button class="shade" data-shade title="${T.seeIn[otherShade()]}  D" aria-label="${T.shadeOf(T.shades[shade].toLowerCase())}">${icon("shade")}<b>${T.shades[shade]}</b></button>`;
// The screens that go along with this one: in a proposal, the ones of its option.
const siblings = (id) => {
  const group = groupsOf(board).find((g) => g.frames.includes(id));
  return ofShade(group ? framesOf(board).filter((f) => group.frames.includes(f.id)) : framesOf(board));
};
// A screen has a frame for each of its widths, one after the other, and what is about all of it goes with the first.
const firsts = (list) => list.filter((f) => f.set === f.id);
const ofSet = (id) => [...frames.values()].filter((f) => f.info.set === id);
const isClosed = (b) => Boolean(b?.archived || b?.choice);
const whyClosed = (b) => (b?.archived ? T.readOnly : T.decidedOnly);
// Until a theme says how tall it is, it is as tall as in the other one: the screens stay where they are.
const tallOf = (f) => heights.get(f.key) || (f.dark && heights.get(f.place || `${f.key}~dark`)) || f.view;
const heightOf = (f) => (f.fixed || !f.src ? f.view : Math.max(f.kind === "screen" ? f.view : 0, tallOf(f)));

function arrange() {
  if (proto) return arrangeProto();
  layout = place([...frames.values()].map((f) => ({ ...f.info, height: heightOf(f.info) })), board?.rounds ? groupsOf(board).map((g) => g.frames) : null);
  for (const [id, f] of frames) {
    const b = layout.boxes[id];
    f.element.style.cssText = `transform:translate(${b.x}px,${b.y}px);width:${b.width}px;height:${b.height}px`;
  }
}

// From far each screen is a photo of its version, and from near it is a living page. A screen with no photo yet is a page
// from far too, and the photos are taken later, when nothing is loading.
const NEAR = 0.4; // The zoom that shows enough of a screen to judge it.
const FAR = 0.35; // It only goes back to the photos a little after, so the limit does not blink.
const MOST = 12; // Living pages at a time, among the ones that have a photo.
const COMING = [6, 24]; // Pages that load together: a few until the first one is there, so that it comes early.
const KEEP = 12;
let isNear = false;
const taken = new Map(); // By name of photo: how tall it is. The ones that were taken after the data came.
const broken = new Set(); // The photos that did not open.
const photoOf = ({ photo, tall }) => (!photo || broken.has(photo) ? 0 : tall || taken.get(photo) || 0);
const hasPhoto = (f) => Boolean(f.photo) && f.photo.name === f.info.photo;
const isComing = (f) => Boolean(f.iframe?.classList.contains("coming"));
// What is on the screen is the version there is now, and not the one before.
const isShown = (f) => (f.iframe && f.src === f.info.src && !isComing(f)) || (hasPhoto(f) && !f.old);
const isPicked = (id) => selected !== "" && frames.get(id).info.set === selected;
function mount() {
  if (!board) return;
  const view = bounds;
  const live = proto?.id;
  isNear = cam.z >= (isNear ? FAR : NEAR);
  const wanted = fromCenter(layout.boxes, cam, view, near(layout.boxes, cam, view, 0.5));
  const keep = new Set(near(layout.boxes, cam, view, 2));
  const real = new Set(wanted.filter((id, n) => id === live || isPicked(id) || (isNear && n < MOST) || !photoOf(frames.get(id).info)));
  const shown = new Set(wanted);
  let living = 0;
  let coming = 0;
  let most = COMING[0];
  let freed = false;
  for (const [id, f] of frames) {
    if (!f.info.src) { // Its file is gone: nothing of before stays there.
      unmount(f);
      f.photo?.remove();
      f.photo = f.next = null;
    } else if (f.iframe && f.src !== f.info.src) {
      if (shown.has(id)) retire(f);
      else unmount(f);
    }
    if (isShown(f)) looked.set(f.info.key, f.saw = f.info.seen);
    living += Boolean(f.iframe);
    coming += isComing(f);
    if (isShown(f)) [, most] = COMING;
  }
  for (const id of [...wanted, ...[...frames.keys()].filter((k) => !shown.has(k))]) {
    const f = frames.get(id);
    const { info } = f;
    if (id !== live && info.src && photoOf(info)) develop(f); // Of the whole board: they are light, and a jump far away finds them there.
    if (!f.iframe && real.has(id) && info.src && (coming < most || id === live || isPicked(id))) {
      const iframe = document.createElement("iframe");
      iframe.sandbox = "allow-scripts allow-forms";
      iframe.name = `${id === live ? "live" : ""} ${slow ? "slow" : ""}`;
      iframe.tabIndex = id === live && mode === "use" ? 0 : -1;
      iframe.title = info.name;
      // On the canvas "vh" is a part of the first window; in the prototype, of the window there is.
      iframe.src = id === live ? info.src.replace(/([?&])h=\d+/, `$1h=${layout.boxes[id].height}`) : info.src;
      if (id === live) proto.steps = [];
      f.iframe = iframe;
      f.src = info.src;
      failures.delete(info.key);
      iframe.className = "coming";
      iframe.addEventListener("load", () => reveal(f, iframe));
      setTimeout(() => reveal(f, iframe), 10000); // A file that never ends to load does not hide the screen.
      f.element.append(iframe);
      living += 1;
      coming += 1;
    } else if (f.iframe && (shown.has(id) ? !real.has(id) && hasPhoto(f) : !keep.has(id) && living > KEEP)) {
      if (isComing(f)) {
        coming -= 1;
        freed = true;
      }
      unmount(f);
      living -= 1;
    }
    // The photo knows where the elements are, for the pins and the comments.
    if (!f.iframe && hasPhoto(f) && !spots.has(info.key)) tellPhoto(f);
    f.element.classList.toggle("loading", !f.old && !(f.photo && id !== live) && (isComing(f) || (!f.iframe && real.has(id) && Boolean(info.src))));
    f.element.classList.toggle("off", !f.iframe && !f.photo && !f.old);
  }
  if (freed) mountSoon(); // Another one can load in its place.
  askPhotos(wanted);
}
let mounting = 0;
const mountSoon = () => { mounting ||= requestAnimationFrame(() => { mounting = 0; mount(); }); };
// The version that is on the screen stays there until the new one can take its place.
function retire(f) {
  if (isComing(f)) f.iframe.remove();
  else {
    f.old?.remove();
    f.old = f.iframe;
  }
  f.iframe = null;
}
function reveal(f, iframe) {
  if (f.iframe !== iframe || !iframe.classList.contains("coming")) return;
  iframe.classList.remove("coming");
  f.element.classList.remove("loading");
  const { old, photo } = f;
  f.old = null;
  if (photo && !hasPhoto(f)) f.photo = null;
  setTimeout(() => { // After the new one covers it.
    old?.remove();
    if (photo !== f.photo) photo?.remove();
  }, 250);
  mountSoon(); // Another one can load.
}
function unmount(f) {
  f.iframe?.remove();
  f.old?.remove();
  f.iframe = f.old = null;
  f.element.classList.remove("loading");
}
// The photo of this version comes under what is there, and takes its place when it is ready.
function develop(f) {
  const name = f.info.photo;
  if (hasPhoto(f) || f.next?.name === name) return;
  const image = new Image();
  image.name = name;
  image.alt = "";
  image.className = "photo";
  image.draggable = false;
  image.src = `photo/${name}.webp`;
  f.next = image;
  image.decode().then(() => {
    if (f.next !== image) return;
    f.next = null;
    if (f.info.photo !== name) return;
    f.photo?.remove();
    f.photo = image;
    f.element.prepend(image);
    if (!f.iframe) {
      f.old?.remove();
      f.old = null;
      measured(f);
      tellPhoto(f);
    }
    mountSoon();
  }, () => {
    if (f.next === image) f.next = null;
    broken.add(name);
    mountSoon();
  });
}
async function tellPhoto(f) {
  const name = f.info.photo;
  if (f.telling === name) return;
  f.telling = name;
  const said = await fetch(`photo/${name}.json`).then((res) => (res.ok ? res.json() : null)).catch(() => null);
  f.telling = "";
  if (!said || !Array.isArray(said.places) || f.iframe || f.info.photo !== name || frames.get(f.info.id) !== f) return;
  if (said.error) broke(f, said.error);
  placed(f, said.places, false);
}
// Asks for the photos that this board does not have, from the center of the window, when nothing is loading.
let noPhotos = false; // There is no browser to take them.
let wish;
const wished = new Set();
function askPhotos(order) {
  clearTimeout(wish);
  if (noPhotos || proto) return;
  const missing = () => [...new Set([...order, ...frames.keys()])].map((id) => frames.get(id)?.info).filter((i) => i?.src && i.photo && !photoOf(i) && !broken.has(i.photo)).map((i) => i.photo);
  if (!missing().some((n) => !wished.has(n))) return;
  wish = setTimeout(async () => {
    if (document.hidden || [...frames.values()].some(isComing)) return askPhotos(order);
    const names = missing();
    for (const n of names) wished.add(n);
    const res = await fetch("photos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ names }) }).catch(() => null);
    if (res?.ok) noPhotos = (await res.json()).off;
    else for (const n of names) wished.delete(n);
    return undefined;
  }, 1500);
}
function photoTaken({ name, tall }) {
  taken.set(name, tall);
  for (const f of frames.values()) if (f.info.photo === name) measured(f);
  mountSoon();
}
// With no page to say it, the photo says how tall the screen is.
function measured(f) {
  const tall = photoOf(f.info);
  // What the living page of this same version said is worth more.
  if (!tall || f.iframe || (f.src === f.info.src && heights.has(f.info.key)) || heights.get(f.info.key) === tall) return;
  heights.set(f.info.key, tall);
  redo(true);
}
// Many screens speak at the same time while they load: what follows from it is drawn once.
let due = null;
function redo(all) {
  if (due) {
    due.all ||= all;
    return;
  }
  due = { all };
  requestAnimationFrame(() => {
    const now = due;
    due = null;
    if (!board) return;
    if (now.all && !proto) {
      arrange();
      if (untouched) look(opening());
    }
    labels();
    if (opened?.kind === "thread") box();
    draw();
  });
}
function placed(f, places, comes) {
  const list = places.slice(0, 5000).filter((o) => Array.isArray(o) && typeof o[0] === "string" && (o.length === 5 || o.length === 9) && o.slice(1).every(Number.isFinite));
  const names = (l) => l && JSON.stringify(l.map((o) => o[0]));
  const before = spots.get(f.info.key);
  const waited = entering.has(f.info.key);
  spots.set(f.info.key, list);
  if (comes) entering.add(f.info.key);
  else entering.delete(f.info.key);
  if (names(before) !== names(list) || waited !== entering.has(f.info.key)) redo(false);
  draw();
  const waiting = data.comments.find((c) => c.id === flyTo);
  if (waiting?.frame === f.info.id && waiting.board === board.id && isKnown(waiting)) reach(waiting);
}
function broke(f, message) {
  failures.set(f.info.key, { src: f.info.src, text: T.scriptError(String(message).slice(0, 300)) });
  if (f.info.id === proto?.id) toast(failure(f.info), true, "error");
  redo(false);
  sidebar();
}

addEventListener("message", (e) => {
  const f = [...frames.values()].find((x) => x.iframe && x.iframe.contentWindow === e.source);
  const said = e.data;
  if (!f || said === null || typeof said !== "object") return;
  const live = f.info.id === proto?.id;
  if (live) reveal(f, f.iframe); // In the prototype the entrance of the screen has to be seen from its start.
  if (said.muza === "places" && Array.isArray(said.list)) {
    placed(f, said.list, said.entering === true);
  } else if (said.muza === "top" && typeof said.name === "string") {
    top = { frame: f.info.id, x: said.x, y: said.y, name: said.name };
    answered();
    hover();
  } else if (live && said.muza === "key" && typeof said.key === "string") press(said.key);
  else if (live && said.muza === "pointer" && Number.isFinite(said.y)) stir(cam.y + said.y * cam.z);
  else if (live && said.muza === "go" && typeof said.to === "string") {
    const to = destination(said.to.trim().split(/\s+/), proto, siblings(proto.id));
    if (to) visit(to.id);
    else toast(T.deadLink, false, "warn");
  } else if (live && said.muza === "deadlink") toast(T.deadLink, false, "warn");
  else if (live && said.muza === "step" && mode === "use" && ["click", "fill"].includes(said.kind) && [said.name, said.label].every((v) => typeof v === "string")) {
    const line = (text, most) => text.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, most);
    proto.steps = withStep(proto.steps, { kind: said.kind, name: line(said.name, 200), label: line(said.label, 60) });
  } else if (said.muza === "size" && Number.isFinite(said.height)) {
    const height = Math.max(1, Math.min(20000, Math.ceil(said.height)));
    if (heights.get(f.info.key) === height) return;
    if (live) return; // There it is as tall as the window.
    heights.set(f.info.key, height);
    if (!proto) redo(true);
  } else if (said.muza === "error" && f.src === f.info.src && !failure(f.info)) broke(f, said.message);
});

/* ---------- the camera ---------- */
let bounds = { width: 0, height: 0, left: 0, top: 0 };
const narrow = () => bounds.width < 700;
const size = () => ({ ...bounds, width: bounds.width - (side.kind && !narrow() ? 344 : 0) }); // What the panel does not cover.
let settled;
let flying;
// While it moves, the canvas is one picture that slides; when it stops, the browser draws it sharp again.
function look(next) {
  cam = next;
  world.style.willChange = "transform";
  clearTimeout(settled);
  settled = setTimeout(() => {
    world.style.willChange = "";
    mount();
  }, 160);
  draw();
}
let waiting = false;
function draw() {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(paint);
}
function paint() {
  waiting = false;
  const { x, y, z } = cam;
  world.style.transform = `translate(${x}px,${y}px) scale(${z})`;
  stage.style.backgroundPosition = `${x}px ${y}px`; // The dots go along with the screens.
  $("#zoom").textContent = `${z < 0.1 ? Math.round(z * 1000) / 10 : Math.round(z * 100)}%`;
  settle();
  for (const d of drawn) {
    const at = d.at();
    d.element.style.visibility = at ? "" : "hidden";
    if (!at) continue;
    d.element.style.transform = `translate(${at.x}px,${at.y}px)`;
    if (at.width !== undefined) d.element.style.width = `${at.width}px`;
    if (at.height !== undefined) d.element.style.height = `${at.height}px`;
  }
  putBox();
  hover();
  gazeSoon();
}
// What could cover each other finds its place first: the actions of the screens and the marks.
const nameWidth = (o) => (o.width < 330 ? Math.min(330, o.width + GAP * cam.z - 8) : o.width);
// How wide a name or a bar is when each thing leaves it, in the order they leave. Measured once for each text, all together.
const measures = new Map();
function sizesOf(elements, states, put) {
  if (measures.size > 2000) measures.clear(); // Before it looks for what is missing: all of these are asked for next.
  const missing = elements.filter((e) => !measures.has(e.outerHTML)).map((e) => ({ e, key: e.outerHTML, sizes: [] }));
  if (!missing.length) return;
  for (const state of states) {
    for (const m of missing) put(m.e, state);
    for (const m of missing) m.sizes.push({ width: m.e.offsetWidth, height: m.e.offsetHeight });
  }
  for (const m of missing) measures.set(m.key, m.sizes);
}
const CUTS = [0, 1, 2, 3];
const cutTo = (element, n) => { element.dataset.cut = n; };
const barAs = (element, state) => {
  element.classList.toggle("over", state === "over");
  element.classList.toggle("short", state === "short");
};
function learn(list, states, put) {
  const fresh = list.filter((o) => !o.sizes);
  if (!fresh.length) return;
  const keys = fresh.map((o) => o.element.outerHTML);
  sizesOf(fresh.map((o) => o.element), states, put);
  fresh.forEach((o, n) => { o.sizes = measures.get(keys[n]); });
}
function settle() {
  learn(names, CUTS, cutTo);
  learn(bars, ["over", "", "short"], barAs);
  for (const n of names) n.spot = n.at();
  const rank = ({ holds, option }) => (opened && opened.kind !== "new" && (opened.kind === "confirm" ? opened.option === option : holds.includes(opened.frame)) ? 2 : holds.includes(selected) ? 1 : 0);
  const lines = [...layout.areas.map(edgeOf), ...Object.values(layout.sets || {}).map(onScreen)];
  const wanted = bars.flatMap((bar) => {
    bar.spot = null;
    const { o, level } = bar.edge();
    if (!inView(o) || (level !== "full" && !rank(bar))) return [];
    const [named, plain, short] = bar.sizes;
    // Every screen shows its actions when there is room to read it and to hold them. With less room, one text leaves.
    const fits = [plain, short].find((s) => s.width <= bar.room * cam.z - 8);
    if (!rank(bar) && !(fits && (bar.always || cam.z >= NEAR || o.width >= plain.width + 24))) return [];
    const now = fits || plain;
    const tall = bar.name.spot?.tall ? TITLE + 16 : TITLE;
    // With the name out of the window, the actions say whose they are.
    const first = actionsAt(o, now, size(), tall);
    const over = Boolean(first?.over);
    let at = over ? { ...actionsAt(o, named, size(), tall), over } : first;
    // With little zoom there is no room between two lines: over a screen of the line above, only the selected one stays, inside its own.
    if (at && !over && lines.some((s) => s.y + s.height <= o.y && s.y + s.height > at.y - 4 && s.x < at.x + now.width && s.x + s.width > at.x)) {
      if (!rank(bar)) return [];
      at = { ...at, y: o.y + 4 };
    }
    if (!at || (over && mode !== "move" && !rank(bar))) return [];
    return [{ bar, at, state: over ? "over" : now === short ? "short" : "", rank: rank(bar), seen: Math.min(o.x + o.width, size().width) - Math.max(o.x, 0), box: { ...at, ...(over ? named : now) } }];
  }).sort((a, b) => b.rank - a.rank || b.seen - a.seen);
  const free = apart(wanted.map((w) => w.box));
  wanted.forEach((w, n) => {
    if (!free[n]) return;
    barAs(w.bar.element, w.state);
    w.bar.spot = w.at;
  });
  const places = spread(points.map(({ frame, anchor }) => {
    const o = elementBox(frame, anchor);
    return o && onScreen({ x: o.x, y: o.y });
  }), 24);
  points.forEach((p, n) => { p.spot = places[n]; });
}
function move(next) {
  if (proto) return;
  untouched = false;
  cancelAnimationFrame(flying);
  look(next);
}
function fly(to) {
  cancelAnimationFrame(flying);
  if (still.matches) return look(to);
  const from = cam;
  const start = performance.now();
  const middle = size().width / 2;
  const mid = (c) => [(middle - c.x) / c.z, (bounds.height / 2 - c.y) / c.z];
  const [a, b] = [mid(from), mid(to)];
  const step = (now) => {
    const k = 1 - (1 - Math.min(1, Math.max(0, now - start) / 300)) ** 3;
    const z = from.z * (to.z / from.z) ** k;
    look(k === 1 ? to : { z, x: middle - (a[0] + (b[0] - a[0]) * k) * z, y: bounds.height / 2 - (a[1] + (b[1] - a[1]) * k) * z });
    if (k < 1) flying = requestAnimationFrame(step);
  };
  flying = requestAnimationFrame(step);
}
// A board opens whole. An item of the Design System is a page to read: it opens from the top, at a size that can be read.
function opening() {
  const whole = fit(layout.size, size(), layout.over);
  const z = Math.min(1, (size().width - 96) / layout.size.width);
  return ["screens", "proposals"].includes(board.group) || whole.z > z * 0.8 ? whole : { z, x: (size().width - layout.size.width * z) / 2, y: layout.over };
}
function fitAll(smooth = true, to = layout.size && fit(layout.size, size(), layout.over)) {
  if (proto) return;
  untouched = true;
  if (!layout.size) return;
  if (smooth) fly(to);
  else look(to);
}
const zoomBy = (factor, x = size().width / 2, y = bounds.height / 2) => layout.size && move(zoomAt(cam, factor, x, y));
// To one width of a screen, or to all of them.
function goTo(id, whole = false) {
  const b = whole ? layout.sets?.[id] : layout.boxes[id];
  if (!b || proto) return;
  untouched = false;
  const z = Math.min(1, (size().width - 120) / b.width);
  const to = center(b, size(), z);
  // A tall screen starts from its top.
  fly(b.height * z > bounds.height - 130 ? { ...to, y: layout.over - b.y * z } : to);
}

/* ---------- what is around ---------- */
// An error of the script is only known when the screen runs. It is kept by version, for the sidebar to show it after the board closes.
const failures = new Map();
const failure = (i) => (failures.get(i.key)?.src === i.src ? failures.get(i.key).text : "");
const failureIn = (i) => failure(i) || (i.dark && !i.place && failure({ key: `${i.key}~dark`, src: i.dark.src })) || "";
const troublesOf = (i, all = board.frames) => [...new Set([...i.problems, ...all.filter((o) => o.set === i.set && o.src).map(failureIn).filter(Boolean)])];
const spotsOf = (id) => (frames.get(id)?.info.src === null ? [] : spots.get(frames.get(id)?.info.key));
const onScreen = (o) => ({ x: cam.x + o.x * cam.z, y: cam.y + o.y * cam.z, ...(o.width === undefined ? {} : { width: o.width * cam.z, height: o.height * cam.z }) });
const inView = (o) => o.x < bounds.width && o.x + (o.width || 0) > 0 && o.y - 27 < bounds.height && o.y + (o.height || 0) > 0;
const elementBox = (id, anchor) => {
  const places = anchor ? spotsOf(id) : [];
  return places && layout.boxes[id] ? seenOf(places, layout.boxes[id], anchor) : null;
};
const pinPoint = (c) => {
  const places = c.anchor ? spotsOf(c.frame) : [];
  const p = places && layout.boxes[c.frame] && pointOf(places, layout.boxes[c.frame], c.anchor, c.at);
  return p ? onScreen(p) : null;
};
// The element is not there, or is not visible in this state of the screen: the pin stays next to the name.
// Only the screen knows if the element is there: a script may have made it.
const isLoose = (c) => isHere(c) && isMissing(spotsOf(c.frame), c.anchor, entering.has(frames.get(c.frame)?.info.key));
// The words about the place of a comment, for a board that is on the canvas.
const asSeen = (c) => (c.placed || c.board !== board?.id || !frames.has(c.frame) || !isHere(c) ? c : { ...c, placed: !isLoose(c) });
const isKnown = (c) => isLoose(c) || !c.anchor || !!spotsOf(c.frame)?.some((o) => o[0] === c.anchor);
const ownComments = () => (board ? data.comments.filter((c) => c.board === board.id) : []);
// What the agent said that changed, and the user did not see yet. Its pin goes to the first width that shows the element.
const inWidthOf = (c) => {
  if (!c.changed || c.board !== board?.id || !frames.has(c.frame)) return c;
  const set = ofSet(c.frame).map((f) => f.info.id);
  return { ...c, frame: set.includes(proto?.id) ? proto.id : set.find((frame) => !isLoose({ ...c, frame })) || c.frame };
};
const ownChanges = () => (board && !isClosed(board) ? data.changes.filter((c) => c.board === board.id && c.status === "open").map(inWidthOf) : []);
const talkOf = (id) => data.comments.find((c) => c.id === id) || ownChanges().find((c) => c.id === id);
const nameOf = (i) => `${i.letter ? `${i.letter} ` : ""}${i.replaces || i.name}`;
// The notes of the screen in the prototype, or of the whole board. One that several screens share comes once.
function noteList() {
  if (proto) return frames.get(proto.id).info.notes.map((n) => ({ ...n, frames: [proto.id] }));
  const all = new Map();
  for (const i of firsts([...frames.values()].map((f) => f.info))) for (const n of i.notes) all.set(n, [...(all.get(n) || []), i]);
  const list = [...all].map(([n, own]) => ({ ...n, of: own.map(nameOf).join(", "), frames: own.flatMap((i) => ofSet(i.set).map((f) => f.info.id)) }));
  return [...Map.groupBy(list, (n) => n.of).values()].flat();
}
const differencesOf = (id) => frames.get(id)?.info.audit?.differences.map((d) => ({ ...d, frames: ofSet(id).filter((f, n, own) => !d.width || f.info.width === (own.some((o) => o.info.width === d.width) ? d.width : own[0].info.width)).map((f) => f.info.id) })) || [];
const items = () => (side.kind === "audit" ? differencesOf(side.frame) : side.kind === "notes" ? noteList() : []);
// The first width that has the element there.
const whereIs = (d) => d.frames.find((id) => elementBox(id, d.anchor)) || d.frames[0];
const around = (b, d) => ({ x: b.x - d, y: b.y - d, width: b.width + 2 * d, height: b.height + 2 * d });

// A comment on the whole stays next to a name: of the board or proposal, of an option, or of a screen.
const wholeOf = (c, b = board) => {
  if (!c.whole || !b) return "";
  if (c.frame?.startsWith("principles/")) return `principle ${c.frame.slice(11)}`;
  if (c.option !== undefined) return `option ${c.round} ${c.option}`;
  if (!c.frame) return "top";
  const n = b.id.startsWith("~") ? b.rounds[0].options.findIndex((o) => o.frames.includes(c.frame)) : -1;
  return n === -1 ? `screen ${c.frame}` : `option 0 ${n}`;
};
const nameOfWhole = (c, b) => {
  const [kind, round, n] = wholeOf(c, b).split(" ");
  if (kind === "principle") return ruleOf(round, b)?.name || round;
  if (kind === "option") return b.rounds?.[round]?.options[n]?.name || "";
  return kind === "top" ? (b.rounds ? T.aboutProposal : T.aboutBoard) : T.aboutScreen(b.frames.find((f) => f.id === c.frame)?.name || c.frame);
};
const ruleOf = (id, b = board) => b?.principles?.find((p) => p.id === id);
const isGone = (c) => ruleOf(wholeOf(c).split(" ")[1])?.situation === "discarded";
const portName = (f, theme = hasBoth() && f.theme) => [f.name, f.ports > 1 && (f.port || f.width), theme && T.shades[theme].toLowerCase()].filter(Boolean).join(", ");
const wholePins = (place) => ownComments().filter((c) => wholeOf(c) === place && (c.status === "open" || showDone || opened?.id === c.id))
  .map((c) => `<button class="pin whole${c.status === "resolved" ? " done" : ""}${opened?.id === c.id ? " on" : ""}" data-pin="${esc(c.id)}" title="${esc(c.text.slice(0, 90))}" aria-label="${T.commentNumber(c.n)}${c.status === "resolved" ? `, ${T.resolvedOne}` : ""}">${c.n}</button>`).join("");
const talkButton = (place, name, title = T.talkAbout(name)) => (isClosed(board) ? "" : `<button class="icon" data-talk="${esc(place)}" title="${esc(title)}" aria-label="${esc(T.talkAbout(name))}">${icon("talk")}</button>`);
function talkAbout(place) {
  const [kind, id, n] = place.split(" ");
  if (kind === "principle") return openBox({ kind: "new", whole: true, place, frame: "", about: `principles/${id}`, on: { target: ruleOf(id).target }, name: ruleOf(id).name });
  const group = kind === "option" ? board.rounds[id].options[n] : null;
  const frame = kind === "screen" ? id : group && board.id.startsWith("~") ? group.frames[0] : "";
  if (kind === "screen" && frames.get(id).info.current) return toast(T.commentOption, false, "warn"); // What there is now is commented on its own board.
  const on = kind === "screen" ? { target: frames.get(id).info.target } : { target: board.id, ...(group ? { round: Number(id), option: Number(n) } : {}) };
  return openBox({ kind: "new", whole: true, place, frame, on, name: group?.name || nameOfWhole({ whole: true, frame }, board) });
}

const approveLabel = (i) => (i.situation === "changed" ? T.approveAgain : T.approve);
// What can be done with a screen stays over its name, in one bar with three parts: to use it, what there is to know about
// it, and the decision. What is rare is in the menu. A part with nothing in it is not there.
function actions(i) {
  const bad = troublesOf(i);
  const differences = i.audit?.differences.length;
  return [
    [i.src && `<button class="btn open" data-use="${esc(i.id)}" aria-label="${esc(`${T.open}: ${i.name}`)}" title="${T.openHow}  I">${icon("use")}<span>${T.open}</span></button>`, !board.archived && talkButton(`screen ${i.id}`, i.name, T.talkScreen)],
    [bad.length && `<button class="text bad" data-request="${esc(T.askFix(i.target, bad.join(" ")))}" title="${esc(`${T.copyProblem}: ${bad.join(" ")}`)}">${icon("copy")}${T.badOne}</button>`,
      differences && `<button class="text bad" data-audit="${esc(i.id)}" title="${esc(T.seeDifferences(differences))}" aria-label="${esc(T.seeDifferences(differences))}">${icon("alert")}${differences}</button>`,
      moreOf(i).length && moreButton(i.id, `undo ${i.target}`)],
    [i.src && i.situation !== "approved" && !board.archived && `<button class="btn main" data-approve="${esc(i.id)}" aria-label="${esc(`${approveLabel(i)}: ${i.name}`)}">${icon("ok")}${approveLabel(i)}</button>`],
  ].map((part) => part.filter(Boolean).join("")).filter(Boolean).join('<i class="gap"></i>');
}
const moreButton = (place, wait) => `<button class="icon" data-more="${esc(place)}" aria-haspopup="menu" aria-expanded="${opened?.kind === "more" && opened.place === place}"${waits(wait)} title="${T.moreActions}" aria-label="${T.moreActions}">${icon("more")}</button>`;
const entry = (attributes, image, text) => `<button role="menuitem" ${attributes}>${icon(image)}<span>${text}</span></button>`;
// What goes back is always the last one, after a line.
const withLast = (list, last) => [...list.filter(Boolean), ...(last ? [...(list.some(Boolean) ? ["<hr>"] : []), last] : [])];
function moreOf(i) {
  const uses = i.affects && usesLabel(i);
  return withLast([
    i.proposals.length && !board.archived && entry(`data-board="${esc(i.proposals.at(-1))}"`, "proposals", T.proposalsOf(i.proposals.length)),
    i.audit && !i.audit.differences.length && entry(`data-audit="${esc(i.id)}"`, "done", T.seeAudit),
    i.src && i.situation === "approved" && board.group === "screens" && !board.archived && !i.audit && entry(`data-request="${esc(T.askAuditOf(i.name, board.name))}"`, "copy", T.askAudit),
    uses && entry(`data-uses="${esc(i.id)}"`, "screens", uses),
  ], !i.deciding && i.situation !== "draft" && !board.archived && entry(`data-undo="${esc(i.target)}" data-decision="${esc(i.decision || "")}"`, "undo", T.undoApproval));
}
function moreOfBoard() {
  const turn = hasBoth() && board.frames.some((f) => f.dark) ? entry("data-shade", "shade", T.seeIn[otherShade()]) : "";
  if (board.archived) return [`<div class="why"><b>${T.filedOn(board.filed ? day(board.filed.at, T) : "", Boolean(board.rounds))}</b>${board.filed?.why ? `<span>${esc(board.filed.why)}</span>` : ""}</div><hr>`, ...(turn ? [turn] : []), entry('id="bring"', "undo", T.bring)];
  const decided = lastChoice();
  const file = board.rounds || board.group === "screens" ? entry('id="file"', "archive", T.file) : "";
  return withLast([turn, decided && entry('id="reopen"', "undo", board.rounds[decided.round]?.options[decided.option]?.change ? T.undoApproval : T.undoChoice)], file);
}
const waits = (name) => (working === name ? ' aria-busy="true"' : working ? ' aria-disabled="true"' : "");
// An option of a proposal has the same as a screen: its name over the line, and over it the bar, to use it and to decide.
function optionOf(g, n) {
  if (g.current) {
    const name = board.rounds[roundOf(board)].done ? T.previousOne : T.currentOne;
    return { name, kind: "now", first: g.frames[0], label: `<button data-select="${esc(g.frames[0])}">${icon(frames.get(g.frames[0]).info.kind === "screen" ? "screen" : "system")}<b>${name}</b></button>`,
      what: `<button class="btn open" data-use="${esc(g.frames[0])}" aria-label="${esc(`${T.open}: ${name}`)}" title="${T.openHow}">${icon("use")}<span>${T.open}</span></button>` };
  }
  const won = board.choice?.round === roundOf(board) && board.choice.option === n;
  const label = g.change ? T.approve : T.chooseOne;
  const place = `option ${roundOf(board)} ${n}`;
  const first = selected && g.frames.includes(selected) ? selected : g.frames[0];
  return { name: `${g.letter} ${g.name}`, kind: `option${won ? " chosen" : ""}`, first, option: n,
    label: `<button data-head="${place}" title="${esc(g.name)}"><i class="letter">${g.letter}</i>${icon("proposals")}<b>${esc(g.name)}</b>${won ? `<span class="won">${icon("ok")}${g.change ? T.approvedOne : T.chosenOne}</span>` : ""}</button>${wholePins(place)}`,
    what: [`<button class="btn open" data-use="${esc(first)}" aria-label="${esc(`${T.open}: ${g.name}`)}" title="${T.openHow}">${icon("use")}<span>${T.open}</span></button>${talkButton(place, g.name)}`,
      isClosed(board) ? "" : `<button class="btn main" data-choose="${n}"${waits(`choose ${n}`)} aria-label="${esc(`${label}: ${g.name}`)}">${g.change ? icon("ok") : ""}${label}</button>`].filter(Boolean).join('<i class="gap"></i>') };
}
const edgeOf = (a) => (a.region === undefined ? areaAt : regionAt)(a, cam, layout.room);
// The name of an area, over its line. It leaves what fits less, and goes out of a small one while there is room.
function areaName(a, element) {
  const name = { element, sizes: null, spot: null, at: () => {
    const o = edgeOf(a);
    if (o.level === "none" || !inView(o)) return null;
    const width = Math.max(26, o.width, Math.min(o.width + layout.room.across * cam.z - 2 * o.side - 8, name.sizes[0].width));
    const cut = name.sizes.findIndex((s) => s.width <= width);
    cutTo(element, cut === -1 ? 3 : cut);
    return { x: o.x, y: o.y - TITLE, width };
  } };
  names.push(name);
  return name;
}
const farLetter = (a) => Math.min(18, a.width * cam.z, a.height * cam.z);
const FOCUS = ["select", "pin", "mark", "approve", "uses", "use", "audit", "request", "choose", "talk", "more", "head"];
const origins = new Set(); // The principles with their comments open.
let written = ""; // What is on the page of the principles.
const reading = () => board?.group === "principles";
// The same order as the bar of a screen: to comment, what is rare, and the decision.
function waysOf(p) {
  const place = `principle ${p.id}`;
  const pins = wholePins(place);
  if (p.situation === "discarded") return { pins, does: `<button class="btn" data-back="${esc(p.id)}"${p.deciding ? ' aria-disabled="true"' : ""} aria-label="${esc(`${T.bring}: ${p.name}`)}">${icon("undo")}${T.bring}</button>` };
  return { pins, does: `${talkButton(place, p.name, T.comment)}${moreButton(place, `undo ${p.target}`)}${p.situation === "approved" ? "" : `<i class="gap"></i><button class="btn main" data-adopt="${esc(p.id)}" aria-label="${esc(`${approveLabel(p)}: ${p.name}`)}">${icon("ok")}${approveLabel(p)}</button>`}` };
}
function moreOfRule(p) {
  return [!p.deciding && p.situation !== "draft" && entry(`data-undo="${esc(p.target)}" data-name="${esc(p.name)}" data-decision="${esc(p.decision)}"`, "undo", T.undoApproval), entry(`data-discard="${esc(p.id)}"`, "drop", T.discard)].filter(Boolean);
}
function drawPage() {
  page.hidden = !reading();
  if (page.hidden) {
    written = "";
    return page.replaceChildren();
  }
  const next = principles(board, data.comments, T, { origins, unfolded: isOpen(DISCARDED), ways: waysOf });
  if (next === written) return undefined;
  const had = page.contains(document.activeElement) ? document.activeElement.dataset : null;
  const key = had && Object.keys(had)[0];
  const value = key && had[key];
  written = next;
  page.setAttribute("aria-label", T.principles);
  page.innerHTML = next;
  if (key) page.querySelector(`[data-${key}="${CSS.escape(value)}"]`)?.focus({ preventScroll: true });
  return undefined;
}
async function adopt(id) {
  const p = ruleOf(id);
  const done = await act("approve", { target: p.target, seen: p.seen });
  if (done) toast([T.approvedNow(p.name), done.closed && T.resolvedNow(done.closed)].filter(Boolean).join(" "), { undo: p.target, name: p.name, decision: done.id });
}
async function discard(id) {
  const p = ruleOf(id);
  const row = page.querySelector(`[data-rule="${CSS.escape(id)}"]`);
  if (row && !still.matches) {
    row.classList.add("out");
    await new Promise((done) => { setTimeout(done, 180); });
  }
  const done = await act("archive", { target: p.target });
  row?.classList.remove("out");
  if (done) toast([T.discardedNow(p.name), done.closed && T.resolvedNow(done.closed)].filter(Boolean).join(" "), { undo: p.target, name: p.name, decision: done.id });
}
// From the list it comes back as a draft; from the notice it comes back as it was.
async function backRule(target, name, decision, exact) {
  $("#toast").hidden = true;
  const done = await act("undo", { target, decision, exact });
  if (done) toast([done.undone === "approve" ? T.undoneApproval(name) : exact ? T.backAgain(name) : T.backAsDraft(name), done.reopened && T.openAgain(done.reopened)].filter(Boolean).join(" "));
}
function labels() {
  drawPage();
  const had = marks.contains(document.activeElement) ? document.activeElement.dataset : null;
  const key = had && FOCUS.find((k) => k in had);
  const value = key && had[key];
  marks.replaceChildren();
  areas.replaceChildren();
  [drawn, names, bars, points] = [[], [], [], []];
  const add = (html, at, layer = marks) => {
    const element = node(html);
    layer.append(element);
    drawn.push({ element, at });
    return element;
  };
  for (const a of layout.areas) {
    if (a.region !== undefined) {
      add(`<div class="region${frames.get(a.region).info.kind === "screen" ? "" : " system"}"></div>`, () => regionAt(a, cam, layout.room), areas);
      continue;
    }
    const groups = groupsOf(board);
    const about = a.group === undefined ? null : optionOf(groups[a.group], a.group - (groups[0].current ? 1 : 0));
    add(`<div class="area ${about?.kind || ""}"></div>`, () => areaAt(a, cam, layout.room), areas);
    const label = add(`<div class="label head ${about?.kind || ""}">${about ? about.label : `<b>${T.areaOf(a.others, esc(frames.get(a.id).info.name))}</b>`}</div>`, () => name.spot);
    const name = areaName(a, label);
    if (!about) continue;
    const beside = Object.fromEntries(layout.areas.map((x) => [x.group, x]));
    const bar = { holds: groups[a.group].frames, option: about.option, always: true, name, edge: () => ({ o: areaAt(a, cam, layout.room), level: areaAt(a, cam, layout.room).level === "none" ? "bare" : "full" }), room: roomOf(beside, a.group), sizes: null, spot: null };
    bar.element = add(`<div class="acts" role="group" aria-label="${esc(about.name)}"><b>${esc(about.name)}</b>${about.what}</div>`, () => bar.spot && { x: bar.spot.x, y: bar.spot.y });
    bars.push(bar);
    const { letter } = groups[a.group];
    if (!letter) continue;
    // Too far for the head: the letter alone, over its own area.
    const far = add(`<i class="letter far${about.kind.includes("chosen") ? " ours" : ""}" aria-hidden="true">${letter}</i>`, () => {
      const at = areaAt(a, cam, layout.room);
      const side = farLetter(a);
      if (at.level !== "none" || side < 6) return null;
      far.style.fontSize = `${side * 0.66}px`;
      return { x: at.x + at.side, y: at.y + at.side, width: side, height: side };
    });
  }
  const own = ownComments().filter(isHere);
  const told = ownChanges();
  if (proto && !frames.get(proto.id).info.src) add(`<div class="broken"><b>${T.noScreen}</b></div>`, () => onScreen(layout.boxes[proto.id]));
  for (const i of proto ? [] : [...frames.values()].map((f) => f.info)) {
    if (!i.src) add(`<div class="broken"><b>${T.noScreen}</b></div>`, () => {
      const o = onScreen(layout.boxes[i.id]);
      return inView(o) ? o : null;
    });
    if (i.set !== i.id) continue;
    const { id } = i;
    const set = ofSet(id).map((f) => f.info);
    const others = !board.rounds && board.frames.some((x) => x.alternativeOf === id);
    const role = board.rounds ? "" : i.alternativeOf ? T.alternative : others ? T.current : "";
    const home = layout.areas.find((a) => a.region === id || (a.group !== undefined ? groupsOf(board)[a.group].frames.includes(id) : a.id !== undefined && [id, i.alternativeOf].includes(a.id)));
    // What the name is over, and if there is room for it.
    const edge = () => {
      const o = onScreen(layout.sets[id]);
      if (home?.region) {
        const r = regionAt(home, cam, layout.room);
        return { o: r, level: r.level === "none" ? "bare" : "full", ports: r.level === "full" };
      }
      const level = !home || areaAt(home, cam, layout.room).level === "full" ? "full" : "bare";
      const up = i.region && level === "full" ? PORT : 0;
      return { o: { ...o, y: o.y - up, height: o.height + up }, level, ports: up > 0 };
    };
    const loose = [...own, ...told].filter((c) => c.status === "open" && !c.whole && set.some((f) => f.id === c.frame) && isLoose(c));
    const about = wholePins(`screen ${id}`);
    const bads = troublesOf(i);
    const m = mark(i.situation, { problems: bads.length, differences: i.audit?.differences.length }, T);
    const bad = m.shape === "failed" || (!board.rounds && m.shape === "differs");
    const drafts = !board.rounds && !i.affects ? usesLabel(i) : "";
    const label = add(`<div class="label${bad ? "" : " calm"}${id === selected ? " selected" : ""}"><button data-select="${esc(id)}" title="${esc(`${i.name}, ${m.title}`)}" aria-label="${esc(`${i.name}, ${m.title}`)}">${board.rounds && m.shape !== "failed" ? "" : dot(m)}${icon(i.kind === "screen" ? "screen" : "system")}<b>${esc(i.replaces || i.name)}</b>${isNew(board, i) ? unread() : ""}${board.rounds ? "" : `<span class="state">${T.states[i.situation]}</span>`}${i.region ? "" : `<span class="px">${i.width} × ${heightOf(i)}</span>`}</button>${i.dark && !i.region ? shadeButton() : ""}${role ? `<span class="tag">${role}</span>` : ""}${loose.map((c) => `<button class="pin loose${c.changed ? " tell" : ""}${c.steps.length ? " used" : ""}${opened?.id === c.id ? " on" : ""}" data-pin="${esc(c.id)}" aria-label="${c.changed ? T.whatChanged : T.commentNumber(c.n)}, ${c.steps.length ? T.inUse : asSeen(c).placed ? T.notShown : T.noPlace}">${c.changed ? EYE : c.n}</button>`).join("")}${about}<span class="end">${i.same ? `<span class="only" title="${T.sameCssHow}">${T.sameCss}</span>` : ""}${i.only.length ? `<span class="only">${esc(T.only(i.only))}</span>` : ""}${drafts ? `<button class="uses" data-uses="${esc(id)}" aria-expanded="${opened?.kind === "uses" && opened.frame === id}">${drafts}</button>` : ""}${board.rounds && bads.length ? `<button class="bad" data-request="${esc(T.askFix(i.target, bads.join(" ")))}" title="${esc(`${T.copyProblem}: ${bads.join(" ")}`)}">${icon("copy")}${T.badOne}</button>` : ""}</span></div>`, () => name.spot);
    const name = { element: label, sizes: null, spot: null, at: () => {
      const { o, level } = edge();
      if (!inView({ ...o, height: Math.max(o.height, 1) })) return null;
      // With no room for its name between two areas, a screen only shows what asks for attention, over itself.
      label.classList.toggle("bare", level !== "full");
      const first = onScreen(layout.boxes[id]);
      if (level !== "full") return bad || loose.length || about ? { x: first.x + 2, y: first.y + 2 + (home.group !== undefined && areaAt(home, cam, layout.room).level === "none" ? farLetter(home) : 0), width: 26 * (loose.length + (about ? about.split("<button").length - 1 : 0) + (bad ? 1 : 0)) } : null;
      const width = Math.max(26, o.width, Math.min(nameWidth(o), name.sizes[0].width)); // It only goes out of a small screen when it has to.
      const cut = name.sizes.findIndex((s) => s.width <= width);
      cutTo(label, cut === -1 ? 3 : cut);
      const tall = cut === -1 && width >= 100; // Below that, two lines would cut the words.
      label.classList.toggle("tall", tall);
      return { x: o.x, y: o.y - (tall ? TITLE + 16 : TITLE), width, tall };
    } };
    names.push(name);
    if (i.region) for (const f of set) {
      const element = add(`<div class="port">${icon(deviceOf(f.width))}<b>${esc(f.port || f.width)}${hasBoth() && f.theme && !f.dark ? `, ${T.shades[f.theme].toLowerCase()}` : ""}</b>${f.port ? `<span>${f.width}</span>` : ""}${f.dark ? shadeButton() : ""}</div>`, () => port.spot);
      const port = { element, sizes: null, spot: null, at: () => {
        const o = onScreen(layout.boxes[f.id]);
        if (!inView(o) || !edge().ports) return null;
        const width = o.width + GAP * cam.z - 6;
        const cut = port.sizes.findIndex((s) => s.width <= width);
        if (cut === -1) return null;
        cutTo(element, cut);
        return { x: o.x, y: o.y - PORT };
      } };
      names.push(port);
    }
    if (id === selected) add(`<div class="outline${home?.region ? " round" : ""}"></div>`, () => (home?.region ? edge().o : around(onScreen(layout.sets[id]), 2)));
    const what = board.rounds ? "" : actions(i);
    if (what) {
      const bar = { holds: set.map((f) => f.id), name, edge, room: roomOf(layout.sets, id), sizes: null, spot: null };
      bar.element = add(`<div class="acts" role="group" aria-label="${esc(i.name)}"><b>${esc(i.name)}</b>${what}</div>`, () => bar.spot && { x: bar.spot.x, y: bar.spot.y });
      bars.push(bar);
    }
  }
  // While the user comments, the numbers of the notes would look like the ones of the comments.
  const shown = side.kind === "notes" && mode === "comment" ? [] : items();
  const chosen = shown[side.item];
  if (chosen) add(`<div class="target ${side.kind}"></div>`, () => {
    const o = elementBox(whereIs(chosen), chosen.anchor);
    return o && around(onScreen(o), 1.5);
  });
  if (opened?.kind === "new" && !opened.whole) {
    const { frame, anchor, at } = opened;
    const target = add(`<div class="target"><s>${esc(anchor || T.whole)}</s></div>`, () => {
      const o = elementBox(frame, anchor);
      const at = o && around(onScreen(o), 1.5);
      target.firstChild.className = at?.y < 16 ? "in" : "";
      return at;
    });
    add('<div class="pin new">+</div>', () => pinPoint({ frame, anchor, at }));
  }
  for (const c of own) {
    if (c.status === "resolved" && !showDone && opened?.id !== c.id) continue;
    // A pin over a button would take the click of who is using the screen.
    if (c.whole || !frames.has(c.frame) || isLoose(c) || (proto && (c.frame !== proto.id || mode !== "comment"))) continue;
    add(`<button class="pin${c.status === "resolved" ? " done" : ""}${opened?.id === c.id ? " on" : ""}" data-pin="${esc(c.id)}" aria-label="${T.commentNumber(c.n)}${c.status === "resolved" ? `, ${T.resolvedOne}` : ""}">${c.n}</button>`, () => pinPoint(c));
  }
  for (const c of told) {
    if (!frames.has(c.frame) || isLoose(c) || (proto && (c.frame !== proto.id || mode !== "comment"))) continue;
    const on = opened?.id === c.id;
    if (on) add('<div class="target tell"></div>', () => {
      const o = elementBox(c.frame, c.anchor);
      return o && around(onScreen(o), 1.5);
    });
    add(`<button class="pin tell${on ? " on" : ""}" data-pin="${esc(c.id)}" aria-label="${T.whatChanged}">${EYE}</button>`, () => {
      const at = pinPoint(c);
      return at && proto ? { x: Math.min(at.x, size().width - 34), y: Math.max(at.y, 34) } : at; // The corner of the screen is the one of the window.
    });
  }
  eyes = [...marks.querySelectorAll(".pupil")];
  points = shown.flatMap((d, n) => d.frames.filter((id) => isHere({ frame: id, theme: d.theme })).map((frame) => ({ n, frame, anchor: d.anchor, spot: null })));
  for (const p of points) add(`<button class="mark ${side.kind}${side.item === p.n ? " on" : ""}" data-mark="${p.n}" aria-label="${side.kind === "audit" ? T.point : T.note} ${p.n + 1}">${p.n + 1}</button>`, () => p.spot);
  if (key) stage.querySelector(`#over [data-${key}="${CSS.escape(value)}"]`)?.focus();
}

/* ---------- what changed since the user opened each screen ---------- */
// By screen: the files it had and the last words of the agent on it. The browser keeps it, for each project.
let known = null;
const unread = () => `<i class="unread" title="${T.unread}"></i>`;
const wordsOn = (f) => [...data.comments, ...data.changes].filter((c) => c.target === f.target).flatMap((c) => [...(c.by === "agent" ? [c.created] : []), ...c.replies.filter((r) => r.by === "agent").map((r) => r.at)]).sort().at(-1) || "";
const remember = (f) => known.set(f.target, [f.stamp, wordsOn(f)]);
// The frames that can have news: the ones of the last round, and what there is now is news on its own board.
const fresh = (b) => (isClosed(b) ? [] : b.rounds ? b.frames.filter((f) => !f.current && b.rounds.at(-1)?.options.some((o) => o.frames.includes(f.id))) : b.frames).filter((f) => f.src);
const isNew = (b, f) => fresh(b).some((x) => x.id === f.id) && !(known.get(f.target)?.[0] === f.stamp && known.get(f.target)[1] >= wordsOn(f));
const hasNews = (b) => fresh(b).some((f) => isNew(b, f));
const save = () => {
  const there = new Set(data.boards.flatMap((b) => b.frames.map((f) => f.target)));
  store(`muza-seen ${data.root}`, JSON.stringify([...known].filter(([target]) => there.has(target))));
};
function remembered() {
  if (known) return;
  try {
    known = new Map(JSON.parse(stored(`muza-seen ${data.root}`)));
  } catch { // The first time, nothing is news.
    known = new Map();
    for (const b of data.boards) for (const f of b.frames) remember(f);
    save();
  }
}
function see(b, id) {
  const f = b.frames.find((x) => x.id === id);
  if (!f || f.current || !isNew(b, f)) return false;
  remember(f);
  save();
  return true;
}

/* ---------- the box on the canvas: new comment, conversation or confirmation ---------- */
const editKey = (id, n) => `edit ${id} ${n}`;
const isEditing = () => opened?.edit !== undefined;
const boxKey = () => (isEditing() ? editKey(opened.id, opened.edit) : opened?.kind === "thread" ? opened.id : opened?.kind === "file" ? `file ${opened.board}` : opened?.kind);
function box(focus = false) {
  // The widths of the project can change while the user writes: the box follows the width where it opened, or closes with it.
  if (opened?.kind === "new" && !opened.whole && opened.frame) {
    opened.key ||= frames.has(opened.frame) && placeOfFrame(frames.get(opened.frame).info);
    const same = [...frames.values()].find((f) => placeOfFrame(f.info) === opened.key);
    if (same) opened.frame = same.info.id;
    else {
      opened = null;
      if (drafts.get("new")) toast(T.textKept);
    }
  }
  const comment = opened?.kind === "thread" && talkOf(opened.id);
  if (comment && isEditing() && !isFree(comment, opened.edit)) stopEditing(comment);
  const free = ["file", "stuck"].includes(opened?.kind) || ((opened?.whole || opened?.kind === "more") && !opened.frame); // About no screen in particular.
  if (opened && !free && (opened.kind === "thread" ? !comment : !frames.has(opened.frame))) opened = null;
  // A new round can come while the user reads the confirmation: what it asked about is no longer there.
  const asked = opened?.kind === "confirm" && groupsOf(board).filter((g) => !g.current)[opened.option];
  if (opened?.kind === "confirm" && !(asked && opened.wish.proposal === board.id && opened.wish.round === roundOf(board) && [...new Set(asked.frames.map((id) => frames.get(id)?.info.target))].join() === Object.keys(opened.wish.seen).join())) opened = null;
  if (opened?.kind === "file" && opened.board !== board?.id) opened = null;
  const menu = opened?.kind !== "more" ? [] : opened.frame ? moreOf(frames.get(opened.frame).info) : opened.place.startsWith("principle ") ? moreOfRule(ruleOf(opened.place.slice(10)) || { situation: "draft", deciding: true }) : board ? moreOfBoard() : [];
  if (opened?.kind === "more" && !menu.length) opened = null;
  const field = pop.querySelector("textarea");
  const cursor = field && document.activeElement === field && pop.dataset.key === boxKey() ? [field.selectionStart, field.selectionEnd] : null;
  const talk = pop.querySelector(".talk");
  const keep = pop.dataset.key === boxKey() && talk && talk.scrollTop + talk.clientHeight < talk.scrollHeight - 4 ? talk.scrollTop : null;
  pop.hidden = !opened;
  pop.dataset.key = boxKey() || "";
  $("#hint").hidden = true;
  if (!opened) return pop.replaceChildren();
  pop.classList.toggle("uses", opened.kind === "uses");
  pop.classList.toggle("more", opened.kind === "more");
  pop.classList.toggle("confirm", ["confirm", "file", "stuck"].includes(opened.kind));
  pop.setAttribute("role", opened.kind === "more" ? "menu" : "dialog");
  if (opened.kind === "more") {
    const at = [...pop.querySelectorAll("button")].indexOf(document.activeElement);
    pop.classList.remove("writing");
    pop.setAttribute("aria-label", T.moreActions);
    pop.innerHTML = menu.join("");
    if (focus || at !== -1) pop.querySelectorAll("button")[Math.max(0, at)]?.focus({ preventScroll: true });
    return putBox();
  }
  if (opened.kind === "file" || opened.kind === "stuck") {
    const n = ownComments().filter((c) => c.status === "open").length;
    pop.classList.remove("writing");
    pop.setAttribute("aria-label", opened.kind === "file" ? T.file : T.stuck);
    pop.innerHTML = opened.kind === "file"
      ? `<h2>${esc(T.fileThis(board.name))}</h2><label>${T.why}<textarea maxlength="500" placeholder="${T.whyHint}"></textarea></label>${n ? `<p class="soft">${T.willResolve(n)}</p>` : ""}<div class="act"><button class="btn" data-close>${T.cancel}</button><button class="btn main" data-file${waits("file")}>${T.file}</button></div>`
      : `<h2>${T.stuck}</h2><p>${T.stuckWhy[opened.why]}</p>${opened.why === "undo_later" ? "" : `<p class="soft">${T.stuckHelp}</p>`}<div class="act"><button class="btn" data-close>${T.close}</button>${opened.why === "undo_later" ? "" : `<button class="btn main" data-request="${esc(T.askUndo(opened.target))}">${icon("copy")}${T.copy}</button>`}</div>`;
    const field = pop.querySelector("textarea");
    if (field) field.value = drafts.get(boxKey()) || "";
    if (focus || cursor) (field || pop.querySelector("[data-request]") || pop.querySelector("[data-close]")).focus({ preventScroll: true });
    if (cursor) field?.setSelectionRange(...cursor);
    return putBox();
  }
  if (opened.kind === "confirm" || opened.kind === "uses") {
    const i = frames.get(opened.frame).info;
    const option = opened.kind === "confirm" && groupsOf(board).find((g) => g.letter === opened.letter);
    const reach = option ? [...new Set(option.frames.flatMap((id) => frames.get(id)?.info.affects || []))] : [];
    const confirm = opened.kind === "confirm";
    pop.classList.remove("writing");
    pop.setAttribute("aria-label", confirm ? T.approve : usesLabel(i));
    pop.innerHTML = confirm ? `<p>${T.replaces(esc(option.name), esc(i.replaces))}</p>${reached(reach, T.changesToo)}<div class="act"><button class="btn" data-close>${T.cancel}</button><button class="btn main" data-confirm${waits("confirm")}>${T.replace}</button></div>`
      : `${reached(i.affects || inDraft(i))}${placeOf(i)}`;
    if (focus) pop.querySelector(confirm ? "[data-confirm]" : "button")?.focus();
  } else {
    pop.setAttribute("aria-label", comment ? (comment.changed ? T.whatChanged : T.commentNumber(comment.n)) : T.comment);
    pop.innerHTML = comment ? thread(asSeen(comment), T, comment.placed && isLoose(comment), isClosed(board) || isGone(comment), opened.edit) : opened.whole ? compose(opened.name, T, [], opened.about ? T.whatChanges : T.whatWhole) : compose(portName(frames.get(opened.frame).info), T, opened.steps);
    const now = pop.querySelector("textarea");
    if (now) now.value = drafts.get(boxKey()) ?? (isEditing() ? textOf(comment, opened.edit) : "");
    if (!now) pop.classList.remove("writing");
    else if (comment) pop.classList.toggle("writing", now.value !== "" || cursor !== null);
    else pop.classList.add("writing");
    if (now && (focus || cursor)) now.focus({ preventScroll: true });
    if (now && cursor) now.setSelectionRange(...cursor);
    const said = pop.querySelector(".talk");
    if (said) said.scrollTop = keep ?? said.scrollHeight;
  }
  putBox();
}
// It was answered, resolved or deleted while the user corrected it: what they typed goes to the answer.
function stopEditing(c) {
  const [key, was] = [boxKey(), textOf(c, opened.edit)];
  const typed = (drafts.get(key) || "").trim();
  drafts.delete(key);
  opened = { kind: "thread", id: c.id };
  if (!typed || typed === was) return;
  drafts.set(c.id, joined(drafts.get(c.id), typed));
  const first = (c.replies.at(-1)?.by ?? c.by) === "agent";
  toast(first ? T.answeredFirst : T.textKept, true, first ? "warn" : "");
}
function putBox() {
  if (!opened) return;
  const view = size();
  const own = { width: pop.offsetWidth, height: pop.offsetHeight };
  let point = null;
  const about = opened.kind === "thread" && talkOf(opened.id);
  const more = (place) => stage.parentElement.querySelector(`[data-more="${CSS.escape(place)}"]`);
  const home = opened.kind === "more" ? more(opened.place) : opened.kind === "file" ? more(":board") : opened.kind === "stuck" ? more([...frames.values()].find((f) => f.info.target === opened.target)?.info.set || ":board")
    : opened.whole ? stage.parentElement.querySelector(`[data-talk="${CSS.escape(opened.place)}"]`) || stage.querySelector(`[data-select="${CSS.escape(opened.frame)}"]`) : about?.whole ? stage.parentElement.querySelector(`.pin[data-pin="${CSS.escape(opened.id)}"]`) : null;
  if (home || opened.whole || about?.whole || ["more", "file", "stuck"].includes(opened.kind)) {
    // Under the name, or under the button that opened it.
    const r = home?.getBoundingClientRect();
    const [x, y] = r?.width ? [r.left - bounds.left - 8, r.bottom - bounds.top + 8] : [view.width / 2 - own.width / 2, 8];
    pop.style.transform = `translate(${Math.max(8, Math.min(x, view.width - own.width - 8))}px,${Math.max(8, Math.min(y, view.height - own.height - 8))}px)`;
    return;
  }
  if (opened.kind === "new") point = pinPoint(opened);
  else if (opened.kind === "thread") {
    const c = talkOf(opened.id);
    point = c && c.board === board?.id && isHere(c) && !isLoose(c) ? pinPoint(c) : null;
    const pin = !point && marks.querySelector(`[data-pin="${CSS.escape(opened.id)}"]`);
    if (pin) {
      const r = pin.getBoundingClientRect();
      point = { x: r.left - bounds.left, y: r.bottom - bounds.top + 34 };
    }
  } else {
    // It opens under its button, or above it when there is no room below.
    const place = (opened.kind === "confirm" ? marks.querySelector(`[data-choose="${opened.option}"]`) : marks.querySelector(`[data-uses="${CSS.escape(opened.frame)}"]`) || more(opened.frame))?.getBoundingClientRect();
    const button = place?.width ? place : null; // With the zoom far away the head has no buttons.
    const x = !button ? view.width : opened.kind === "confirm" ? button.right - bounds.left - own.width : button.left - bounds.left;
    const below = button ? button.bottom - bounds.top + 8 : 8;
    const y = below + own.height > view.height - 8 ? Math.max(8, Math.min(view.height - own.height - 8, button.top - bounds.top - own.height - 8)) : below;
    pop.style.transform = `translate(${Math.max(8, Math.min(x, view.width - own.width - 8))}px,${y}px)`;
    return;
  }
  const at = beside(point || { x: view.width / 2 - own.width / 2 - 34, y: 120 }, own, view);
  pop.style.transform = `translate(${at.x}px,${at.y}px)`;
}
function openBox(next) {
  opened = next;
  const about = next?.kind === "thread" && talkOf(next.id);
  if (about && board && see(board, about.frame)) sidebar();
  labels();
  trail();
  box(next !== null && next.kind !== "thread");
  $("#hint").hidden = true;
  if (side.kind === "comments") drawPanel();
  draw();
}

/* ---------- where a comment would go ---------- */
const frameAt = (p) => Object.keys(layout.boxes).find((k) => {
  const b = layout.boxes[k];
  return p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
});
let pointer = null;
let top = null; // What the screen under the pointer said is on top: { frame, x, y, name }
let asked = "";
let answered = () => {};
function ask([x, y]) {
  const p = toWorld(cam, x, y);
  const id = frameAt(p);
  const screen = id && frames.get(id).iframe?.contentWindow;
  if (!screen) return false;
  screen.postMessage({ muza: "at", x: p.x - layout.boxes[id].x, y: p.y - layout.boxes[id].y }, "*");
  return true;
}
// A click waits for the answer about its own point, but not for a screen that does not answer.
const pointed = (at) => new Promise((done) => {
  const end = () => {
    answered = () => {};
    clearTimeout(late);
    done(under(at));
  };
  const late = setTimeout(end, 200);
  answered = end;
  if (!ask(at)) end();
});
function hover() {
  const target = $("#hover");
  const found = mode === "comment" && pointer && !drag && opened?.kind !== "new" ? under(pointer) : null;
  target.hidden = !found;
  if (!found) return;
  const place = `${pointer} ${cam.x} ${cam.y} ${cam.z}`;
  if (place !== asked && ask(pointer)) asked = place;
  const o = around(onScreen(elementBox(found.frame, found.anchor)), 1.5);
  target.style.cssText = `transform:translate(${o.x}px,${o.y}px);width:${o.width}px;height:${o.height}px`;
  target.firstChild.textContent = found.anchor || T.whole;
  target.firstChild.className = o.y < 16 ? "in" : "";
}
function under([x, y]) {
  const p = toWorld(cam, x, y);
  const id = frameAt(p);
  if (!id || frames.get(id).info.current) return null; // What there is now is commented on its own board.
  const b = layout.boxes[id];
  const places = spotsOf(id) || [];
  const [left, up] = [p.x - b.x, p.y - b.y];
  // What the screen last said is on top holds while the pointer is inside it; before that, the last one painted.
  const part = top?.frame === id && (top.name === "" ? { x: 0, y: 0, width: b.width, height: b.height } : seenOf(places, { x: 0, y: 0 }, top.name));
  const anchor = part && left >= part.x && left <= part.x + part.width && up >= part.y && up <= part.y + part.height ? top.name : elementAt(places, left, up);
  return { frame: id, anchor, at: partOf(places, b, anchor, p.x - b.x, p.y - b.y) };
}

/* ---------- the panel: comments, audit or notes ---------- */
function openPanel(kind, frame = "") {
  side = { kind, frame, item: -1 };
  if (proto) {
    drawPanel(); // The screen goes to the middle of what the panel leaves.
    arrange();
    look(cam);
  } else if (untouched) fitAll(true, layout.size && opening());
  else if (selected && kind === "audit") goTo(selected, true); // The panel must not cover it.
  drawPanel();
  labels();
  draw();
}
function drawPanel() {
  if (side.kind === "audit" && !frames.get(side.frame)?.info.audit) side = { kind: "", frame: "", item: -1 };
  const { kind } = side;
  const typing = document.activeElement?.type === "search" ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const had = panel.contains(document.activeElement) ? document.activeElement : null;
  const again = had && (had.id ? `#${had.id}` : had.dataset.item ? `[data-item="${had.dataset.item}"]` : had.dataset.filter ? `[data-filter="${had.dataset.filter}"]` : had.dataset.go ? `[data-go="${had.dataset.go}"]` : had.dataset.decision ? `[data-item="${had.closest("[data-item]").dataset.item}"] [data-decision="${had.dataset.decision}"]` : "");
  const top = panel.dataset.kind === kind ? panel.querySelector(".body")?.scrollTop || 0 : 0;
  panel.hidden = !kind;
  panel.dataset.kind = kind;
  stage.style.setProperty("--covered", `${bounds.width - size().width}px`);
  stage.classList.toggle("narrow", narrow());
  $("#toggle-list").setAttribute("aria-pressed", kind === "comments");
  for (const id of ["#notes", "#toggle-notes"]) $(id).setAttribute("aria-pressed", kind === "notes");
  if (!kind) return panel.replaceChildren();
  const f = frames.get(side.frame)?.info;
  const title = kind === "comments" ? T.comments : kind === "notes" ? T.notesTitle : `${T.auditTitle}: ${f.name}`;
  const head = `<header><h2>${esc(title)}</h2><button class="icon" data-close-panel aria-label="${T.closePanel}">${icon("close")}</button></header>`;
  if (kind === "comments") {
    const number = (k) => filtered(listed(), k).length;
    panel.innerHTML = `${head}<div class="tools"><label class="search">${icon("search")}<input type="search" placeholder="${T.searchAll}" aria-label="${T.search}" value="${esc(search)}"></label><div class="seg" role="group" aria-label="${T.filter}">${["open", "resolved", "all"].map((k) => `<button data-filter="${k}" aria-pressed="${filter === k}">${T.filters[k]} ${number(k)}</button>`).join("")}</div></div><div class="body">${found()}</div>`;
  } else panel.innerHTML = head + (kind === "audit" ? audit(f, board.name, T, side.item, Object.fromEntries(board.frames.map((x) => [x.id, x.name])), isClosed(board)) : notes(noteList(), T, side.item));
  panel.querySelector(".body").scrollTop = top;
  if (typing) {
    const input = panel.querySelector("input");
    input?.focus();
    input?.setSelectionRange(...typing);
  } else if (again) panel.querySelector(again)?.focus({ preventScroll: true });
}
// The archive is out of the list, unless its board is the one on the canvas.
const listed = () => data.comments.filter((c) => c.board === board?.id || !isArchived(c));
const found = () => list(filtered(listed(), filter, search).map(asSeen), T, search, opened?.id);
panel.addEventListener("input", (e) => {
  search = e.target.value;
  panel.querySelector(".body").innerHTML = found();
});
function choose(n, fromPanel) {
  side.item = n;
  drawPanel();
  labels();
  draw();
  const d = items()[n];
  if (d.theme && frames.get(d.frames[0])?.info.dark) turnShade(d.theme);
  if (proto) frames.get(proto.id).iframe?.contentWindow.postMessage({ muza: "show", name: d.anchor || "" }, "*");
  if (!fromPanel) return panel.querySelector(`[data-item="${n}"]`)?.scrollIntoView({ block: "nearest" });
  if (narrow() || proto) return undefined;
  const o = elementBox(whereIs(d), d.anchor);
  if (!o) return goTo(d.frames[0], d.frames[0] === frames.get(d.frames[0]).info.set);
  const view = size();
  const z = Math.min(Math.max(0.7, Math.min(1.1, cam.z)), (view.width - 140) / o.width, (view.height - 220) / o.height);
  untouched = false;
  return fly(center(o, view, z));
}

/* ---------- comments ---------- */
// What the canvas does not show is in a state of the screen: it opens in the prototype, with the steps to get there.
const inUse = (c) => c.steps.length > 0 && isLoose(c);
const reach = (c) => {
  flyTo = "";
  return inUse(c) ? enter(c.frame, { comment: c.id }) : toPin(c);
};
function toPin(c) {
  flyTo = "";
  const places = c.anchor ? spotsOf(c.frame) : [];
  const b = layout.boxes[c.frame];
  const p = (places && !isLoose(c) && pointOf(places, b, c.anchor, c.at)) || { x: b.x + b.width / 2, y: b.y };
  const view = size();
  const z = Math.max(0.7, Math.min(1.1, cam.z));
  untouched = false;
  fly({ z, x: Math.max(40, Math.min(view.width * 0.42, view.width - 360)) - p.x * z, y: Math.max(90, view.height * 0.34) - p.y * z });
}
function goComment(id) {
  const c = data.comments.find((x) => x.id === id);
  if (!c) return;
  // It opens in the theme where it was made.
  if (c.theme && hasBoth() && c.theme !== shade && data.boards.find((b) => b.id === c.board)?.frames.find((f) => f.id === c.frame)?.dark) {
    if (board?.id === c.board) turnShade(c.theme);
    else keepShade(c.theme);
  }
  if (narrow() && side.kind) openPanel("");
  const home = data.boards.find((b) => b.id === c.board);
  if (home?.rounds && wholeOf(c, home) !== "top") {
    const round = c.whole && c.option !== undefined ? c.round : home.rounds.findLastIndex((r) => r.options.some((o) => o.frames.includes(c.frame)));
    if (round !== -1 && round !== roundOf(home)) {
      picked.set(home.id, round);
      if (home === board) show(home);
    }
  }
  if (home && home !== board) show(home);
  openBox({ kind: "thread", id });
  if (c.whole) {
    const [kind, , n] = home ? wholeOf(c).split(" ") : [];
    const to = kind === "option" ? home.rounds[roundOf(home)].options[n]?.frames[0] : c.frame;
    if (kind === "principle") {
      if (isGone(c) && !isOpen(DISCARDED)) fold(DISCARDED, true);
      drawPage();
      page.querySelector(`[data-rule="${CSS.escape(c.frame.slice(11))}"]`)?.scrollIntoView({ block: "nearest" });
      draw();
    }
    if (kind !== "top" && frames.has(to)) goTo(to, true);
    return;
  }
  if (!frames.has(c.frame) || !home) return;
  if (isKnown(c)) return reach(c);
  flyTo = id;
  goTo(c.frame);
}
function nextComment() {
  const open = ownComments().filter((c) => c.status === "open");
  if (!open.length) return toast(T.noneOpen);
  return goComment(open[(open.findIndex((c) => c.id === opened?.id) + 1) % open.length].id);
}

/* ---------- what the page writes ---------- */
const turn = line();
async function send(action, body) {
  const text = JSON.stringify(body);
  // A small one still arrives when the user closes the page right after the click.
  const res = await fetch(action, { method: "POST", headers: { "content-type": "application/json" }, body: text, keepalive: text.length < 15000, signal: AbortSignal.timeout(20000) }).catch(() => { throw new Error(T.lost); });
  const answer = await res.json().catch(() => ({ error: `${res.status} ${res.statusText}` }));
  if (!res.ok) throw Object.assign(new Error(answer.error), { stale: answer.code === "stale", code: answer.code });
  return answer;
}
const toneOf = (error) => (error.stale || error.code === "answered" ? "warn" : "error");
const refused = (error, kept = "") => (error.stale ? T.stale : [T.failed, kept, error.message].filter(Boolean).join(" "));
// The result of these is only known after the server moves the files: their button waits.
async function write(action, body, button) {
  if (working) return null;
  const wait = (name) => {
    working = name;
    labels();
    trail();
    box(["confirm", "file"].includes(opened?.kind));
    draw();
  };
  try {
    wait(button);
    const answer = await turn(() => send(action, body));
    await refresh().catch(failing);
    return answer;
  } catch (error) {
    quietly();
    if (T.stuckWhy[error.code]) return { stuck: error.code };
    toast(refused(error), false, toneOf(error));
    return null;
  } finally {
    wait("");
  }
}
// These show at once and are written after, in order. What is not written leaves the page, with a notice.
let acted = 0;
function act(action, body, more = {}) {
  if (!quick(action)) throw new Error(action);
  const key = (acted += 1);
  pending = [...pending, { key, action, body, at: new Date().toISOString(), ...more }];
  update();
  return turn(async () => {
    const p = pending.find((x) => x.key === key);
    if (!p) return null; // It was about a comment that was not written.
    try {
      const made = await send(action, p.on ? { ...body, id: p.on } : body);
      if (action === "comment") follow(p.id, made.comment.id);
      pending = pending.map((x) => (x.key === key ? { ...x, saved: true } : x));
      update();
      return made;
    } catch (error) {
      undo(p, error);
      return null;
    }
  }).then((made) => {
    quietly(); // It is written: nobody waits for the whole project to come again.
    return made;
  });
}
// What still waits for its turn would be lost with the page, so the browser asks first.
addEventListener("beforeunload", (e) => { if (working || unwritten(pending)) e.preventDefault(); });
const joined = (...texts) => texts.filter(Boolean).join("\n\n");
// The new comment has its own name now, and the box, what is typed in it and the answers go along.
function follow(from, to) {
  pending = renamed(pending, from, to);
  if (opened?.id === from) opened = { ...opened, id: to };
  if (flyTo === from) flyTo = to;
  if (pop.dataset.key === from || pop.dataset.key.startsWith(`edit ${from} `)) pop.dataset.key = pop.dataset.key.replace(from, to);
  if (erased?.id === from) erased.id = to;
  for (const [key, text] of [...drafts]) {
    if (key !== from && !key.startsWith(`edit ${from} `)) continue;
    drafts.delete(key);
    drafts.set(key.replace(from, to), text);
  }
}
function undo(p, error) {
  const left = without(pending, p);
  pending = left.pending;
  // What was typed goes back to its box, before anything typed after it.
  if (p.action === "comment") {
    drafts.set("new", joined(left.text, drafts.get(p.id), drafts.get("new")));
    drafts.delete(p.id);
    if (opened?.id === p.id) opened = p.board === board?.id && p.again ? p.again : p.board === board?.id && frames.has(p.frame) ? { kind: "new", frame: p.frame, key: p.place, anchor: p.body.anchor, at: p.body.at, steps: p.body.steps } : null;
  } else if (p.action === "edit" && left.text && !["answered", "stale"].includes(error.code)) {
    drafts.set(editKey(p.on, p.body.message), left.text); // It can still be corrected: the field opens again.
    if (opened?.id === p.on) opened = { kind: "thread", id: p.on, edit: p.body.message };
  } else if (left.text) drafts.set(p.on, joined(left.text, drafts.get(p.on)));
  update();
  toast(error.code === "answered" ? T.answeredFirst : refused(error, left.text && T.textKept), false, toneOf(error));
  if (error.code === "answered") quietly();
}
function sendText() {
  const text = pop.querySelector("textarea").value.trim();
  if (!text) return pop.querySelector("textarea").focus();
  const from = opened;
  if (isEditing()) {
    const same = text === textOf(talkOf(from.id), from.edit);
    leaveEditing();
    return same ? undefined : act("edit", { edit: text, message: from.edit }, { on: from.id });
  }
  drafts.delete(boxKey());
  if (from.kind === "new") {
    const id = `new-${acted + 1}`;
    if (from.whole) {
      act("comment", { ...from.on, whole: true, text }, { id, board: board.id, frame: from.about || from.frame, frameName: from.name, again: from });
      return openBox({ kind: "thread", id });
    }
    const { info } = frames.get(from.frame); // box() keeps it in the width where the user clicked.
    act("comment", { target: info.target, anchor: from.anchor, at: from.at, text, steps: from.steps, ...(info.ports > 1 ? { width: info.width } : {}), ...(hasBoth() && info.theme ? { theme: info.theme } : {}) }, { id, board: board.id, frame: from.frame, place: info.ports > 1 || info.theme ? placeOfFrame(info) : "", frameName: portName(info) });
    return openBox({ kind: "thread", id });
  }
  const talk = talkOf(from.id);
  const done = talk?.status === "resolved";
  // It becomes a comment in the width where the user read it.
  const info = talk?.changed && frames.get(talk.frame)?.info;
  pop.querySelector("textarea").value = "";
  act("change", { reply: text, reopen: done, ...(info?.ports > 1 ? { width: info.width } : {}), ...(hasBoth() && info?.theme ? { theme: info.theme } : {}) }, { on: from.id, ...(info ? { frame: info.id, frameName: portName(info) } : {}) });
  return box(true);
}
// Each width has to have been on the canvas as it is now. The first one that was not comes to the front.
function isUnseen(ids) {
  const unseen = ids.find((id) => !isShown(frames.get(id)) && frames.get(id).saw !== frames.get(id).info.seen);
  if (unseen && !inView(onScreen(layout.boxes[unseen]))) goTo(unseen);
  return Boolean(unseen);
}
// The version before stays on the screen while the new one loads: nobody decides about what did not appear yet.
async function approve(id, seen) {
  if (isUnseen(ofSet(id).map((f) => f.info.id))) return toast(T.notShown, false, "warn");
  const { info } = frames.get(id);
  const missed = notSeen(ofSet(id).map((f) => f.info.id));
  const done = await act("approve", { target: info.target, seen });
  if (done) toast([T.approvedNow(info.name), missed, done.closed && T.resolvedNow(done.closed)].filter(Boolean).join(" "), { undo: info.target, decision: done.id });
}
// What was on the screen when the user clicked is what they decide about.
function askOption(n) {
  const g = groupsOf(board).filter((x) => !x.current)[n];
  if (isUnseen(g.frames)) return toast(T.notShown, false, "warn");
  const infos = g.frames.map((id) => frames.get(id).info);
  const wish = { proposal: board.id, round: roundOf(board), option: n, seen: Object.fromEntries(infos.map((i) => [i.target, i.seen])) };
  // A change in the Design System says first which screens it reaches.
  if (g.change && infos.some((i) => i.affects?.length)) return openBox({ kind: "confirm", frame: infos.find((i) => i.affects?.length).id, letter: g.letter, option: n, wish });
  return decideOption(wish);
}
async function decideOption(wish) {
  const names = groupsOf(board).flatMap((g) => g.frames).map((id) => frames.get(id)?.info).filter((i) => i?.replaces && wish.seen[i.target]).map((i) => i.replaces);
  const missed = notSeen([...frames.values()].filter((f) => wish.seen[f.info.target]).map((f) => f.info.id));
  const done = await write("choose", wish, opened?.kind === "confirm" ? "confirm" : `choose ${wish.option}`);
  if (!done) return;
  if (opened?.kind === "confirm") openBox(null);
  picked.delete(wish.proposal);
  for (const a of done.approved) for (const b of data.boards) for (const f of b.frames) if (f.target === a.target) remember(f); // The user did it: it is not news.
  save();
  if (!board && done.approved.length) open(done.approved[0].target); // The proposal ended: go to where the option is now.
  else sync();
  toast([done.approved.length ? T.replaced([...new Set(names)].join(", ")) : T.chosenNow(done.name), missed, ...done.approved.filter((a) => a.kept && !data.boards.some((b) => b.id === wish.proposal)).map((a) => T.kept(a.kept)), done.closed && T.resolvedNow(done.closed)].filter(Boolean).join(" "), { undo: wish.proposal.startsWith("~") ? done.approved[0].target : wish.proposal, decision: done.id });
}

// A round drawn after a choice opens the proposal again. The choice is still there, in its own round.
const lastChoice = () => board?.choice || (board?.last && board.last.round === roundOf(board) ? board.last : null);
// Takes back an approval, a choice or the archive, from the notice or from the button that stays.
async function takeBack(target, name = target, decision = "") {
  if (target.startsWith("system/principles/")) return backRule(target, name, decision, true);
  if (working) return;
  $("#toast").hidden = true;
  const done = await write("undo", { target, decision }, `undo ${target}`);
  if (!done) return;
  if (done.stuck) return openBox({ kind: "stuck", why: done.stuck, target });
  for (const b of data.boards) for (const f of b.frames) if (done.targets?.includes(f.target)) remember(f); // The user did it: it is not news.
  save();
  sync();
  toast([done.undone === "archive" ? T.broughtBack(name) : done.undone === "choose" ? T.undoneChoice : T.undoneApproval(name), done.reopened && T.openAgain(done.reopened)].filter(Boolean).join(" "));
}
async function fileBoard() {
  const { id, name } = board;
  const why = pop.querySelector("textarea").value.trim();
  const done = await write("archive", { target: id, why }, "file");
  if (!done) return;
  // The user may be writing the reason of another board by now.
  if ((drafts.get(`file ${id}`) || "").trim() === why) drafts.delete(`file ${id}`);
  if (opened?.kind === "file" && opened.board === id) openBox(null);
  toast([T.filedNow(name), done.closed && T.resolvedNow(done.closed)].filter(Boolean).join(" "), { undo: id, name, decision: done.id });
}

/* ---------- modes ---------- */
const MODE_NAMES = ["move", "comment", "use"];
function setMode(next) {
  if (next === "comment" && isClosed(board)) return toast(whyClosed(board), false, "warn");
  mode = next;
  for (const m of MODE_NAMES) stage.classList.toggle(`m-${m}`, m === mode);
  for (const b of document.querySelectorAll(".bar [data-mode]")) b.setAttribute("aria-pressed", b.dataset.mode === mode);
  if (document.activeElement?.tagName === "IFRAME") document.activeElement.blur();
  if (opened && (mode === "use" || (mode !== "comment" && opened.kind === "new"))) openBox(null);
  tellScreens();
  labels();
  draw();
  stir();
}
function tellScreens() {
  $("#slow").setAttribute("aria-pressed", slow);
  for (const [id, f] of frames) {
    if (!f.iframe) continue;
    f.iframe.tabIndex = id === proto?.id && mode === "use" ? 0 : -1;
    f.iframe.contentWindow.postMessage({ muza: "state", live: id === proto?.id, slow }, "*");
  }
}

/* ---------- the prototype: one screen in the whole window ---------- */
// It is the same stage with one screen in it, so comments, notes and pins work as on the canvas.
function arrangeProto() {
  const f = frames.get(proto.id);
  const room = size();
  const { width, height, scale } = prototypeSize(f.info, room);
  layout = { size: { width, height }, areas: [], boxes: { [proto.id]: { x: 0, y: 0, width, height } } };
  f.element.style.cssText = `transform:none;width:${width}px;height:${height}px`;
  cam = { x: (room.width - width * scale) / 2, y: (room.height - height * scale) / 2, z: scale };
}
// A screen starts from the beginning each time, on the canvas and in the prototype.
function restart(f) {
  if (f.iframe) unmount(f);
  spots.delete(f.info.key);
  entering.delete(f.info.key);
}
function enter(id, { comment = "" } = {}) {
  if (!frames.has(id)) return;
  // An item of the Design System has a frame for each theme: it opens in the one that the user chose, or in the one of the comment.
  const { info } = frames.get(id);
  if (hasBoth() && info.theme && info.theme !== shade) {
    if (comment) keepShade(info.theme);
    else ({ id } = twin(info) || info);
  }
  if (!proto) {
    cancelAnimationFrame(flying);
    proto = { id, width: frames.get(id).info.width, first: id, cam, untouched, past: [], steps: [] };
    opened = null;
    side = { kind: "", frame: "", item: -1 };
    document.body.classList.add("proto");
    protoBar.hidden = false;
    measure();
    mode = comment && !isClosed(board) ? "comment" : "use";
  }
  visit(id, true);
  if (comment) openBox({ kind: "thread", id: comment });
}
function visit(id, back = false) {
  const before = frames.get(proto.id);
  before.element.classList.remove("on");
  restart(before);
  if (!back && id !== proto.id) proto.past.push(proto.id);
  proto.id = id;
  proto.steps = [];
  const f = frames.get(id);
  restart(f);
  f.element.classList.add("on");
  opened = null;
  if (side.kind === "notes") side = { kind: f.info.notes.length ? "notes" : "", frame: "", item: -1 };
  $("#toast").hidden = true;
  showMenu("");
  drawPanel();
  arrange();
  box();
  select(id);
  look(cam);
  mount();
  drawProtoBar();
  setMode(mode);
}
const goBack = () => {
  // A screen that left the board while the prototype was open is skipped.
  let id = proto.past.pop();
  while (id && !frames.has(id)) id = proto.past.pop();
  if (id) visit(inWidth(ofShade(framesOf(board)), id, proto).id, true);
};
// The width that the user chose stays from one screen to the next, and a screen that does not have it shows what it has.
function visitScreen(id) {
  const f = inWidth(ofShade(framesOf(board)), id, proto);
  if (!f.region) proto.width = f.width;
  else if (proto.chosen) proto.width = proto.chosen;
  visit(f.id);
}
function visitWidth(id) {
  proto.width = proto.chosen = frames.get(id).info.width;
  visit(id, true);
  $("#port").focus({ preventScroll: true });
}
// Takes the prototype off the stage. The caller says what comes in its place.
function shut() {
  const last = frames.get(proto.id);
  if (last) {
    last.element.classList.remove("on");
    restart(last);
  }
  proto = null;
  slow = false;
  opened = null;
  side = { kind: "", frame: "", item: -1 };
  $("#toast").hidden = true;
  protoBar.hidden = true;
  showMenu("");
  document.body.classList.remove("proto");
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  measure();
  arrange();
}
function leave() {
  const { id, first, cam: before, untouched: was } = proto;
  shut();
  cam = before;
  untouched = was;
  setMode("move");
  sync();
  select(id);
  if (untouched) fitAll(false, layout.size && opening());
  else look(cam);
  mount();
  if (selected && id !== first) goTo(id);
}
function drawProtoBar() {
  const { info } = frames.get(proto.id);
  $("#where").innerHTML = `${icon(info.kind === "screen" ? "screen" : "system")}<span>${esc(info.name)}</span>${icon("down")}`;
  $("#where").title = T.change;
  $("#port").hidden = info.ports < 2;
  $("#port").innerHTML = `${icon(deviceOf(info.width))}<span>${esc(info.port || info.width)}</span>${icon("down")}`;
  $("#port").title = T.changePort;
  $("#shade").hidden = !hasBoth() || !info.theme;
  $("#shade").innerHTML = `${icon("shade")}<span>${T.shades[shade]}</span>`;
  $("#shade").title = `${T.seeIn[otherShade()]}  D`;
  $("#shade").setAttribute("aria-label", T.shadeOf(T.shades[shade].toLowerCase()));
  $("#back").disabled = !proto.past.some((id) => frames.has(id));
  $("#notes").disabled = !info.notes.length;
  drawMenu();
}
function drawMenu() {
  const had = menu.contains(document.activeElement) && document.activeElement.dataset;
  menu.innerHTML = menu.dataset.kind === "ports" ? ports(ofShade(ofSet(frames.get(proto.id).info.set).map((f) => f.info)), proto.id) : screens(firsts(framesOf(board)), frames.get(proto.id).info.set, T);
  const again = had && (had.screen ? `[data-screen="${CSS.escape(had.screen)}"]` : had.port ? `[data-port="${CSS.escape(had.port)}"]` : "");
  if (again) menu.querySelector(again)?.focus();
}
// The list of screens or of widths, over its button.
function showMenu(kind, focus = false) {
  menu.hidden = !kind;
  menu.dataset.kind = kind;
  $("#where").setAttribute("aria-expanded", kind === "screens");
  $("#port").setAttribute("aria-expanded", kind === "ports");
  if (kind) {
    drawMenu();
    menu.style.left = kind === "ports" ? `${$("#port").offsetLeft}px` : "";
    if (kind === "ports") menu.setAttribute("role", "menu");
    else menu.removeAttribute("role");
    menu.setAttribute("aria-label", kind === "ports" ? T.changePort : T.change);
    if (focus) (menu.querySelector('[aria-checked="true"],[aria-current="true"]') || menu.querySelector("button"))?.focus({ preventScroll: true });
  }
  stir();
}
// The bar leaves while the user uses the screen, and comes back with the pointer at the bottom of the window.
let leaving = 0;
function stir(y = 0) {
  if (proto && mode === "use" && menu.hidden && y < bounds.height - 80) {
    leaving ||= setTimeout(() => protoBar.classList.add("away"), 3000);
    return;
  }
  clearTimeout(leaving);
  leaving = 0;
  protoBar.classList.remove("away");
}
const fill = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

/* ---------- the sidebar, the top and what an item reaches ---------- */
const reached = (targets, title) => {
  const known = targets.flatMap((target) => {
    const b = data.boards.find((x) => x.id === target || x.frames.some((f) => f.target === target));
    if (!b) return [];
    return [{ target, name: b.id === target ? b.name : `${b.name}, ${b.frames.find((f) => f.target === target).name}` }];
  });
  if (!known.length) return "";
  return `<div class="reached">${title ? `<h3>${title}</h3>` : ""}${known.slice(0, 8).map((k) => `<button class="link" data-open="${esc(k.target)}">${esc(k.name)}</button>`).join("")}${known.length > 8 ? `<span>${T.more(known.length - 8)}</span>` : ""}</div>`;
};
const whereMade = (i) => i.implemented || (board.group === "components" && board.frames[0].implemented) || null;
const placeOf = (i) => {
  const place = whereMade(i);
  return place ? `<div class="reached"><h3>${T.implementedIn}</h3>${["path", "class", "component"].filter((k) => place[k]).map((k) => `<span>${T.placeOf[k]} <span class="mono">${esc(place[k])}</span></span>`).join("")}</div>` : "";
};
// What a screen uses that nobody approved yet, or who uses an item of the Design System.
const inDraft = (i) => (i.uses || []).filter((u) => data.boards.some((b) => b.id === u && situation(b) !== "approved"));
const usesLabel = (i) => (i.affects ? (i.affects.length ? T.usedIn(i.affects.length) : whereMade(i) ? T.implementedIn : "") : inDraft(i).length ? T.usesDrafts(inDraft(i).length) : "");
const situation = (b) => {
  if (b.principles) {
    const live = b.principles.filter((p) => p.situation !== "discarded");
    return !live.length ? "filed" : live.some((p) => p.situation === "changed") ? "changed" : live.every((p) => p.situation === "approved") ? "approved" : "draft";
  }
  if (b.rounds) return b.choice ? "approved" : "draft";
  const official = b.frames.filter((f) => !f.alternativeOf);
  return official.some((f) => f.situation === "changed") ? "changed" : official.length && official.every((f) => f.situation === "approved") ? "approved" : "draft";
};
// What the user opened and closed in the sidebar, by the name of the group. The archive starts closed.
const ARCHIVE = "archive";
const DECIDED = "decided";
const DISCARDED = "discarded"; // The principles that the user did not want, at the end of their page.
const rulesState = (b) => {
  const n = b.principles.filter((p) => p.situation === "draft").length;
  return situation(b) === "changed" ? T.states.changed : n ? T.rulesInDraft(n) : situation(b) === "filed" ? T.discarded : T.rulesApproved;
};
const SECTIONS = ["proposals", "screens", "system"];
const folds = (() => {
  try {
    return new Map(JSON.parse(stored("muza-folds") || "[]"));
  } catch {
    return new Map();
  }
})();
const foldName = (key) => (typeof key === "string" ? key : `group ${data.groups[key].name}`);
const isOpen = (key) => folds.get(foldName(key)) ?? ![ARCHIVE, DECIDED, DISCARDED].includes(key);
function fold(key, on) {
  folds.set(foldName(key), on);
  store("muza-folds", JSON.stringify([...folds]));
}
// A board that opens is seen in the sidebar.
function unfold(b) {
  if (!b) return;
  const group = data.groups.findIndex((g) => g.boards.includes(b.id));
  const keys = b.archived ? [ARCHIVE] : b.rounds ? ["proposals", b.choice && DECIDED] : b.group === "screens" ? ["screens", group !== -1 && group] : ["system"];
  for (const key of keys) if (key !== null && key !== false && !isOpen(key)) fold(key, true);
}
const isArchived = (c) => data.boards.some((b) => b.id === c.board && b.archived);
let boardMark = null; // The same mark in the list and at the top.
function sidebar() {
  const waiting = (list) => {
    const own = (b) => (b.choice ? [] : firsts(b.frames).filter((f) => !f.current)); // What there is now already counts on its own board.
    const bad = list.reduce((n, b) => n + b.problems.length + own(b).reduce((m, f) => m + troublesOf(f, b.frames).length, 0), 0);
    const open = data.comments.filter((c) => c.status === "open" && list.some((b) => b.id === c.board)).length;
    const differences = list.reduce((n, b) => n + own(b).reduce((m, f) => m + (f.audit?.differences.filter((d) => !d.repeats).length || 0), 0), 0); // One that is in several screens counts once.
    return { bad, open, differences, news: list.some(hasNews) };
  };
  const markOf = (b, w = waiting([b])) => (b.principles && !w.bad ? { shape: situation(b), title: rulesState(b) } : b.archived ? { shape: "filed", title: T.filedOn("", Boolean(b.rounds)) } : b.rounds && !w.bad ? { shape: situation(b), title: b.choice ? T.decidedOne : T.openOne } : mark(situation(b), { problems: w.bad, differences: w.differences }, T));
  boardMark = board && markOf(board);
  const signs = ({ bad, open, differences, news }) => `${news ? unread() : ""}${bad ? `<span class="bad">${count(bad, T)}</span>` : ""}${differences ? `<span class="bad" title="${T.differs}: ${T.differences(differences)}">${differences}</span>` : ""}${open ? `<span class="count" title="${T.openOnes(open)}">${open}</span>` : ""}`;
  const item = (b) => {
    const w = waiting([b]);
    return `<button class="item" data-board="${esc(b.id)}" aria-current="${b === board}">${dot(markOf(b, w))}<span class="name" title="${esc(b.name)}">${esc(b.name)}</span>${signs(w)}</button>`;
  };
  const folder = (key, name, list, image = icon("folder") + icon("folderOpen"), kind = "group") => {
    if (!list.length) return "";
    const on = isOpen(key);
    return `<button class="fold ${kind}" data-fold="${key}" aria-expanded="${on}" aria-controls="in-${key}">${icon("fold")}${image}<span class="name" title="${esc(name)}">${esc(name)}</span>${key === ARCHIVE ? "" : signs(waiting(list))}</button><div class="within" id="in-${key}" role="group" aria-label="${esc(name)}"${on ? "" : " hidden"}>${list.map(item).join("")}</div>`;
  };
  const section = (key, title, list, inside) => {
    if (!list.length) return "";
    const on = isOpen(key);
    return `<h2><button class="fold sec ${key}" data-fold="${key}" aria-expanded="${on}" aria-controls="in-${key}">${icon("fold")}${icon(key)}<span class="name">${title}</span>${signs(waiting(list))}</button></h2><div id="in-${key}"${on ? "" : " hidden"}>${inside}</div>`;
  };
  const drawn = data.boards.filter((b) => b.group === "screens" && !b.archived);
  const loose = drawn.filter((b) => !data.groups.some((g) => g.boards.includes(b.id)));
  const had = document.activeElement?.dataset;
  const again = had?.board ? `[data-board="${had.board}"]` : had?.fold ? `[data-fold="${had.fold}"]` : "";
  const asked = data.boards.filter((b) => b.rounds && !b.archived);
  const system = ["principles", "foundations", "components"].flatMap((k) => data.boards.filter((b) => b.group === k));
  $("#boards").innerHTML = section("proposals", T.proposals, asked, asked.filter((b) => !b.choice).map(item).join("") + folder(DECIDED, T.decided, asked.filter((b) => b.choice), icon("done"), "group past"))
    + section("screens", T.screens, drawn, loose.map(item).join("") + data.groups.map((g, n) => folder(n, g.name, drawn.filter((b) => g.boards.includes(b.id)))).join(""))
    + section("system", T.system, system, system.map(item).join(""));
  $("#archive").innerHTML = folder(ARCHIVE, T.archive, data.boards.filter((b) => b.archived), icon("archive"), "group past");
  $("#archive").hidden = !$("#archive").innerHTML;
  const all = data.comments.filter((c) => c.status === "open" && !isArchived(c)).length;
  $("#toggle-list").innerHTML = `${icon("list")}<span>${T.comments}</span>${all ? `<span class="count">${all}</span>` : ""}`;
  if (again) $(again)?.focus();
}
function trail() {
  const had = $("#trail").contains(document.activeElement) ? document.activeElement.dataset : null;
  const rounds = board?.rounds?.length > 1 ? `<div class="rounds"><button class="text" id="round" aria-haspopup="menu" aria-controls="round-list" aria-expanded="${listing}"><span>${T.round(roundOf(board) + 1)}</span>${icon("down")}</button><div class="menu" id="round-list" role="menu" aria-label="${T.rounds}"${listing ? "" : " hidden"}>${board.rounds.map((r, n) => `<button role="menuitemradio" aria-checked="${n === roundOf(board)}" data-round="${n}">${icon("ok")}<b>${T.round(n + 1)}</b><span>${T.options(r.options.length)}</span></button>`).reverse().join("")}</div></div>` : "";
  const gap = '<i class="gap"></i>';
  const talks = board && (board.rounds || board.group === "screens") ? `${wholePins("top")}${talkButton("top", board.name, T.talkAll)}` : "";
  const more = board && moreOfBoard().length ? moreButton(":board", `undo ${board.id}`) : "";
  const state = !board ? "" : board.principles ? rulesState(board) : board.archived ? T.filedOn("", Boolean(board.rounds)) : board.rounds ? (board.choice ? T.decidedOne : T.openOne) : T.states[situation(board)];
  $("#trail").innerHTML = board ? `${dot(boardMark)}<b title="${esc(board.name)}">${esc(board.name)}</b><span class="state">${state}</span>${rounds ? gap + rounds : ""}${talks || more ? gap + talks + more : ""}` : "";
  const over = ownComments().filter((c) => c.status === "resolved").length;
  const hides = $("#resolved");
  hides.hidden = !over;
  hides.setAttribute("aria-pressed", showDone);
  hides.title = showDone ? T.hideDone : T.showDone;
  hides.setAttribute("aria-label", `${hides.title}: ${over}`);
  hides.innerHTML = `${icon("doneTalk")}<span>${over}</span>`;
  const count = board && !proto ? noteList().length : 0;
  $("#toggle-notes").hidden = !board;
  $("#toggle-notes").innerHTML = `${icon("notes")}<span>${T.notes}</span>${count ? `<span class="many">${count}</span>` : ""}`;
  if (had?.more) $(`#trail [data-more="${had.more}"]`)?.focus();
  document.title = board ? `${board.name}, ${data.name}` : data.name;
}
function showRounds(on) {
  listing = on;
  trail();
  $("#round")?.focus();
}
function emptyState() {
  const box = $("#empty");
  box.hidden = frames.size > 0 || reading();
  $("#bar").hidden = frames.size === 0;
  $("#stage").classList.toggle("bare", !frames.size);
  if (frames.size || reading()) return;
  if (!board && data.boards.some((b) => b.group !== "foundations")) {
    box.innerHTML = `<div class="ghost" aria-hidden="true"></div><h2>${T.choose}</h2><p>${T.chooseAsk}</p>`;
    return;
  }
  const bad = board?.problems || [];
  const request = board ? T.askScreen(board.name) : T.askBoard;
  box.innerHTML = `<div class="ghost" aria-hidden="true"></div>${bad.length
    ? `<h2>${T.badBoard}</h2><p></p><button class="btn" data-request="${esc(T.askFix(board.id, bad.join(" ")))}">${icon("copy")}${T.copyProblem}</button>`
    : `<h2>${board ? T.noScreens : T.noBoards}</h2><p>${board ? T.noScreensAsk : T.noBoardsAsk}</p><div class="request"><span>${esc(request)}</span><button class="btn" data-copy>${icon("copy")}${T.copy}</button></div>`}`;
}
let hiding;
// "undo" is what the notice can take back. It waits longer, and does not leave while the pointer is on it.
function toast(text, stay = false, tone = "") {
  const { undo: target, name = "", decision = "", unsee: change, restore: kept } = stay || {};
  const box = $("#toast");
  box.className = tone;
  box.innerHTML = `<span>${esc(text)}</span>${target ? `<button data-undo="${esc(target)}" data-name="${esc(name)}" data-decision="${esc(decision || "")}">${T.undo}</button>` : change ? `<button data-unsee="${esc(change)}">${T.undo}</button>` : kept ? `<button data-restore>${T.undo}</button>` : ""}`;
  box.hidden = false;
  clearTimeout(hiding);
  const leave = () => {
    if (box.matches(":hover,:focus-within")) hiding = setTimeout(leave, 1000);
    else box.hidden = true;
  };
  if (stay !== true) hiding = setTimeout(leave, target || change || kept ? 8000 : 3600);
}

/* ---------- boards and changes in the files ---------- */
function select(id) {
  selected = frames.get(id)?.info.set || "";
  if (selected && see(board, selected)) sidebar();
  labels();
  history.replaceState(null, "", board ? `#${board.id}${selected ? `:${selected}` : ""}` : "#");
  mountSoon(); // The selected screen is a living page.
  draw();
}
function show(next, wanted = "") {
  if (proto) shut();
  page.scrollTop = 0;
  if (mode === "use") setMode("move");
  for (const f of frames.values()) f.element.remove();
  frames.clear();
  wished.clear(); // The list of this board takes the place of the one before.
  isNear = false;
  board = next;
  listing = false;
  unfold(board);
  if (board && firsts(framesOf(board)).length === 1) see(board, framesOf(board)[0].id); // It is the screen.
  opened = null;
  flyTo = "";
  side = { kind: side.kind === "audit" ? "" : side.kind, frame: "", item: -1 };
  cancelAnimationFrame(flying);
  sync();
  select(wanted);
  fitAll(false, layout.size && opening());
  mount();
  if (selected) goTo(selected, true);
}
// Brings the board on the canvas to what the files say, and touches only what changed.
function sync() {
  const list = framesOf(board);
  for (const [id, f] of frames) {
    if (!list.some((i) => i.id === id)) {
      f.element.remove();
      frames.delete(id);
    }
  }
  const before = new Map(frames);
  frames.clear();
  for (const info of list) {
    const f = before.get(info.id) || { element: node('<div class="frame off"></div>'), iframe: null, old: null, photo: null, next: null, src: "" };
    if (!f.element.isConnected) world.append(f.element);
    f.element.classList.toggle("won", !board.choice || (board.choice.round === roundOf(board) && board.rounds[board.choice.round].options[board.choice.option].frames.includes(info.id)));
    f.element.dataset.id = info.id;
    f.info = info;
    frames.set(info.id, f);
    measured(f);
  }
  if (proto && !frames.has(proto.id)) {
    shut(); // Its screen left the board.
    setMode("move");
    fitAll(false);
  }
  for (const b of document.querySelectorAll('[data-mode="comment"]')) {
    b.disabled = isClosed(board);
    b.title = b.disabled ? whyClosed(board) : "";
  }
  stage.classList.toggle("decided", Boolean(board?.choice));
  arrange();
  if (proto) drawProtoBar();
  labels();
  sidebar();
  trail();
  emptyState();
  drawPanel();
  box();
  // The board was closed while the user was commenting or approving.
  if (!isClosed(board)) return;
  if (mode === "comment") setMode(proto ? "use" : "move");
  if (["confirm", "file"].includes(opened?.kind) || (opened?.kind === "new" && opened.whole)) openBox(null);
}
let asking = null;
let again = false;
function refresh() {
  if (asking) again = true; // Whoever waits gets what the files say after this moment.
  else asking = (async () => {
    do {
      again = false;
      await pull();
      ready = true;
      if (failed) $("#toast").hidden = true;
      failed = false;
    } while (again);
  })().finally(() => { asking = null; });
  return asking;
}
const OFFLINE = new Error("offline"); // The events already tell about the connection.
let ready = false;
let failed = false;
// The page never stays blank: it says what happened and how to get out of it.
function failing(error) {
  if (error === OFFLINE) return;
  console.error(error);
  failed = true;
  if (ready) return toast(`${T.notUpdated} ${error.message}`, true, "error");
  data = null; // The next try starts again.
  if (T === WORDS.en && navigator.language.startsWith("pt")) T = WORDS.pt; // The language of the project is not known yet.
  $("#starting").hidden = true;
  const box = $("#empty");
  box.innerHTML = `<h2>${T.notOpen}</h2><p>${T.notOpenAsk}</p><p class="mono">${esc(error.message)}</p>`;
  box.hidden = false;
  $("#bar").hidden = true;
}
let version = ""; // Of the last answer.
async function pull() {
  let written = [];
  const fresh = await turn(async () => {
    written = pending.filter((p) => p.saved).map((p) => p.key); // What this answer already has.
    const res = await fetch("project", { headers: data && version ? { "if-none-match": version } : {} }).catch(() => { throw OFFLINE; });
    if (res.status === 304) return null;
    if (!res.ok) throw new Error(await res.text());
    const answer = await res.json();
    return Object.assign(answer, { version: res.headers.get("etag") });
  });
  if (!fresh) { // Nothing changed since the last time.
    const left = pending.filter((p) => !written.includes(p.key));
    if (left.length === pending.length) return undefined;
    pending = left;
    return update();
  }
  const first = !data;
  // This page may not understand the data of another edition. It does not reload by itself: a comment may be half written here.
  if (ready && fresh.edition !== truth.edition) {
    $("#outdated").innerHTML = `${T.outdated}<button class="btn" id="reload">${T.reload}</button>`;
    $("#outdated").hidden = false;
    return;
  }
  T = { ...WORDS[fresh.lang], command: COMMAND };
  for (const b of fresh.boards) {
    for (const f of b.frames) f.notes = f.notes.map((n) => fresh.notes[n]);
    if (b.principles) b.name = T.principles;
    if (b.group === "foundations" || b.id === "~system/tokens") b.name = T.foundations;
    for (const f of b.frames) {
      if (f.kind !== "tokens") continue;
      f.name = T.foundations;
      if (f.replaces) f.replaces = T.foundations;
    }
    if (b.id === "~system/tokens") for (const o of b.rounds[0].options) o.name = T.foundations;
  }
  for (const c of [...fresh.comments, ...fresh.changes]) {
    const b = fresh.boards.find((x) => x.id === c.board);
    c.boardName = b?.name || c.board;
    const f = b?.frames.find((x) => x.id === c.frame);
    c.frameName = c.whole && b ? nameOfWhole(c, b) : !f ? c.frame : portName(c.width ? f : { ...f, ports: 1 }, c.theme);
  }
  // Newer words about the same element take the place of the ones the user is reading or answering.
  for (const c of truth?.changes || []) {
    const newer = !fresh.comments.some((x) => x.id === c.id) && !fresh.changes.some((x) => x.id === c.id) && fresh.changes.find((x) => x.target === c.target && x.anchor === c.anchor);
    if (newer) follow(c.id, newer.id);
  }
  truth = fresh;
  version = fresh.version; // Only of what the page took in.
  pending = pending.filter((p) => !written.includes(p.key));
  if (first) {
    data = withPending(truth, pending);
    remembered();
    if (hasBoth() && stored(`muza-shade ${data.root}`) === "dark") shade = "dark";
    start();
    measure(); // The answer may come before the window is measured, and the view is worked out from its size.
    // The address alone opens the list, with no board on the canvas.
    const [id, screen] = decodeURIComponent(location.hash.slice(1)).split(":");
    return show(data.boards.find((b) => b.id === id) || null, screen);
  }
  return update();
}
// Brings the page to what it knows now: the data of the server and what is still being written.
function update() {
  data = withPending(truth, pending);
  const next = data.boards.find((b) => b.id === board?.id) || null;
  if (board && !next) return show(null); // The board left the project.
  if (next?.rounds?.length > board?.rounds?.length) picked.delete(next.id); // A new round comes to the front.
  const others = framesOf(next).length !== frames.size;
  board = next;
  sync();
  if (selected && !frames.has(selected)) select("");
  if (others && untouched) fitAll(false, layout.size && opening());
  mount();
  return draw();
}
const quietly = () => refresh().catch(failing); // The next change, or the return of the connection, asks again.
let lost = false;
function listen() {
  const connect = () => {
    const events = new EventSource("events");
    events.addEventListener("change", quietly);
    events.addEventListener("photo", (e) => photoTaken(JSON.parse(e.data)));
    events.onopen = () => {
      if (lost) toast(T.back);
      lost = false;
      wished.clear(); // The canvas may be another one, which was asked for nothing.
      quietly();
    };
    events.onerror = () => {
      if (!lost) toast(T.lost, true, "warn");
      lost = true;
      if (events.readyState === EventSource.CLOSED) setTimeout(connect, 2000); // Some browsers give up.
    };
  };
  connect();
  $("#outdated").addEventListener("click", (e) => e.target.id === "reload" && location.reload());
  document.addEventListener("visibilitychange", () => document.hidden || lost || quietly());
}

/* ---------- the eye of the pins follows the mouse ---------- */
let mouse = null;
let looking = 0;
const LOGO = [9, -9]; // Where the pupil is in the logo: with no mouse, or with less motion.
function gaze() {
  looking = 0;
  const seen = eyes.map((pupil) => [pupil, pupil.ownerSVGElement.getBoundingClientRect()]);
  for (const [pupil, r] of seen) {
    const [x, y] = mouse && !still.matches ? [mouse.x - r.x - r.width * 0.52, mouse.y - r.y - r.height * 0.48] : [];
    const far = Math.hypot(x, y) || 1;
    const by = (13 * Math.min(1, far / 40)) / far;
    const [a, b] = x === undefined ? LOGO : [x * by, y * by];
    pupil.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px)`;
  }
}
const gazeSoon = () => { if (eyes.length) looking ||= requestAnimationFrame(gaze); };
document.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  mouse = { x: e.clientX, y: e.clientY };
  gazeSoon();
});
document.documentElement.addEventListener("pointerleave", () => {
  mouse = null;
  gazeSoon();
});

/* ---------- mouse, wheel and keyboard ---------- */
let space = false;
let drag = null;
stage.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,.bar,.acts,#empty,#outdated,.broken p,#pop,#panel,#page") && !space && e.button !== 1) return;
  if (e.button !== 0 && e.button !== 1) return;
  e.preventDefault();
  document.activeElement?.blur();
  drag = { x: e.clientX, y: e.clientY, cam, moved: false, id: e.target.closest(".frame")?.dataset.id || "", pick: e.button === 0 && !space };
  hover();
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener("pointermove", (e) => {
  pointer = e.target.closest(".bar,.acts,#outdated,#pop,#panel,button") ? null : spot(e);
  if (!drag) hover();
  if (proto) stir(e.clientY - bounds.top);
  if (!drag || !layout.size || proto) return;
  const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  if (!drag.moved) drag.cam = cam;
  drag.moved = true;
  stage.classList.add("drag");
  move({ ...drag.cam, x: drag.cam.x + dx, y: drag.cam.y + dy });
});
stage.addEventListener("pointerleave", () => {
  pointer = null;
  hover();
});
const drop = (e) => {
  if (!drag) return;
  const { moved, pick, id } = drag;
  drag = null;
  stage.classList.remove("drag");
  if (moved || !pick || e.type !== "pointerup") return hover();
  // What was already typed goes along to the new point.
  if (mode === "comment" && frames.get(frameAt(toWorld(cam, ...spot(e))))?.info.current) return toast(T.commentOption, false, "warn");
  if (mode === "comment" && under(spot(e))) return pointed(spot(e)).then((place) => place && mode === "comment" && openBox({ kind: "new", ...place, steps: proto ? [...proto.steps] : [] }));
  if (opened && !(opened.kind === "new" && drafts.get("new"))) openBox(null);
  if (mode !== "comment" && !proto) select(id);
  return undefined;
};
stage.addEventListener("pointerup", drop);
stage.addEventListener("pointercancel", drop);
stage.addEventListener("dblclick", (e) => {
  if (mode === "comment" || proto) return;
  const id = e.target.closest(".frame")?.dataset.id;
  const name = e.target.closest("[data-select]")?.dataset.select;
  if (id || name) goTo(id || name, !id);
});
const spot = (e) => [e.clientX - bounds.left, e.clientY - bounds.top];
function wheel(e, x, y) {
  if (!layout.size) return;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? bounds.height : 1;
  if (proto) {
    const to = { x: (x - cam.x) / cam.z, y: (y - cam.y) / cam.z, dx: (e.deltaX * unit) / cam.z, dy: (e.deltaY * unit) / cam.z };
    return e.zoom ? undefined : frames.get(proto.id).iframe?.contentWindow.postMessage({ muza: "scroll", ...to }, "*");
  }
  if (e.zoom) return zoomBy(Math.exp(Math.max(-60, Math.min(60, -e.deltaY * unit)) * 0.01), x, y);
  const flat = e.shiftKey && !e.deltaX;
  move({ ...cam, x: cam.x - (flat ? e.deltaY : e.deltaX) * unit, y: cam.y - (flat ? 0 : e.deltaY) * unit });
}
stage.addEventListener("wheel", (e) => {
  const zoom = e.ctrlKey || e.metaKey;
  const inside = e.target.closest("#panel,#pop,#menu,#page");
  if (inside && !zoom) return;
  e.preventDefault();
  if (!inside) wheel({ deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, shiftKey: e.shiftKey, zoom }, ...spot(e));
}, { passive: false });
// Focusing something inside a screen must not push the canvas under the camera.
stage.addEventListener("scroll", () => stage.scrollTo(0, 0));
let pinch = 1;
stage.addEventListener("gesturestart", (e) => {
  e.preventDefault();
  pinch = cam.z;
});
stage.addEventListener("gesturechange", (e) => {
  e.preventDefault();
  zoomBy((pinch * e.scale) / cam.z, ...spot(e));
});

const ACTIONS = {
  "toggle-side": () => {
    document.body.classList.toggle("no-side");
    $("#toggle-side").setAttribute("aria-pressed", !document.body.classList.contains("no-side"));
  },
  "toggle-theme": () => theme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"),
  "show-keys": () => $("#keys").showModal(),
  "close-keys": () => $("#keys").close(),
  "zoom-out": () => zoomBy(1 / 1.25),
  "zoom-in": () => zoomBy(1.25),
  zoom: () => zoomBy(1 / cam.z),
  fit: () => fitAll(),
  resolved: showResolved,
  "toggle-list": () => openPanel(side.kind === "comments" ? "" : "comments"),
  "toggle-notes": () => openPanel(side.kind === "notes" ? "" : "notes"),
  exit: leave,
  back: goBack,
  where: () => showMenu(menu.dataset.kind === "screens" ? "" : "screens", true),
  port: () => showMenu(menu.dataset.kind === "ports" ? "" : "ports", true),
  round: () => showRounds(!listing),
  reopen: () => takeBack(board.id, board.name, lastChoice()?.id),
  bring: () => takeBack(board.id, board.name, board.filed?.id),
  file: () => openBox({ kind: "file", board: board.id }),
  shade: () => {
    turnShade();
    $("#shade").focus({ preventScroll: true });
  },
  full: fill,
  repeat: () => visit(proto.id),
  slow: () => {
    slow = !slow;
    tellScreens();
  },
  notes: () => openPanel(side.kind === "notes" ? "" : "notes"),
};
const copy = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    toast(T.copied);
  } catch {
    toast(`${T.notCopied} ${text}`, true, "error");
  }
};
function open(target) {
  const home = data.boards.find((b) => b.id === target) || data.boards.find((b) => b.frames.some((f) => f.target === target));
  if (home) show(home, home.id === target ? "" : home.frames.find((f) => f.target === target).id);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("button,[data-item]");
  if (!menu.hidden && !e.target.closest("#menu,#where,#port")) showMenu("");
  if (listing && !e.target.closest(".rounds")) showRounds(false);
  // The menu closes with any choice in it, and with a click out of it.
  if (opened?.kind === "more" && (t ? !t.dataset.more : !e.target.closest("#pop"))) openBox(null);
  if (!t && opened && e.target.closest("#page") && !(opened.kind === "new" && drafts.get("new"))) openBox(null);
  if (!t || t.ariaBusy === "true" || t.ariaDisabled === "true") return undefined;
  const d = t.dataset;
  if (e.detail && t.closest(".bar,.top,.side")) t.blur();
  if (ACTIONS[t.id]) return ACTIONS[t.id]();
  if (d.fold) {
    const key = /^\d+$/.test(d.fold) ? Number(d.fold) : d.fold;
    fold(key, !isOpen(key));
    t.setAttribute("aria-expanded", isOpen(key));
    document.getElementById(`in-${key}`).hidden = !isOpen(key);
    return undefined;
  }
  if (d.origin) {
    if (!origins.delete(d.origin)) origins.add(d.origin);
    return drawPage();
  }
  if (d.adopt) return adopt(d.adopt);
  if (d.discard) return discard(d.discard);
  if (d.back) {
    const p = ruleOf(d.back);
    return backRule(p.target, p.name, p.decision, false);
  }
  if (d.board) return show(data.boards.find((b) => b.id === d.board));
  if (d.mode) return setMode(d.mode);
  if (d.undo) return takeBack(d.undo, d.name || data.boards.flatMap((b) => b.frames).find((f) => f.target === d.undo)?.name, d.decision);
  if (d.talk) return opened?.place === d.talk ? openBox(null) : talkAbout(d.talk);
  if ("file" in d) return fileBoard();
  if (d.head) return mode === "comment" ? talkAbout(d.head) : select(board.rounds[roundOf(board)].options[d.head.split(" ")[2]].frames[0]);
  if (d.select) return mode === "comment" ? talkAbout(`screen ${d.select}`) : select(d.select);
  if (d.screen) return visitScreen(d.screen);
  if (d.port) return visitWidth(d.port);
  if (d.more) return openBox(opened?.kind === "more" && opened.place === d.more ? null : { kind: "more", place: d.more, frame: d.more === ":board" || d.more.startsWith("principle ") ? "" : d.more });
  if ("shade" in d) {
    const at = t.closest(".port") && [...marks.querySelectorAll(".port [data-shade]")].indexOf(t);
    turnShade();
    return e.detail || !Number.isInteger(at) ? undefined : marks.querySelectorAll(".port [data-shade]")[at]?.focus();
  }
  if (d.use) return enter(d.use);
  if (d.open) return open(d.open);
  if (d.approve) return approve(d.approve, frames.get(d.approve).info.seen);
  if (d.choose) return opened?.kind === "confirm" && opened.option === Number(d.choose) ? openBox(null) : askOption(Number(d.choose));
  if (d.round) {
    picked.set(board.id, Number(d.round));
    show(board);
    return $("#round").focus();
  }
  if (d.uses) return openBox(opened?.kind === "uses" && opened.frame === d.uses ? null : { kind: "uses", frame: d.uses });
  if (d.audit) {
    select(d.audit);
    untouched = false;
    return openPanel("audit", d.audit);
  }
  if (d.request) return copy(d.request);
  if ("copy" in d) return copy(t.previousElementSibling.textContent);
  if (d.pin) {
    const c = talkOf(d.pin);
    return !proto && inUse(c) ? enter(c.frame, { comment: c.id }) : openBox({ kind: "thread", id: d.pin });
  }
  if (d.go) return goComment(d.go);
  if (d.filter) {
    filter = d.filter;
    return drawPanel();
  }
  if ("closePanel" in d) return openPanel("");
  if (d.decision) {
    const f = frames.get(side.frame).info;
    const index = Number(t.closest("[data-item]").dataset.item);
    return act("decide", { target: f.target, at: f.audit.at, index, decision: f.audit.differences[index].decision === d.decision ? null : d.decision });
  }
  if (d.item) return choose(Number(d.item), true);
  if (d.mark) return choose(Number(d.mark), false);
  if ("close" in d) {
    drafts.delete(boxKey());
    return openBox(null);
  }
  if ("confirm" in d) return decideOption(opened.wish);
  if ("send" in d) return sendText();
  if (d.edit) return editText(Number(d.edit));
  if ("keep" in d) return leaveEditing();
  if (d.erase) return erase(d.erase);
  if ("restore" in d) return restore();
  if ("resolve" in d) return resolve();
  if ("seen" in d) return sawChange(opened.id);
  if (d.unsee) return unsee(d.unsee);
  return undefined;
});
function leaveEditing() {
  const { id, edit } = opened;
  drafts.delete(boxKey());
  opened = { kind: "thread", id };
  box();
  pop.querySelector(`[data-edit="${edit}"]`)?.focus({ preventScroll: true });
}
function editText(n) {
  opened = { kind: "thread", id: opened.id, edit: n };
  box(true);
  const field = pop.querySelector("textarea");
  field.setSelectionRange(field.value.length, field.value.length);
}
// The whole conversation, or only the last answer.
function erase(what) {
  const c = talkOf(opened.id);
  erased = structuredClone(c);
  if (what === "all") openBox(null);
  else opened = { kind: "thread", id: c.id };
  toast(what === "all" ? T.erased(c.n) : T.answerErased, { restore: true });
  return act("edit", { drop: true, ...(what === "all" ? {} : { message: Number(what) }) }, { on: c.id });
}
function restore() {
  $("#toast").hidden = true;
  return act("edit", { restore: true }, { on: erased.id, kept: erased });
}
function showResolved() {
  showDone = !showDone;
  store("muza-resolved", showDone ? "yes" : "");
  if (!showDone && talkOf(opened?.id)?.status === "resolved") openBox(null);
  trail();
  labels();
  draw();
}
function resolve() {
  const c = data.comments.find((x) => x.id === opened.id);
  const done = c.status === "resolved";
  if (!done) { // Its pin leaves the canvas.
    openBox(null);
    toast(T.resolvedToast, { unsee: c.id });
  }
  act("change", { [done ? "reopen" : "resolve"]: true }, { on: c.id });
}
function sawChange(id) {
  openBox(null);
  toast(T.changeSeen, { unsee: id });
  return act("change", { resolve: true }, { on: id });
}
function unsee(id) {
  $("#toast").hidden = true;
  return act("change", { reopen: true }, { on: id });
}
pop.addEventListener("input", (e) => drafts.set(boxKey(), e.target.value));
pop.addEventListener("focusin", (e) => {
  if (!e.target.matches("textarea") || pop.classList.contains("writing")) return;
  pop.classList.add("writing");
  putBox();
});
const walk = (list, e) => {
  if (!["ArrowDown", "ArrowUp"].includes(e.key)) return false;
  const all = [...list.querySelectorAll("button")];
  e.preventDefault();
  all.at((all.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1)) % all.length).focus();
  return true;
};
menu.addEventListener("keydown", (e) => walk(menu, e));
pop.addEventListener("keydown", (e) => {
  if (opened?.kind === "more" && walk(pop, e)) return undefined;
  if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || !e.target.matches("textarea")) return undefined;
  e.preventDefault();
  if (opened?.kind === "file") return fileBoard();
  return sendText();
});
const showHint = (e) => {
  const pin = e.target.closest?.("[data-pin]");
  const c = pin && pin.dataset.pin !== opened?.id && talkOf(pin.dataset.pin);
  const tip = $("#hint");
  tip.hidden = !c;
  if (!c) return;
  tip.innerHTML = hint(asSeen(c), T, c.placed && isLoose(c));
  const r = pin.getBoundingClientRect();
  const [x, y] = [r.left - bounds.left, r.top - bounds.top];
  const above = y - tip.offsetHeight - 8;
  tip.style.transform = `translate(${Math.max(8, Math.min(x, size().width - tip.offsetWidth - 8))}px,${above < 8 ? y + r.height + 8 : above}px)`;
};
const hideHint = () => { $("#hint").hidden = true; };
for (const place of [marks, page]) {
  place.addEventListener("pointerover", showHint);
  place.addEventListener("focusin", showHint);
  place.addEventListener("pointerout", hideHint);
  place.addEventListener("focusout", hideHint);
}
page.addEventListener("scroll", draw); // The box follows its button.
const KEYS = {
  "\\": "toggle-side", t: "toggle-theme", "?": "show-keys", "+": "zoom-in", "=": "zoom-in", "-": "zoom-out", 0: "zoom", 1: "fit",
};
const ARROWS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const MODES = { v: "move", c: "comment" };
const PROTO_KEYS = { r: "repeat", s: "slow", f: "full", b: "notes" };
const shutMenu = () => {
  const from = $(menu.dataset.kind === "ports" ? "#port" : "#where");
  showMenu("");
  from.focus({ preventScroll: true });
};
function pressProto(key) {
  const k = key.toLowerCase();
  if (key === "Escape") {
    if (!menu.hidden) shutMenu();
    else if (isEditing()) leaveEditing();
    else if (opened) openBox(null);
    else if (side.kind) openPanel("");
    else leave();
  } else if (k === "d" && hasBoth()) turnShade();
  else if (k === "c") setMode(mode === "comment" ? "use" : "comment");
  else if (k === "v") setMode("use"); // As in the canvas: V leaves the comments.
  else if (PROTO_KEYS[k]) $(`#${PROTO_KEYS[k]}`).disabled || ACTIONS[PROTO_KEYS[k]]();
  else return false;
  return true;
}
// A shortcut only moves and shows things: a screen passes keys on, so none of them may write.
function press(key, big = false) {
  if (proto) return pressProto(key);
  const k = key.toLowerCase();
  if (key === "Escape") {
    const from = opened?.kind === "more" ? opened.place : "";
    if (listing) showRounds(false);
    else if (isEditing()) leaveEditing();
    else if (opened) openBox(null);
    else if (side.kind) openPanel("");
    else if (selected) select("");
    else setMode("move");
    if (from) $(`[data-more="${CSS.escape(from)}"]`)?.focus({ preventScroll: true });
  } else if (ACTIONS[KEYS[k]]) ACTIONS[KEYS[k]]();
  else if (MODES[k] && frames.size) setMode(MODES[k]);
  else if (k === "d" && hasBoth()) turnShade();
  else if (k === "n") nextComment();
  else if (k === "l") ACTIONS["toggle-list"]();
  else if (k === "i" && frames.size) enter(selected || [...frames.keys()][0]);
  else if (k === "b" && board) ACTIONS["toggle-notes"]();
  else if (k === "2" && selected) goTo(selected, true);
  else if (ARROWS[key] && layout.size) move({ ...cam, x: cam.x + ARROWS[key][0] * (big ? 240 : 60), y: cam.y + ARROWS[key][1] * (big ? 240 : 60) });
  else return false;
  return true;
}
function hold(down) {
  space = down;
  stage.classList.toggle("space", down);
}
addEventListener("keydown", (e) => {
  if ($("#keys").open || e.metaKey || e.ctrlKey || e.altKey || !data) return;
  const field = e.target.matches?.("input,textarea");
  if (field && e.key !== "Escape") return;
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".fact")) e.target.click();
  else if (e.key === " " && !proto && !reading() && !e.target.closest?.("button")) hold(true);
  else if (ARROWS[e.key] && e.target.closest?.(".side,#panel,#pop")) return;
  else if (!press(e.key, e.shiftKey)) return;
  e.preventDefault();
});
addEventListener("keyup", (e) => e.key === " " && hold(false));
addEventListener("blur", () => {
  if (document.activeElement?.tagName === "IFRAME") showMenu("");
  else hold(false);
});
function measure() {
  const { width, height, left, top } = stage.getBoundingClientRect();
  bounds = { width, height, left, top };
}
new ResizeObserver(() => {
  measure();
  if (data) drawPanel();
  if (proto) {
    arrange();
    return look(cam);
  }
  if (!board || !layout.size) return;
  if (untouched) fitAll(false, layout.size && opening());
  else look(cam);
}).observe(stage);

/* ---------- start ---------- */
function theme(name) {
  document.documentElement.dataset.theme = name;
  $("#toggle-theme").innerHTML = icon(name === "dark" ? "sun" : "moon");
  store("muza-theme", name);
}
function start() {
  $("#starting").hidden = true;
  document.documentElement.lang = data.lang === "pt" ? "pt-BR" : "en";
  $(".project b").textContent = data.name;
  $("#boards").setAttribute("aria-label", T.boards);
  stage.setAttribute("aria-label", T.canvas);
  $("#bar").setAttribute("aria-label", T.canvas);
  $(".top").setAttribute("aria-label", T.view);
  protoBar.setAttribute("aria-label", T.prototype);
  for (const b of document.querySelectorAll(".bar [data-mode]")) {
    const m = b.dataset.mode;
    const name = m === "use" ? T.use : T.modes[m];
    b.innerHTML = `${icon(m)}<span>${name}</span><kbd>${m === "comment" ? "C" : "V"}</kbd>`;
    b.setAttribute("aria-label", name);
  }
  $("#toggle-list").title = `${T.list}  L`;
  $("#toggle-notes").title = `${T.notesTitle}  B`;
  for (const [id, text, key, image] of [["toggle-side", T.sidebar, "\\", "side"], ["toggle-theme", T.theme, "T"], ["show-keys", T.keys, "?", "keys"], ["zoom-out", T.zoomOut, "−", "out"], ["zoom", T.zoomTo, "0"], ["zoom-in", T.zoomIn, "+", "in"], ["fit", T.fit, "1", "fit"],
    ["exit", T.exit, "Esc", "close"], ["back", T.previous, "", "back"], ["notes", T.notesTitle, "B", "notes"], ["repeat", T.repeat, "R", "repeat"], ["slow", T.slow, "S", "slow"], ["full", T.full, "F", "fit"]]) {
    const b = $(`#${id}`);
    b.title = `${text}  ${key}`.trim();
    if (id !== "zoom") b.setAttribute("aria-label", text);
    if (image) b.innerHTML = icon(image);
  }
  const key = (text, ...keys) => `<div class="key"><span>${text}</span><span>${keys.map((k) => (k.length > 6 || k.startsWith("+") && k.length > 1 ? k : `<kbd>${k}</kbd>`)).join("")}</span></div>`;
  $("#keys").innerHTML = `<header><h2 id="keys-title">${T.keys}</h2><button class="icon" id="close-keys" aria-label="${T.close}">${icon("close")}</button></header><div class="columns">
    <section><h3>${T.canvas}</h3>${key(T.move, T.moveHow)}${key(T.moveKeys, "←", "↑", "↓", "→")}${key(T.anyMode, T.space, T.spaceDrag)}${key(T.zoomCursor, COMMAND, T.zoomHow)}${key(T.zoomKeys, "+", "−")}${key(T.zoomTo, "0")}${key(T.fit, "1")}${key(T.selected, "2")}
    <h3>${T.comments}</h3>${key(T.list, "L")}${key(T.next, "N")}${key(T.sendKeys, COMMAND, "↵")}</section>
    <section><h3>${T.modeKeys}</h3>${key(T.modes.move, "V")}${key(T.modes.comment, "C")}${key(T.openHow, "I")}${key(T.notesTitle, "B")}${hasBoth() ? key(T.shadeKey, "D") : ""}
    <h3>${T.prototype}</h3>${key(T.use, "V")}${key(T.modes.comment, "C")}${key(T.repeat, "R")}${key(T.slow, "S")}${key(T.full, "F")}${key(T.exit, "Esc")}
    <h3>${T.view}</h3>${key(T.sidebar, "\\")}${key(T.theme, "T")}${key(T.dismiss, "Esc")}${key(T.keys, "?")}</section></div>`;
  setMode("move");
}
theme(stored("muza-theme") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"));
listen();

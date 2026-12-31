// The local page, only for this computer. Another site cannot read it or write to it: Host and Origin are checked in each request.
// The files of the screens have a key, new each time. A screen runs in a sandbox and has no network.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { statOf, together } from "./memo.mjs";
import { MuzaError } from "./store.mjs";
import { letter } from "./proposals.mjs";
import { PRINCIPLES, seenOf } from "./principles.mjs";
import { affects, contentOf, load, notesOf, seen, uses } from "./project.mjs";
import { addComment, approve, archive, changeComment, choose, decide, decisionOf, editComment, undo } from "./actions.mjs";
import { album, nameOf } from "./photos.mjs";
import { BIGGEST } from "./scan.mjs";
import { inTheme, inThemeHtml, THEMES } from "./themes.mjs";
import { specimen } from "./specimen.mjs";

const APP = new URL("../../app/", import.meta.url);
const PAGE = ["index.html", "app.css", "app.mjs", "geometry.mjs", "pending.mjs", "views.mjs", "words.mjs"];
// What Muza is on the disk now. An update of the plugin, or a change in it, is another edition.
export function edition() {
  const hash = crypto.createHash("sha256");
  for (const dir of [APP, new URL("./", import.meta.url)]) for (const name of fs.readdirSync(dir).sort()) hash.update(`${name}\0`).update(fs.readFileSync(new URL(name, dir))).update("\0");
  return hash.digest("hex").slice(0, 12);
}
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg",
};
const newKey = () => crypto.randomBytes(24).toString("hex");
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// The frame grows to show the whole screen, so "vh" would grow with it: it becomes a part of the first height.
const fixedHeight = (css) => css.replace(/@(?:media|container|supports|import)[^{;]*|url\([^)]*\)|"[^"]*"|'[^']*'|\/\*[\s\S]*?\*\/|(?<![\w.#-])(-?\d*\.?\d+)[dsl]?vh\b/gi, (all, n) => (n === undefined ? all : `calc(${n} * var(--mk-vh, 1vh))`));
const fixedHeightInHtml = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<!--[\s\S]*?-->|(<style\b[^>]*>)([\s\S]*?)(<\/style>)|(\sstyle\s*=\s*)("[^"]*"|'[^']*')/gi, (all, open, css, close, name, value) => {
  if (open) return open + fixedHeight(css) + close;
  return name ? name + value[0] + fixedHeight(value.slice(1, -1)) + value[0] : all;
});
// Everything that may come before the content of <head>; what is ours goes right after it.
const START = /^(?:\s|<!--[\s\S]*?-->|<!doctype[^>]*>|<html(?:\s[^>]*)?>|<head(?:\s[^>]*)?>)*/i;
function screenHtml(html, height, script, theme = "") {
  const start = html.match(START)[0].length;
  const ours = `${height ? `<style>:root{--mk-vh:${height / 100}px}</style>` : "<style></style>"}<script src="${script}"${theme ? ` data-theme="${theme}"` : ""}></script>`;
  const rest = fixedHeightInHtml(html.slice(start));
  return html.slice(0, start) + ours + (theme ? inThemeHtml(rest, theme) : rest);
}

// What the page may write. Who writes there is the user, whatever the request says.
const WRITES = new Map(Object.entries({
  comment: (root, { target, anchor, at, text, steps, whole, round, option, width, theme }) => ({ comment: addComment(root, { target, anchor, at, text, steps, whole, round, option, width, theme }) }),
  change: (root, { id, reply, resolve, reopen, width, theme }) => ({ comment: changeComment(root, id, { reply, resolve, reopen, width, theme, by: "user" }) }),
  edit: (root, { id, edit, message, drop, restore }) => ({ comment: editComment(root, id, { edit, message, drop: drop === true, restore: restore === true }) }),
  approve: (root, { target, seen: shown }) => approve(root, target, { seen: shown, page: true }),
  choose: (root, { proposal, round, option, seen: shown }) => choose(root, { proposal, round, option, seen: shown }),
  archive: (root, { target, why }) => archive(root, target, { why, page: true }),
  undo: (root, { target, decision, exact }) => undo(root, target, { page: true, decision: decision ?? "", exact: exact === true }),
  decide: (root, { target, at, index, decision }) => ({ difference: decide(root, { target, at, index, decision }) }),
}));
const LIMIT = 100000;
const QUIET = 3000; // The agent writes a screen in several steps: its photo waits for the last one.
const read = (req) => new Promise((resolve, reject) => {
  const parts = [];
  let size = 0;
  req.on("data", (d) => {
    size += d.length;
    if (size > LIMIT) return resolve(null);
    return parts.push(d);
  }).on("end", () => resolve(Buffer.concat(parts).toString("utf8"))).on("error", reject);
});

// The path of a file of a screen, or null. The same rule holds for where a link leads.
const servable = (rel) => {
  const parts = rel.split("/");
  return parts.length > 1 && ["boards", "system"].includes(parts[0]) && parts.every((p) => p && !p.startsWith(".") && !/[\\\0]/.test(p)) && Object.hasOwn(TYPES, path.extname(rel).toLowerCase());
};
function screenFile(root, asked) {
  let rel;
  try {
    rel = decodeURIComponent(asked);
  } catch {
    return null;
  }
  if (!servable(rel)) return null;
  try {
    const real = fs.realpathSync(path.join(root, rel));
    const place = path.relative(fs.realpathSync(root), real).split(path.sep).join("/");
    return servable(place) && fs.statSync(real).isFile() && fs.statSync(real).size <= BIGGEST ? real : null;
  } catch {
    return null;
  }
}

export const firstHeight = (width) => (width < 600 ? 844 : width < 1000 ? 1024 : 800);
function version(files) {
  const hash = crypto.createHash("sha256");
  for (const f of files) hash.update(`${f}\0${contentOf(f)}\0`);
  return hash.digest("hex").slice(0, 12);
}
// What the photo of a screen depends on. The page of the alternative tokens also shows the ones there are now.
const filesOf = (i) => [...i.scan.files, ...(i.kind === "tokens" && i.official ? i.official.scan.files : [])];
const photoOf = (i, address, shape) => nameOf([i.target, address, shape, version(filesOf(i))]);
const stampOf = (i) => filesOf(i).map(statOf).map((s) => (s ? `${s.ino} ${s.size} ${s.mtimeNs} ${s.ctimeNs}` : "")).join("\n");
// What the page needs to draw: boards and components in the same shape. "photos" is the album of an open canvas.
export function forPage(project, base, photos = null) {
  const { root, config, items, problems, comments, changes, proposals, archived, filed } = project;
  const story = (id) => (archived.has(id) && filed[id] ? { filed: { id: decisionOf(filed[id]), at: filed[id].at, why: filed[id].why || "" } } : {});
  const told = new Map(); // Each note goes once, and each screen says which ones are its own.
  const number = (note) => told.get(note) ?? told.set(note, told.size).get(note);
  // What the user may still decide about an item is in a proposal, and the item leads there.
  const open = proposals.filter((p) => !p.choice && !archived.has(p.id));
  const asked = (i) => open.filter((p) => p.rounds.at(-1)?.options.some((o) => o.items.some((x) => x.official === i))).map((p) => p.id);
  const screens = new Map();
  const later = new Map(); // The photos of the theme that is not the first: they are taken after the others.
  // One frame for each width. The first has the name of the item, and what is said about the item points to it.
  const nameIn = (id, width, theme = "") => `${width ? `${id}@${width}` : id}${theme === "dark" ? "~dark" : ""}`;
  // An item of the Design System with two themes has one frame for each; a screen has one, that the page shows in either.
  const besides = (i) => i.kind === "component" && i.themes.length > 1;
  const placesOf = (i, id) => i.widths.flatMap((w, n) => (besides(i) ? i.themes : i.themes.slice(0, 1).concat(i.themes.length ? [] : "")).map((theme) => ({ w, theme, id: nameIn(id, n && w.width, besides(i) && theme) })));
  const framesOf = (i, id = i.id) => {
    const about = { situation: i.situation, decision: decisionOf(project.approvals[i.target]), alternativeOf: i.alternativeOf, stamp: `${i.hash}${i.widths.length > 1 ? ` ${i.widths.map((w) => w.width).join()}` : ""}${i.themes.length > 1 ? ` ${i.themes.join()}` : ""}`, proposals: asked(i), seen: seen(i), page: path.basename(i.file),
      notes: notesOf(project, i).map(number), audit: i.audit || null, ...(i.kind === "screen" ? { uses: uses(project, i) } : { affects: affects(project, i.target), implemented: i.meta?.implemented || null }), problems: problems.filter((p) => p.target === i.target).map((p) => p.message) };
    return placesOf(i, id).map(({ w, theme, id: name }) => ({ ...frame(i, w, theme), ...about, id: name, set: id, ports: i.widths.length, port: w.name, only: i.only, region: i.region || besides(i), ...(i.same ? { same: true } : {}) }));
  };
  const frame = (i, { width }, theme) => {
    const height = i.entry?.height;
    const fixed = Boolean(height);
    const view = height > 0 ? height : i.kind === "screen" ? firstHeight(width) : 400;
    const there = i.scan.files.includes(i.file);
    const v = version(i.scan.files);
    const address = (rel, query = "", theme = "") => `${base}${theme && `${theme}/`}${rel.split(path.sep).map(encodeURIComponent).join("/")}?${query}h=${view}&v=${v}`;
    const shown = (theme) => {
      const src = !there ? null : i.kind === "tokens" ? address("system/.tokens.html", `of=${i.id}&`) : address(path.relative(root, i.file), "", theme);
      const again = () => photoOf(i, src.slice(base.length).replace(/&v=.*/, ""), [width, fixed, config.lang]);
      const photo = photos && src ? again() : "";
      if (photo) (theme === i.themes[0] || !theme ? screens : later).set(photo, { frame: { target: i.target, kind: i.kind, src, width, view, fixed }, again, stamp: () => stampOf(i), archived: archived.has(i.board) });
      return { src, photo, tall: photo ? photos.tall(photo) : 0 };
    };
    return {
      target: i.target, key: `${i.target}@${width}${besides(i) && theme === "dark" ? "~dark" : ""}`, screen: i.id, kind: i.kind, name: i.name, width, view, fixed, ...(height === "window" ? { window: true } : {}), version: v,
      ...shown(theme), ...(theme ? { theme } : {}), ...(i.kind === "screen" && i.themes.length > 1 ? { dark: shown("dark") } : {}),
    };
  };
  // In the order of the sidebar: out of the groups, each group, the archive.
  const inGroups = project.groups.flatMap((g) => g.boards);
  const archive = [...project.archived];
  const place = (b) => (project.archived.has(b.id) ? inGroups.length + 1 + archive.indexOf(b.id) : inGroups.indexOf(b.id) + 1);
  const isProposal = (b) => proposals.some((p) => p.id === b.id);
  const troubles = (id) => problems.filter((p) => (p.target === id || p.target.startsWith(`${id}/`)) && !items.some((i) => i.target === p.target)).map((p) => p.message);
  const boards = project.boards.filter((b) => !isProposal(b)).toSorted((a, b) => place(a) - place(b)).map((b) => {
    // In the archive nothing is decided any more: the alternatives stay beside their screen.
    const own = items.filter((i) => i.board === b.id && (!i.official || archived.has(b.id)));
    return { id: b.id, name: b.name, group: "screens", archived: project.archived.has(b.id), ...story(b.id), frames: own.flatMap((i) => framesOf(i)), problems: troubles(b.id) };
  });
  // The principles are a page to read, with no frames. It is there from the first one on, also when they were all discarded.
  const wrong = problems.filter((p) => p.target.startsWith(PRINCIPLES)).map((p) => p.message);
  if (project.principles.length || wrong.length) boards.push({ id: PRINCIPLES, name: "Principles", group: "principles", frames: [], problems: wrong,
    principles: project.principles.map((p) => ({ id: p.id, target: p.target, name: p.name, text: p.text, where: p.where, from: p.from, replaces: p.replaces, situation: p.situation, decision: decisionOf(p.filed || project.approvals[p.target]), seen: seenOf(project, p), ...(p.filed ? { at: p.filed.at, why: p.filed.why || "", was: p.filed.approval ? "approved" : "draft", instead: p.filed.instead || "" } : {}) })) });
  boards.push({ id: "system/tokens", name: "Tokens", group: "foundations", frames: items.filter((i) => i.kind === "tokens" && !i.official).flatMap((i) => framesOf(i)), problems: problems.filter((p) => p.target === "system").map((p) => p.message) });
  const components = items.filter((i) => i.kind === "component");
  for (const c of components.filter((i) => !i.alternativeOf)) boards.push({ id: c.target, name: c.name, group: "components", frames: components.filter((i) => i === c || (i.alternativeOf === c.id && !i.official)).flatMap((i) => framesOf(i)), problems: [] });
  for (const p of proposals) {
    // Screens of several boards can be here: what is not of the proposal goes by its whole name.
    const idOf = (i) => (i.board === p.id ? i.id : i.target);
    const ids = (list) => list.flatMap((i) => placesOf(i, idOf(i)).map((p) => p.id));
    const now = new Set(p.rounds.flatMap((r) => r.current));
    const all = new Set(p.rounds.flatMap((r) => [...r.current, ...r.options.flatMap((o) => o.items)]));
    boards.push({ id: p.id, name: p.name, group: "proposals", archived: archived.has(p.id), ...story(p.id), choice: p.choice && { id: decisionOf(p.choice), round: p.choice.round, option: p.choice.option }, last: project.choices[p.id] && { id: decisionOf(project.choices[p.id]), round: project.choices[p.id].round, option: project.choices[p.id].option },
      rounds: p.rounds.map((r) => ({ done: Boolean(r.replaced?.size), current: ids(r.current), options: r.options.map((o, n) => ({ letter: letter(n), name: o.name, change: o.change, frames: ids(o.items) })) })),
      frames: [...all].flatMap((i) => framesOf(i, idOf(i)).map((f) => ({ ...f, current: now.has(i), replaces: i.official?.name || "" }))), problems: p.implicit ? [] : troubles(p.id) });
  }
  photos?.now(new Map([...screens, ...later]));
  const said = (c) => {
    const foreign = proposals.some((p) => p.id === c.place) && c.board !== c.place;
    // It belongs to the width where it was made; one from before, or of a width that is gone, to the first.
    const i = items.find((x) => x.target === c.target);
    const other = c.width && i?.widths.slice(1).some((w) => w.width === c.width) ? c.width : 0;
    // So does the theme.
    const theme = i?.themes.length > 1 && !c.whole ? c.theme || i.themes[0] : "";
    return { id: c.id, n: c.n, by: c.by || "user", target: c.target, board: c.place, frame: c.proposal && c.place.startsWith("~") ? "" : nameIn(foreign && c.screen ? c.target : c.screen, other, i && besides(i) && theme), ...(c.width ? { width: c.width } : {}), ...(theme ? { theme } : {}), anchor: c.anchor, at: c.at, text: c.text, steps: c.steps || [], ...(c.changed ? { changed: true } : {}), status: c.status, created: c.created, replies: c.replies, placed: c.placed || c.byScript, waitsFor: c.waitsFor, ...(c.whole ? { whole: true, round: c.round, option: c.option } : {}), ...(c.closed ? { closed: c.closed.by, pending: c.pending } : {}) };
  };
  return { name: path.basename(path.dirname(root)), lang: config.lang === "pt" ? "pt" : "en", root: path.resolve(root), files: base, groups: project.groups, widths: project.widths, ...(project.themes.length ? { themes: project.themes } : {}), boards, notes: [...told.keys()], comments: comments.toSorted((a, b) => (a.board === "system") - (b.board === "system")).map(said), changes: changes.map(said), numbers: project.numbers };
}

// "ahead" takes the photos before somebody asks: when the canvas opens, and after the agent makes or changes a screen.
export async function serve(root, { port = 0, onLeave, ahead = false } = {}) {
  const filesKey = newKey();
  const files = `/v/${filesKey}/`;
  const listeners = new Set();
  // The page and this program have to be of the same edition, so an update does not reach a canvas that is open.
  const own = edition();
  const app = new Map([...PAGE, "frame.js", "tokens.js"].map((name) => [name, fs.readFileSync(new URL(name, APP))]));
  let origin;
  const tell = (text) => { for (const res of listeners) res.write(text); };
  const photos = album(root, { edition: own, address: () => `${origin}/`, files, tell: (photo) => tell(`event: photo\ndata: ${JSON.stringify(photo)}\n\n`) });

  const send = (res, status, body, type = "text/plain; charset=utf-8", headers = {}) => res.writeHead(status, {
    "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "cross-origin-resource-policy": "same-origin", "referrer-policy": "no-referrer", "x-dns-prefetch-control": "off", ...headers,
  }).end(body);

  function screens(res, wanted, query) {
    // The theme comes before the path, so what a screen loads from its folder comes in the same theme.
    const theme = THEMES.find((t) => wanted.startsWith(`${t}/`)) || "";
    const asked = theme ? wanted.slice(theme.length + 1) : wanted;
    const free = { "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin" }; // Fonts and modules of a sandboxed page need it; the key is the lock.
    if ([".frame.js", ".tokens.js"].includes(asked)) return send(res, 200, app.get(asked.slice(1)), TYPES[".js"], free);
    const place = `${origin}${files}`;
    // Forms are allowed so that their "submit" event exists; form-action keeps them from going anywhere.
    const policy = `sandbox allow-scripts allow-forms; default-src 'none'; script-src ${place} 'unsafe-inline'; style-src ${place} 'unsafe-inline'; img-src ${place} data: blob:; font-src ${place} data:; media-src ${place} data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors ${origin}`;
    const asks = new URLSearchParams(query);
    if (asked === "system/.tokens.html") {
      const css = (id) => {
        const css = ["tokens", "tokens-b"].includes(id) && screenFile(root, `system/${id}.css`);
        return css ? fs.readFileSync(css, "utf8") : null;
      };
      const id = asks.get("of");
      if (css(id) === null) return send(res, 404, "Not found");
      const html = specimen({ css: css(id), official: id === "tokens" ? null : css("tokens") ?? "", file: `${id}.css`, lang: load(root).config.lang, script: `${files}.tokens.js` });
      return send(res, 200, screenHtml(html, 0, `${files}.frame.js`), TYPES[".html"], { "content-security-policy": policy });
    }
    const file = screenFile(root, asked);
    if (!file) return send(res, 404, "Not found");
    const ext = path.extname(file).toLowerCase();
    const css = (text) => (theme ? inTheme(text, theme) : text);
    if (ext === ".css") return send(res, 200, css(fixedHeight(fs.readFileSync(file, "utf8"))), TYPES[ext], free);
    if (ext !== ".html") return send(res, 200, fs.readFileSync(file), TYPES[ext], ext === ".svg" ? { ...free, "content-security-policy": policy } : free);
    const height = Number(asks.get("h"));
    return send(res, 200, screenHtml(fs.readFileSync(file, "utf8"), Number.isInteger(height) && height > 0 ? height : 0, `${files}.frame.js`, theme), TYPES[ext], { "content-security-policy": policy });
  }

  // An open page goes on when the canvas opens again, with another key for the files: it may show any of them.
  function page(req, res, asked) {
    if (asked === "who") return send(res, 200, JSON.stringify({ root: path.resolve(root), edition: own }), "application/json; charset=utf-8");
    if (asked === "project") {
      // Read from the disk every time. The page that already has this same answer does nothing with it.
      const text = together(() => JSON.stringify({ ...forPage(load(root), files, photos), edition: own }));
      const etag = `"${crypto.createHash("sha256").update(text).digest("hex").slice(0, 32)}"`;
      if (req.headers["if-none-match"] === etag) return send(res, 304, undefined, undefined, { etag });
      return send(res, 200, text, "application/json; charset=utf-8", { etag });
    }
    const [, photo, ext] = asked.match(/^photo\/(\w+)\.(webp|json)$/) || [];
    if (photo) {
      const data = photos.file(photo, ext);
      return data ? send(res, 200, data, ext === "webp" ? TYPES[".webp"] : "application/json; charset=utf-8", { "cache-control": "private, max-age=86400, immutable" }) : send(res, 404, "Not found");
    }
    if (asked === "events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", "cross-origin-resource-policy": "same-origin" });
      res.write("retry: 1000\n\n");
      listeners.add(res);
      return res.on("close", () => listeners.delete(res));
    }
    const name = asked || "index.html";
    if (!PAGE.includes(name)) return send(res, 404, "Not found");
    return send(res, 200, app.get(name), TYPES[path.extname(name)], {
      "content-security-policy": `default-src 'none'; script-src ${origin}; style-src ${origin}; img-src ${origin} data:; connect-src ${origin}; frame-src ${origin}/v/; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
      "cross-origin-opener-policy": "same-origin",
    });
  }

  async function write(req, res, asked) {
    const answer = (status, data) => send(res, status, JSON.stringify(data), "application/json; charset=utf-8");
    if (req.headers.origin !== origin) return send(res, 403, "Forbidden");
    if (!/^application\/json(;|$)/.test(req.headers["content-type"] || "")) return send(res, 415, "Send JSON");
    const text = await read(req);
    if (text === null) {
      res.on("finish", () => req.destroy());
      return send(res, 413, JSON.stringify({ error: "Too long." }), "application/json; charset=utf-8", { connection: "close" });
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch { /* the next line answers */ }
    if (data === null || typeof data !== "object" || Array.isArray(data)) return answer(400, { error: "Send a JSON object." });
    // The next canvas of this project, of another edition, takes the address of this one.
    if (asked === "leave") {
      if (!onLeave || data.root !== path.resolve(root)) return answer(409, { error: "This is the canvas of another project." });
      res.on("close", onLeave);
      return answer(200, {});
    }
    if (asked === "photos") return Array.isArray(data.names) && data.names.every((n) => typeof n === "string") ? answer(200, photos.want(data.names)) : answer(400, { error: "Send the names of the photos." });
    try {
      return answer(200, WRITES.get(asked)(root, data));
    } catch (error) {
      if (!(error instanceof MuzaError)) throw error;
      return answer(error.data.code === "stale" ? 409 : 400, { error: error.message, code: error.data.code });
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const [, key, asked, query = ""] = req.url.match(/^\/(?:v\/([^/?]*)\/)?([^?]*)(?:\?(.*))?$/) || [];
      const area = key !== undefined;
      const from = req.headers.origin;
      if (`http://${req.headers.host}` !== origin || (from !== undefined && from !== origin && !(area && from === "null"))) return send(res, 403, "Forbidden");
      if (asked === undefined || (area && !same(key, filesKey))) return send(res, 404, "Not found");
      if (req.method === "POST" && !area && (WRITES.has(asked) || ["leave", "photos"].includes(asked))) return await write(req, res, asked);
      if (req.method !== "GET") return send(res, 405, "Method not allowed", undefined, { allow: "GET" });
      return area ? screens(res, asked, query) : page(req, res, asked);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      return send(res, 500, error.message);
    }
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;

  // Many changes together are one notice, which comes at most a second after the first of them.
  let soon;
  let first = 0;
  let calm;
  const fill = () => {
    clearTimeout(calm);
    if (!ahead) return;
    calm = setTimeout(() => {
      try {
        together(() => forPage(load(root), files, photos));
        photos.fill();
      } catch { /* half written: the next change tries again */ }
    }, QUIET);
    calm.unref();
  };
  fill();
  const watcher = fs.watch(root, { recursive: true }, (_, name) => {
    if (name && (name.split(path.sep)[0] === ".cache" || name.endsWith(".tmp"))) return;
    fill();
    clearTimeout(soon);
    first ||= Date.now();
    soon = setTimeout(() => {
      first = 0;
      tell("event: change\ndata:\n\n");
    }, Math.max(0, Math.min(150, first + 1000 - Date.now())));
  });
  watcher.on("error", () => {}); // The page also asks again when it comes back to the front.

  const close = () => {
    clearTimeout(soon);
    clearTimeout(calm);
    watcher.close();
    return Promise.all([photos.close(), new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); })]);
  };
  return {
    url: `${origin}/`,
    address: server.address().address,
    close,
  };
}

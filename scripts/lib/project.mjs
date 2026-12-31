// The whole of .muza/ in memory: what exists, what is wrong and the situation of each item.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { memo, once, together } from "./memo.mjs";
import { MuzaError, inside, readJson } from "./store.mjs";
import { letter, listedNames, placeOf, readProposals } from "./proposals.mjs";
import { isPrinciple, PRINCIPLES, readPrinciples } from "./principles.mjs";
import { inOrder, THEMES, wrongThemes } from "./themes.mjs";
import { BIGGEST, changedTokens, changesWithWidth, cssOf, hasAnchor, namesByScript, scan, tokenValues, usedTokens } from "./scan.mjs";

const ID = /^[a-z0-9][a-z0-9-]*$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isText = (v) => typeof v === "string" && v.trim() !== "";
const DECISIONS = ["app", "design"]; // What changes for a difference of the audit: the app or the design.
const isSize = (v) => Number.isInteger(v) && v > 0;
const isDate = (v) => isText(v) && !Number.isNaN(Date.parse(v));
const isPoint = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && n >= 0 && n <= 1);
// What the user did in the prototype before a comment: names of elements, never what was typed.
export const MOST_STEPS = 20;
const isLine = (v, most) => typeof v === "string" && v.length <= most && !/[\p{Cc}\u2028\u2029]/u.test(v);
export const isSteps = (v) => Array.isArray(v) && v.length <= MOST_STEPS && v.every((s) => isObject(s) && ["click", "fill"].includes(s.kind) && isLine(s.name, 200)
  && isLine(s.label, 60) && Number.isInteger(s.times) && s.times > 0);
const folders = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => !n.startsWith(".") && fs.statSync(path.join(dir, n), { throwIfNoEntry: false })?.isDirectory()).sort() : []);

// A folder with no page, and with nothing that a board or a component has, only holds files for the others.
const OWN = ["board.json", "item.json", "comments.json", "audit.json"];
const isShared = (dir) => !fs.readdirSync(dir).some((f) => OWN.includes(f)) && !fs.readdirSync(dir, { recursive: true }).some((f) => /\.html?$/i.test(f));

// The same name and the same expectation in two screens of a board is one difference, and one decision of the user.
export const sameDifference = (a, b) => isText(a.title) && a.title === b.title && a.expected === b.expected;

// The widths of the project: every screen, and every component that changes with the width, is shown in all of them.
export const WIDTHS = [{ name: "Desktop", width: 1440 }, { name: "Mobile", width: 390 }];
const LARGE = 1080; // How wide the page of a component is, in the largest width of the project.
export function wrongWidths(list) {
  if (!Array.isArray(list) || !list.length || list.length > 6) return '"widths" is a list with one to six widths, as in [{ "name": "Mobile", "width": 390 }]';
  if (!list.every((w) => isObject(w) && isText(w.name) && isLine(w.name, 30) && isSize(w.width) && w.width >= 200 && w.width <= 5000)) return 'each one of "widths" has a "name" of one line, up to 30 characters, and a "width" from 200 to 5000 pixels';
  if (new Set(list.map((w) => plain(w.name))).size < list.length || new Set(list.map((w) => w.width)).size < list.length) return '"widths" has the same name or the same width twice';
  return "";
}
const plain = (name) => name.trim().toLowerCase();
// What is written on a screen or a component wins; an alternative that says nothing is shown as what it replaces.
export const shapeOf = (i) => {
  const own = i.entry || i.meta || {};
  const other = i.official?.entry || i.official?.meta;
  if (!other) return own;
  if (i.kind === "screen" && other.width === undefined && own.width !== undefined) return other;
  return own.width === undefined && own.widths === undefined ? other : own;
};
function shownIn(i, all, add) {
  const own = i.entry || i.meta || {};
  const shape = shapeOf(i);
  if (i.kind === "screen" && shape.width !== undefined) return { widths: [{ name: all.find((w) => w.width === shape.width)?.name || "", width: shape.width }], only: [], region: false };
  if (i.kind === "screen" && own.width !== undefined) add("bad_widths", i.target, `${i.target} is an alternative of a screen that is shown in every width: leave its "width" out.`);
  // The page of a component, or of the tokens, is never wider than LARGE: the widths above it are one, with the name of the widest.
  const shownAs = (l) => (i.kind === "screen" ? l : l.filter((w, n) => n === 0 || w.width < LARGE).map((w) => ({ name: w.name, width: Math.min(w.width, LARGE) })));
  const list = shownAs(all);
  const { widths } = shape;
  const known = Array.isArray(widths) && widths.length > 0 && widths.every((n) => isText(n) && all.some((w) => plain(w.name) === plain(n)));
  if (own.widths !== undefined && !known && !(i.kind === "component" && typeof own.widths === "boolean")) add("bad_widths", i.target, `"widths" of ${i.target} is a list with the names of widths of the project (${all.map((w) => w.name).join(", ")})${i.kind === "component" ? ", true for all of them or false for one" : ""}.`);
  if (known) {
    const chosen = shownAs(all.filter((w) => widths.some((x) => plain(x) === plain(w.name))));
    return { widths: chosen, only: chosen.length < list.length ? chosen.map((w) => w.name) : [], region: i.kind === "screen" || list.length > 1 };
  }
  if (i.kind === "screen") return { widths: list, only: [], region: true };
  if (widths === false) return { widths: [{ name: "", width: LARGE }], only: [], region: false };
  if (list.length === 1) return { widths: [{ name: "", width: list[0].width }], only: [], region: false };
  // The user sees it in every width. When nothing in its own CSS changes between them, the canvas says it.
  const same = i.kind === "component" && widths !== true && !changesWithWidth(cssOf(i.scan.files.filter((f) => isOwn(i, f))), list.at(-1).width, list[0].width);
  return { widths: list, only: [], region: true, same };
}

export const load = (root) => together(() => read(root));
function read(root) {
  const problems = [];
  const add = (code, target, message, level = "error") => problems.push({ level, code, target, message });
  const json = (rel, fallback, target) => {
    const file = path.join(root, rel);
    if (!inside(root, file)) {
      add("outside", target, `${rel} is a link to a place outside .muza/.`);
      return fallback;
    }
    try {
      const data = readJson(file, null);
      if (data === null) return fallback;
      if (isObject(data)) return data;
      add("bad_json", target, `${rel} must be a JSON object.`);
    } catch (error) {
      if (!(error instanceof MuzaError)) throw error;
      add("bad_json", target, error.message);
    }
    return fallback;
  };

  const config = json("config.json", {}, "config");
  const refused = config.widths === undefined ? "" : wrongWidths(config.widths);
  if (refused) add("bad_config", "config", `config.json: ${refused}.`);
  const widths = (config.widths === undefined || refused ? WIDTHS : config.widths).map((w) => ({ name: w.name.trim(), width: w.width })).toSorted((a, b) => b.width - a.width);
  const unknown = config.themes === undefined ? "" : wrongThemes(config.themes);
  if (unknown) add("bad_config", "config", `config.json: ${unknown}.`);
  const themes = config.themes === undefined || unknown ? [] : inOrder(config.themes);
  const approvals = json("approvals.json", {}, "approvals");
  for (const [target, a] of Object.entries(approvals)) {
    if (isObject(a) && isText(a.hash) && isDate(a.at) && (isText(a.said) || a.by === "page") && [a.uses, a.shared].every((v) => v === undefined || (isObject(v) && Object.values(v).every(isText))) && (a.themes === undefined || !wrongThemes(a.themes))) continue;
    add("bad_approval", "approvals", `The approval of ${target} in approvals.json is not complete. Approvals are written by the canvas and by "muza approve", never by hand.`);
    delete approvals[target];
  }
  const choices = json("choices.json", {}, "choices");
  for (const [id, c] of Object.entries(choices)) {
    const names = (v) => v === undefined || (isObject(v) && Object.values(v).every(isText));
    if (isObject(c) && [c.round, c.option].every((n) => Number.isInteger(n) && n >= 0) && isSize(c.rounds) && isDate(c.at) && (isText(c.said) || c.by === "page") && names(c.replaced) && names(c.before)
      && (c.past === undefined || (Array.isArray(c.past) && c.past.every((d) => isObject(d) && Number.isInteger(d.round) && isSize(d.rounds) && isObject(d.replaced) && names(d.replaced) && names(d.before))))) continue;
    add("bad_choice", "choices", `The choice in ${id} in choices.json is not complete. Choices are written by the canvas and by "muza approve", never by hand.`);
    delete choices[id];
  }
  // What the user archived on the canvas or in the chat. "archive" of config.json, written by hand, holds too.
  const filed = json("archive.json", {}, "archive");
  for (const [id, f] of Object.entries(filed)) {
    if (isObject(f) && isText(f.id) && isDate(f.at) && (isText(f.said) || f.by === "page") && (f.why === undefined || isText(f.why)) && (f.options === undefined || (Array.isArray(f.options) && f.options.every(isText)))) continue;
    add("bad_archive", "archive", `What archive.json says of ${id} is not complete. It is written by the canvas and by "muza approve --archive", never by hand.`);
    delete filed[id];
  }
  const items = [];
  const comments = [];
  const changes = []; // What the agent said that changed. They are not requests: nothing that counts comments sees them.
  const boards = [];
  const item = (data) => {
    const s = scan(root, data.file);
    for (const p of s.problems) add(p.code, data.target, p.message);
    items.push({ ...data, root, scan: s });
  };
  const targetOf = (c, board) => (c.screen ? `${board}/${c.screen}` : c.option === undefined ? board : `${board}/${c.round + 1}${letter(c.option)}`);
  const conversation = (dir, board) => {
    const data = json(`${dir}/comments.json`, { comments: [] }, board);
    if (!Array.isArray(data.comments)) return add("bad_json", board, `${dir}/comments.json has no "comments" list.`);
    data.comments.forEach((c, index) => {
      // What the user deleted leaves only its place, so that the others keep their numbers.
      if (isObject(c) && c.deleted === true && isText(c.id) && (c.screen === undefined || isText(c.screen))) return comments.push({ ...c, screen: c.screen || "", board, target: targetOf(c, board) });
      // A comment on the whole has no point: of a screen, of an option of a round, or of the board itself.
      const place = isObject(c) && (c.whole === true ? (c.screen === undefined || isText(c.screen)) && (c.option === undefined ? c.round === undefined : [c.round, c.option].every((n) => Number.isInteger(n) && n >= 0)) : isText(c.screen) && typeof c.anchor === "string" && isPoint(c.at));
      const right = place && [c.id, c.text].every(isText) && (c.steps === undefined || isSteps(c.steps)) && ["open", "resolved"].includes(c.status) && isDate(c.created) && [undefined, "agent"].includes(c.by) && (c.changed === undefined || (c.changed === true && c.by === "agent" && !c.whole)) && (c.width === undefined || isSize(c.width)) && (c.theme === undefined || THEMES.includes(c.theme))
        && (c.replies === undefined || (Array.isArray(c.replies) && c.replies.every((r) => isObject(r) && ["user", "agent"].includes(r.by) && isText(r.text) && isDate(r.at))));
      if (right) (c.changed ? changes : comments).push({ ...c, ...(c.whole ? { screen: c.screen || "", anchor: "", at: [0, 0] } : {}), replies: c.replies || [], board, target: targetOf(c, board) });
      else add("bad_comment", board, `Comment ${index + 1} of ${dir}/comments.json is not complete. Comments are written by the canvas and by "muza comment", never by hand.`);
    });
  };
  const behavior = (list, target) => {
    if (list === undefined) return [];
    const right = Array.isArray(list) ? list.filter((n) => isObject(n) && [n.title, n.trigger, n.effect].every(isText) && [n.anchor, n.duration, n.curve].every((v) => v === undefined || typeof v === "string")) : [];
    if (!Array.isArray(list) || right.length < list.length) add("bad_note", target, `Each note of ${target} needs "title", "trigger" and "effect"; "anchor", "duration" and "curve" are texts too.`);
    return right;
  };

  // Design System
  const system = path.join(root, "system");
  for (const id of ["tokens", "tokens-b"]) {
    const file = path.join(system, `${id}.css`);
    if (id === "tokens" || fs.existsSync(file)) item({ target: `system/${id}`, board: "system", id, name: "Tokens", kind: "tokens", file, dir: system, alternativeOf: id === "tokens" ? "" : "tokens" });
  }
  const components = folders(system).filter((id) => !isShared(path.join(system, id)));
  for (const id of components) {
    const target = `system/${id}`;
    const dir = path.join(system, id);
    if (!ID.test(id) || ["tokens", "tokens-b", "principles"].includes(id)) {
      add("bad_component", target, `"${id}" cannot be the name of a component: use lowercase letters, numbers and hyphens.`);
      continue;
    }
    const meta = json(`system/${id}/item.json`, null, target);
    if (!meta || !isText(meta.name)) add("bad_component", target, `system/${id}/item.json needs a "name".`);
    const alternativeOf = meta?.alternativeOf || "";
    if (alternativeOf && (!components.includes(alternativeOf) || alternativeOf === id)) add("bad_component", target, `${target} is an alternative of "${alternativeOf}", which does not exist.`);
    const place = meta?.implemented;
    if (place !== undefined && !(isObject(place) && Object.keys(place).length && Object.entries(place).every(([k, v]) => ["path", "class", "component"].includes(k) && isText(v)))) add("bad_component", target, `system/${id}/item.json: "implemented" is an object with "path", "class" or "component".`);
    // What it is for, for "muza brief": a word about the component, and not a part of what was approved.
    if (meta?.purpose !== undefined && !(isText(meta.purpose) && isLine(meta.purpose, 200))) add("bad_component", target, `system/${id}/item.json: "purpose" says in one line, up to 200 characters, what the component is for.`);
    item({ target, board: "system", id, name: meta?.name || id, kind: "component", file: path.join(dir, "index.html"), dir, alternativeOf, meta: meta || {}, notes: behavior(meta?.notes, target) });
  }
  for (const i of items) if (i.alternativeOf && i.kind === "component" && items.find((o) => o.kind === "component" && o.id === i.alternativeOf)?.alternativeOf !== "") add("bad_component", i.target, `${i.target} is an alternative of "${i.alternativeOf}", which is not an official component.`);
  conversation("system", "system");
  const principles = readPrinciples({ json, approvals, filed, add });

  // Boards
  for (const id of folders(path.join(root, "boards"))) {
    const dir = path.join(root, "boards", id);
    if (isShared(dir)) continue;
    if (!ID.test(id) || id === "system") {
      add("bad_board", id, `"${id}" cannot be the name of a board: use lowercase letters, numbers and hyphens ("system" is taken).`);
      continue;
    }
    const before = problems.length;
    const meta = json(`boards/${id}/board.json`, null, id);
    if (!meta) {
      if (problems.length === before) add("bad_board", id, `boards/${id}/board.json does not exist. Only a folder with no HTML can do without it.`);
      boards.push({ id, name: id, dir, broken: true });
      continue;
    }
    if (!isText(meta.name)) add("bad_board", id, `boards/${id}/board.json needs a "name".`);
    if (!Array.isArray(meta.screens) && !(meta.screens === undefined && meta.rounds !== undefined)) add("bad_board", id, `boards/${id}/board.json needs a "screens" list.`);
    boards.push({ id, name: meta.name || id, dir, rounds: meta.rounds });
    const listed = Array.isArray(meta.screens) ? meta.screens : [];
    const seen = new Set();
    for (const s of listed) {
      const target = `${id}/${s?.id}`;
      const wrong = !isObject(s) || typeof s.id !== "string" || !ID.test(s.id) ? 'each screen needs an "id" with lowercase letters, numbers and hyphens'
        : seen.has(s.id) ? `the screen "${s.id}" appears twice`
        : !isText(s.name) ? `the screen "${s.id}" needs a "name"`
        : (s.width !== undefined && !isSize(s.width)) || (s.height !== undefined && s.height !== "window" && !isSize(s.height)) ? `the "width" and the "height" of the screen "${s.id}" are in pixels, and both are optional ("height" can also be "window")`
        : s.width !== undefined && s.widths !== undefined ? `the screen "${s.id}" has "width" and "widths": use only one`
        : s.file !== undefined && (typeof s.file !== "string" || path.basename(s.file) !== s.file || !s.file.endsWith(".html")) ? `the "file" of "${s.id}" must be an .html of this folder`
        : s.alternativeOf && !listed.some((o) => o?.id === s.alternativeOf && !o.alternativeOf) ? `"${s.id}" is an alternative of "${s.alternativeOf}", which is not an official screen of the board`
        : "";
      if (wrong) {
        add("bad_board", target, `boards/${id}/board.json: ${wrong}.`);
        continue;
      }
      seen.add(s.id);
      item({ target, board: id, id: s.id, name: s.name, kind: "screen", file: path.join(dir, s.file || `${s.id}.html`), dir, alternativeOf: s.alternativeOf || "", entry: s, notes: behavior(s.notes, target) });
    }
    conversation(`boards/${id}`, id);

    const { audits = [] } = json(`boards/${id}/audit.json`, {}, id);
    for (const a of Array.isArray(audits) ? audits : [null]) {
      const wrong = !isObject(a) || !Array.isArray(a.differences) ? 'each audit needs "screen", "at" and a "differences" list'
        : !seen.has(a.screen) ? `the screen "${a.screen}" is not in the board`
        : !isDate(a.at) ? `the audit of "${a.screen}" needs a date in "at"`
        : a.differences.some((d) => !isObject(d) || !isText(d.expected) || !isText(d.found)) ? `each difference of "${a.screen}" needs "expected" and "found"`
        : a.differences.some((d) => [d.title, d.anchor].some((v) => v !== undefined && typeof v !== "string") || (d.width !== undefined && !isSize(d.width)) || (d.theme !== undefined && !THEMES.includes(d.theme)) || (d.decision !== undefined && !DECISIONS.includes(d.decision))) ? `in a difference of "${a.screen}", "title" and "anchor" are texts, "width" is in pixels, "theme" is "light" or "dark" and "decision", written by the user in the canvas, is "app" or "design"`
        : "";
      if (wrong) add("bad_audit", id, `boards/${id}/audit.json: ${wrong}.`);
      else items.find((i) => i.target === `${id}/${a.screen}`).audit = { at: a.at, app: a.app || "", conforms: a.differences.length === 0, differences: a.differences };
    }
    const audited = items.filter((i) => i.board === id && i.audit);
    const also = (i, d) => audited.filter((o) => o !== i && o.audit.differences.some((x) => sameDifference(d, x)));
    const told = audited.map((i, n) => i.audit.differences.map((d) => ({ ...d, also: also(i, d).map((o) => o.id), repeats: also(i, d).some((o) => audited.indexOf(o) < n) })));
    audited.forEach((i, n) => { i.audit.differences = told[n]; });
  }

  // How the canvas arranges the boards. A board that is named wrong here is still shown, out of the groups.
  const wrong = (message) => add("bad_group", "config", `config.json: ${message}.`);
  const known = (id, where) => boards.some((b) => b.id === id) || wrong(`${where} has ${JSON.stringify(id)}, which is not a board`);
  const groups = [];
  const placed = new Map();
  if (config.groups !== undefined && !Array.isArray(config.groups)) wrong('"groups" is a list');
  for (const g of Array.isArray(config.groups) ? config.groups : []) {
    if (!isObject(g) || !isText(g.name) || !isLine(g.name, 60) || !Array.isArray(g.boards)) {
      wrong('each group needs a "name" of one line, up to 60 characters, and a "boards" list');
      continue;
    }
    const name = g.name.trim();
    if (groups.some((o) => o.name === name)) {
      wrong(`the group "${name}" appears twice`);
      continue;
    }
    const own = [];
    for (const id of g.boards) {
      if (known(id, `the group "${name}"`) !== true) continue;
      if (boards.find((b) => b.id === id).rounds !== undefined) {
        wrong(`the group "${name}" has "${id}", which is a proposal: proposals have their own section`);
        continue;
      }
      if (placed.has(id)) wrong(placed.get(id) === name ? `the group "${name}" has the board "${id}" twice` : `the board "${id}" is in two groups, "${placed.get(id)}" and "${name}"`);
      else own.push(id);
      if (!placed.has(id)) placed.set(id, name);
    }
    groups.push({ name, boards: own });
  }
  if (config.archive !== undefined && !Array.isArray(config.archive)) wrong('"archive" is a list of boards');
  const archived = new Set((Array.isArray(config.archive) ? config.archive : []).filter((id) => known(id, '"archive"') === true));
  for (const id of Object.keys(filed)) if (boards.some((b) => b.id === id)) archived.add(id);

  for (const i of items) {
    i.hash = fingerprint(i);
    i.uses = usesOf(i, items);
  }
  followRenamed({ root, items, approvals });
  for (const i of items) {
    const a = approvals[i.target];
    // An approval of 0.8.0 only has the files of boards/, in "shared", and one from before has none.
    const then = a?.uses || a?.shared;
    i.sharedChanged = !then ? [] : [...new Set([...Object.keys(then), ...Object.keys(i.uses)])].filter((f) => (a.uses || f.startsWith("boards/")) && then[f] !== i.uses[f]);
    // The page of the tokens shows the values of every theme, so it has none of its own.
    i.themes = i.kind === "tokens" ? [] : themes;
    // An approval from before the project said its themes was of the first one.
    i.newThemes = a ? i.themes.filter((t) => !(a.themes || i.themes.slice(0, 1)).includes(t)) : [];
    i.situation = !a ? "draft" : a.hash === i.hash && !i.sharedChanged.length && !i.newThemes.length ? "approved" : "changed";
  }
  for (const i of items) i.official = i.alternativeOf ? items.find((o) => o.board === i.board && o.kind === i.kind && o.id === i.alternativeOf && !o.alternativeOf) || null : null;
  for (const i of items) Object.assign(i, shownIn(i, widths, add));
  const listed = listedNames(boards);
  // A change with no board of its own is archived with the alternatives it had: a new one opens it again.
  for (const [id, f] of Object.entries(filed)) {
    const own = id.startsWith("~") ? items.filter((i) => i.official && `~${i.official.target}` === id && !listed.has(i.target)) : [];
    if (own.length && own.every((i) => f.options?.includes(i.target))) archived.add(id);
  }
  // The number a person sees. The canvas shows the Design System one item at a time, with its alternatives.
  const proposals = readProposals({ boards, items, choices, archived, add });
  const counts = {};
  const named = new Map(items.map((i) => [i.target, i]));
  for (const c of [...comments, ...changes]) {
    const own = named.get(c.target);
    const shown = isPrinciple(c.target) ? PRINCIPLES : own && c.proposal && proposals.some((p) => p.id === `~${own.target}`) ? `~${own.target}` : own ? placeOf({ proposals, archived }, own) : c.board === "system" ? `system/${c.screen}` : c.board;
    c.place = shown;
    if (!c.changed) c.n = counts[shown] = (counts[shown] || 0) + 1;
  }
  const deleted = comments.filter((c) => c.deleted).map((c) => c.id);
  comments.splice(0, comments.length, ...comments.filter((c) => !c.deleted));
  for (const c of [...comments, ...changes]) {
    const i = named.get(c.target);
    c.placed = c.whole ? Boolean(i) || !c.screen || principles.some((p) => p.target === c.target) : Boolean(i) && (i.kind === "tokens" ? !c.anchor || tokenValues(i.scan.css).has(c.anchor) : hasAnchor(i.scan, c.anchor));
    c.byScript = Boolean(i) && !c.placed && i.kind !== "tokens" && namesByScript(i.scan);
    c.waitsFor = (c.replies.at(-1)?.by ?? c.by) === "agent" ? "user" : "agent";
    // A decision closed it before the agent answered: the agent still has to take it into account.
    c.pending = c.status === "resolved" && Boolean(c.closed) && c.waitsFor === "agent";
  }
  return { root, config, widths, themes, approvals, choices, filed, boards, proposals, groups, archived, items, principles, comments, changes, deleted, numbers: counts, problems };
}

// The files that an item uses outside its own folder and that are not approved apart, as the tokens and the
// components are. They are part of what was approved.
const isOwn = (i, f) => path.dirname(f) === i.dir || f.startsWith(i.dir + path.sep);
const textOf = (f) => fs.readFileSync(f).toString("latin1").replace(/\r\n/g, "\n");
const textHash = memo((f) => crypto.createHash("sha256").update(textOf(f)).digest("hex").slice(0, 16));
// For what the page compares with what it already has. Nothing of it is written in a file.
const contentHash = memo((f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"));
export const contentOf = (f) => contentHash(f, [f], f);
function usesOf(i, items) {
  const apart = (f) => once(items, f, () => items.some((o) => (o.kind === "tokens" ? f === o.file : o.kind === "component" && isOwn(o, f))));
  const files = i.kind === "tokens" ? [] : i.scan.files.filter((f) => !isOwn(i, f) && !apart(f));
  return Object.fromEntries(files.sort().map((f) => [path.relative(i.root, f).split(path.sep).join("/"), textHash(f, [f], f)]));
}
// A folder with another name and the same drawing is still what the user approved. In doubt it is a draft.
function followRenamed({ root, items, approvals }) {
  const [top, last] = [(t) => t.split("/")[0], (t) => t.split("/")[1]];
  const gone = Object.keys(approvals).filter((t) => t.includes("/") && !isPrinciple(t) && !items.some((i) => i.target === t)
    && !fs.existsSync(top(t) === "system" ? path.join(root, "system", last(t)) : path.join(root, "boards", top(t))));
  const fits = (t, i) => approvals[t].hash === i.hash && (i.kind === "screen" ? top(t) !== "system" && last(t) === i.id : top(t) === "system");
  const fresh = items.filter((i) => !approvals[i.target] && !i.alternativeOf && i.kind !== "tokens" && i.scan.files.length);
  const pairs = gone.flatMap((t) => fresh.filter((i) => fits(t, i)).map((i) => [t, i]));
  for (const [t, i] of pairs) {
    if (pairs.filter(([a, b]) => a === t || b === i).length > 1) continue;
    approvals[i.target] = approvals[t];
    delete approvals[t];
  }
}

// What the approval covers: the files of the item in its own folder and how it is shown, and the shared ones
// above. The Design System a screen uses is approved apart. Where a component was implemented is only information.
function fingerprint(i) {
  const files = i.kind === "component" ? fs.readdirSync(i.dir, { recursive: true }).map((f) => path.join(i.dir, f)).filter((f) => !path.relative(i.dir, f).split(path.sep).some((n) => n.startsWith(".")) && inside(i.root, f) && path.basename(f) !== "item.json" && fs.statSync(f, { throwIfNoEntry: false })?.isFile() && fs.statSync(f).size <= BIGGEST)
    : i.scan.files.filter((f) => i.kind === "tokens" ? f === i.file : isOwn(i, f));
  const { id, name, file, alternativeOf, implemented, purpose, ...shown } = i.entry || i.meta || {};
  if (i.kind === "component") delete shown.widths; // It corrects what the canvas found out by itself.
  const entry = JSON.stringify(Object.entries(shown).sort(([a], [b]) => (a < b ? -1 : 1)));
  files.sort();
  return hashOf(JSON.stringify([i.file, i.dir, entry, files]), files, i, files, entry);
}
const hashOf = memo((i, files, entry) => {
  const hash = crypto.createHash("sha256");
  for (const f of files) {
    const text = textOf(f);
    // The main file has the same name before and after an alternative takes its place.
    hash.update(`${f === i.file ? "main" : path.relative(i.dir, f).split(path.sep).join("/")}\0${text.length}\0${text}\0`);
  }
  hash.update(entry);
  return hash.digest("hex").slice(0, 16);
});

// What someone sees when they look at an item, the Design System it uses and what it replaces included.
// The page sends it back to approve.
export function seen(i) {
  const hash = crypto.createHash("sha256").update(i.hash);
  for (const f of i.scan.files) hash.update(`${f}\0${contentOf(f)}\0`);
  hash.update(i.widths.map((w) => w.width).join());
  if (i.themes.length) hash.update(i.themes.join());
  if (i.official) hash.update(`${i.official.target}\0${i.official.hash}\0${i.official.widths.map((w) => w.width).join()}`);
  return hash.digest("hex").slice(0, 16);
}
// The folders of the Design System that a screen loads something from.
const partsOf = ({ root, items }, i) => once(items, `parts ${i.target}`, () => {
  const system = path.join(root, "system") + path.sep;
  return new Set(i.scan.files.filter((f) => f.startsWith(system) && f.indexOf(path.sep, system.length) !== -1).map((f) => f.slice(0, f.indexOf(path.sep, system.length))));
});
// The components a screen uses.
export const uses = (project, screen) => project.items.filter((i) => i.kind === "component" && partsOf(project, screen).has(i.dir)).map((i) => i.target);

// The screens that a change in this item of the Design System reaches. The ones in the archive wait for nobody.
export function affects(project, target) {
  const { root, items, archived, proposals } = project;
  const i = items.find((x) => x.target === target);
  const screens = once(items, "screens", () => items.filter((x) => x.kind === "screen" && !archived.has(x.board) && !proposals.some((p) => p.id === x.board)));
  if (i.kind === "tokens") {
    const official = items.find((x) => x.target === "system/tokens");
    if (i === official) return screens.filter((s) => s.scan.files.includes(official.file)).map((s) => s.target);
    if (!official.scan.files.length || !i.scan.files.length) return [];
    const changed = changedTokens(fs.readFileSync(official.file, "utf8"), fs.readFileSync(i.file, "utf8"));
    // The token file itself uses tokens: only what the screen uses outside it counts.
    return screens.filter((s) => {
      const own = s.scan.files.filter((f) => f !== official.file);
      return own.some((f) => once(items, `${target}\0${f}`, () => [...usedTokens(scanAlone(root, f))].some((name) => changed.has(name))));
    }).map((s) => s.target);
  }
  const dir = path.join(root, "system", i.alternativeOf || i.id);
  return screens.filter((s) => partsOf(project, s).has(dir)).map((s) => s.target);
}
// The notes that hold for a screen. A behavior is noted once, on the main size: the other sizes that have its element show it too.
export function notesOf({ items }, i) {
  if (i.kind !== "screen") return i.notes || [];
  const key = (n) => `${n.anchor || ""}\0${n.title}`;
  const out = [...i.notes];
  const there = new Set(out.map(key));
  // Only the screens with notes of their own have something to give.
  const others = once(items, `notes ${i.board}`, () => items.filter((x) => x.kind === "screen" && x.board === i.board && !x.alternativeOf && x.notes.length));
  for (const o of others) {
    if (o === i) continue;
    for (const n of o.notes) {
      if (there.has(key(n)) || !(n.anchor ? hasAnchor(i.scan, n.anchor) : o.file === i.file)) continue;
      there.add(key(n));
      out.push(n);
    }
  }
  return out;
}
function scanAlone(root, file) {
  const official = path.join(root, "system", "tokens.css");
  const s = scan(root, file);
  if (!s.files.includes(official)) return s;
  // scan() joins the text of every file; take the one of the tokens out.
  const tokens = scan(root, official);
  return { ...s, css: s.css.replace(tokens.css, "") };
}

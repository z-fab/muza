// What an approval put aside when an alternative took the place of the official item, so that the user can undo it.
// The copy is in .cache/undo/<id>/: undo.json says what there was and what the approval left. Undoing only happens
// while everything is still as the approval left it, and that is looked at before anything moves.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail, inside, readJson, relink, remove, writeFile, writeJson } from "./store.mjs";

const missing = () => fail("There is no copy here of what this approval replaced, so Muza cannot undo it by itself.", { code: "undo_missing" });
// The id comes from a record in the repository and becomes part of a path: only one that Muza wrote is good.
const folder = (root, id) => path.join(root, ".cache", "undo", /^[0-9a-f]{12}$/.test(id) ? id : missing());
// A link is kept as a link: what it points to can be outside the project, and is never read.
const kindOf = (file) => { const s = fs.lstatSync(file, { throwIfNoEntry: false }); return !s ? "" : s.isSymbolicLink() ? "link" : s.isFile() ? "file" : "other"; };
const listOf = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => ["file", "link"].includes(kindOf(f))).sort() : []);
const hashOf = (content) => crypto.createHash("sha256").update(content).digest("hex");
// Null is for nothing there. A folder in that place is something else.
const markOf = (file) => ({ "": () => null, file: () => hashOf(fs.readFileSync(file)), link: () => `link ${fs.readlinkSync(file)}`, other: () => "not a file" })[kindOf(file)]();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const boardFile = (root, id) => path.join(root, "boards", id, "board.json");
const talkFile = (root, board) => path.join(root, ...(board === "system" ? ["system"] : ["boards", board]), "comments.json");
const screensOf = (root, board) => readJson(boardFile(root, board), {}).screens || [];
// The screens of a board that show a file. The Design System is used by new screens all the time, and is approved apart.
// But when the file would no longer exist, they count too.
const places = new WeakMap(); // For one reading of the project.
const realOf = (items, file) => {
  if (!places.has(items)) places.set(items, new Map());
  const known = places.get(items);
  if (!known.has(file)) known.set(file, fs.existsSync(file) ? fs.realpathSync(file) : file);
  return known.get(file);
};
const usersOf = (root, items, rel, leaves) => {
  if (!leaves && !rel.startsWith(`boards${path.sep}`)) return [];
  const file = path.join(root, rel);
  const real = realOf(items, file);
  return items.filter((i) => i.scan.files.some((f) => f === file || realOf(items, f) === real)).map((i) => i.target).sort();
};
// A record that was cut or changed by a disk or by hand is not used.
const sumOf = ({ sum, ...data }) => hashOf(JSON.stringify(data));

// Before the approval. "items" are the alternatives that will take the place of their official items.
export function keep(root, id, items, comments) {
  const rel = (file) => path.relative(root, file);
  const dirs = items.filter((i) => i.kind === "component").flatMap((i) => [i.official.dir, i.dir]);
  const files = [...new Set([...dirs.flatMap(listOf), ...items.filter((i) => i.kind !== "component").flatMap((i) => [i.official.file, i.file])])];
  const place = folder(root, id);
  if (!inside(root, place)) fail("Refusing to write outside .muza/: .muza/.cache is a link to another place.");
  const data = {
    targets: items.map((i) => i.official.target), dirs: dirs.map(rel), files: [], screens: [], audits: [],
    comments: comments.filter((c) => items.some((i) => i.target === c.target)).map((c) => ({ id: c.id, board: c.board, screen: c.screen, official: items.find((i) => i.target === c.target).official.id })),
  };
  files.forEach((file, n) => {
    if (kindOf(file) === "link") return data.files.push({ file: rel(file), link: fs.readlinkSync(file), before: markOf(file) });
    const content = fs.readFileSync(file);
    writeFile(root, path.join(place, String(n)), content);
    return data.files.push({ file: rel(file), copy: String(n), before: hashOf(content) });
  });
  for (const i of items.filter((x) => x.kind === "screen")) {
    const screens = screensOf(root, i.board);
    data.screens.push({ board: i.board, official: i.official.id, before: screens.find((s) => s.id === i.official.id), alternative: i.entry, index: screens.findIndex((s) => s.id === i.id) });
    const { audits } = readJson(path.join(i.dir, "audit.json"), {});
    if (Array.isArray(audits)) audits.forEach((report, index) => { if (report?.screen === i.id) data.audits.push({ board: i.board, report, index }); });
  }
  return data;
}
// After it. "copies" are the previous versions that the proposal keeps showing: their screens and their files.
export function seal(root, id, data, items, copies = { board: "", screens: [], files: [] }) {
  const rel = (file) => path.relative(root, file);
  const known = new Set(data.files.map((f) => f.file));
  for (const file of data.dirs.flatMap((d) => listOf(path.join(root, d))).map(rel)) if (!known.has(file)) data.files.push({ file, copy: null });
  for (const f of data.files) Object.assign(f, { after: markOf(path.join(root, f.file)), users: usersOf(root, items, f.file, f.copy === null) });
  for (const s of data.screens) s.after = screensOf(root, s.board).find((x) => x.id === s.official);
  const shown = copies.board ? screensOf(root, copies.board).filter((s) => copies.screens.includes(s.id)) : [];
  const record = { ...data, copies: { board: copies.board, listed: Boolean(copies.listed), screens: shown, files: copies.files.map((f) => ({ file: rel(f), after: markOf(f) })) } };
  writeJson(root, path.join(folder(root, id), "undo.json"), { ...record, sum: sumOf(JSON.parse(JSON.stringify(record))) });
}

// The record may have come with a cloned project: every path in it has to be one that this approval would write.
const ID = /^[a-z0-9][a-z0-9-]*$/;
const isPlace = (root, rel, tops) => typeof rel === "string" && !rel.split(path.sep).includes("..") && tops.some((top) => rel.startsWith(top + path.sep)) && inside(root, path.dirname(path.join(root, rel)));
const isCopy = (place, name) => typeof name === "string" && /^\d+$/.test(name) && Boolean(fs.lstatSync(path.join(place, name), { throwIfNoEntry: false })?.isFile());
function isWhole(root, place, data, targets, proposal) {
  if (![data?.targets, data?.files, data?.dirs, data?.screens, data?.audits, data?.comments, data?.copies?.files, data?.copies?.screens].every(Array.isArray)) return false;
  if (!same([...data.targets].sort(), [...targets].sort()) || (data.copies.board && data.copies.board !== proposal)) return false;
  const boards = [...data.screens, ...data.audits, ...data.comments].map((x) => x?.board).concat(data.copies.board || []);
  if (!boards.every((b) => typeof b === "string" && ID.test(b))) return false;
  const tops = [...new Set([...data.screens.map((s) => path.join("boards", s.board)), ...(targets.some((t) => t.startsWith("system/")) ? ["system"] : [])])];
  return data.files.every((f) => f && isPlace(root, f.file, tops) && Array.isArray(f.users) && (typeof f.link === "string" ? f.before === `link ${f.link}` : f.copy === null ? f.before === undefined && data.dirs.some((d) => f.file.startsWith(d + path.sep)) : isCopy(place, f.copy) && markOf(path.join(place, f.copy)) === f.before))
    && data.dirs.every((d) => isPlace(root, d, ["system"])) && data.copies.files.every((f) => data.copies.board && isPlace(root, f?.file, [path.join("boards", data.copies.board)]))
    && data.screens.every((s) => s.before && s.after && s.alternative && Number.isInteger(s.index)) && data.audits.every((a) => a.report && Number.isInteger(a.index));
}
// Gives what to put back; when it cannot be undone, the reason comes as an error. "items" is what there is now.
export function examine(root, id, items, targets, proposal = "") {
  const place = folder(root, id);
  const record = path.join(place, "undo.json");
  const data = inside(root, record) && readJson(record, null);
  if (!data || data.sum !== sumOf(data) || !isWhole(root, place, data, targets, proposal)) missing();
  const moved = data.files.filter((f) => markOf(path.join(root, f.file)) !== f.after).map((f) => f.file);
  const known = new Set(data.files.map((f) => f.file));
  for (const f of data.dirs.flatMap((d) => listOf(path.join(root, d)))) if (!known.has(path.relative(root, f))) moved.push(path.relative(root, f));
  // Another screen started to use a file that would change under it.
  for (const f of data.files) if (f.before !== f.after && usersOf(root, items, f.file, f.copy === null).some((t) => !f.users.includes(t))) moved.push(f.file);
  for (const s of data.screens) {
    const screens = screensOf(root, s.board);
    if (!same(screens.find((x) => x.id === s.official), s.after) || screens.some((x) => x.id === s.alternative.id)) moved.push(path.relative(root, boardFile(root, s.board)));
  }
  // The previous versions leave the proposal, so nobody can have worked on them. What is already gone does not matter.
  const { board, screens, files } = data.copies;
  for (const f of files) if (![null, f.after].includes(markOf(path.join(root, f.file)))) moved.push(f.file);
  if (screens.length && screensOf(root, board).some((x) => screens.some((s) => s.id === x.id && !same(s, x)))) moved.push(path.relative(root, boardFile(root, board)));
  if (moved.length) fail(`This changed after the approval, and undoing it would delete the change: ${[...new Set(moved)].join(", ")}.`, { code: "undo_changed" });
  return data;
}
// Each one goes to the place it had: the first ones first, so that the places of the next ones are right.
const putBack = (list, own) => {
  const all = [...list];
  for (const { index, value } of own.toSorted((a, b) => a.index - b.index)) all.splice(index, 0, value);
  return all;
};
export function restore(root, id, data) {
  for (const f of data.files) {
    const file = path.join(root, f.file);
    if (f.before === markOf(file)) continue;
    if (kindOf(file) === "link" || typeof f.link === "string") relink(root, file, f.link ?? null);
    if (typeof f.link === "string") continue;
    if (f.copy === null) remove(root, file);
    else writeFile(root, file, fs.readFileSync(path.join(folder(root, id), f.copy)));
  }
  for (const name of new Set(data.screens.map((s) => s.board))) {
    const own = data.screens.filter((s) => s.board === name);
    const board = readJson(boardFile(root, name));
    const screens = board.screens.map((x) => own.find((s) => s.official === x.id)?.before || x);
    writeJson(root, boardFile(root, name), { ...board, screens: putBack(screens, own.map((s) => ({ index: s.index, value: s.alternative }))) });
  }
  for (const board of new Set(data.audits.map((a) => a.board))) {
    const file = path.join(root, "boards", board, "audit.json");
    const report = readJson(file, {});
    writeJson(root, file, { ...report, audits: putBack(report.audits || [], data.audits.filter((a) => a.board === board).map((a) => ({ index: a.index, value: a.report }))) });
  }
  for (const board of new Set(data.comments.map((c) => c.board))) {
    const talk = readJson(talkFile(root, board), { comments: [] });
    const back = (c) => data.comments.find((x) => x.board === board && x.id === c.id && x.official === c.screen);
    writeJson(root, talkFile(root, board), { ...talk, comments: talk.comments.map((c) => (back(c) ? { ...c, screen: back(c).screen } : c)) });
  }
  const { board, screens } = data.copies;
  if (screens.length && fs.existsSync(boardFile(root, board))) {
    const now = readJson(boardFile(root, board));
    now.screens = (now.screens || []).filter((s) => !screens.some((x) => x.id === s.id));
    if (!now.screens.length && !data.copies.listed) delete now.screens; // A proposal of changes has no screens of its own.
    writeJson(root, boardFile(root, board), now);
  }
}
export const forget = (root, id) => remove(root, folder(root, id));

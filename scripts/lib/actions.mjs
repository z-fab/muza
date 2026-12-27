// Everything that writes. The agent edits the screens itself; approvals and comments pass here.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fail, inside, locked, readJson, remove, writeFile, writeJson } from "./store.mjs";
import { isSteps, load, sameDifference, seen as look, uses } from "./project.mjs";
import { hasAnchor, namesByScript, tokenValues } from "./scan.mjs";
import { check, unused } from "./check.mjs";
import { findInterface } from "./interface.mjs";
import { listedIn, nameOf, optionNamed, placeOf } from "./proposals.mjs";

const TOKENS = new URL("../../assets/tokens.css", import.meta.url);
// The comments are the titles of the groups on the canvas.
const TITLES = { pt: [["The starting point of the Design System. Change the values with the user; screens use the names.", "O ponto de partida do Design System. Mude os valores com o usuário; as telas usam os nomes."], ["Color", "Cor"], ["Typography", "Tipografia"], ["Space", "Espaço"], ["Shape", "Forma"], ["Motion", "Movimento"]] };
const firstTokens = (lang) => (TITLES[lang] || []).reduce((css, [en, own]) => css.replace(`/* ${en} */`, `/* ${own} */`), fs.readFileSync(TOKENS, "utf8"));

export function init(folder, { lang = "en" } = {}) {
  if (!["en", "pt"].includes(lang)) fail("--lang is en or pt.");
  const root = path.join(folder, ".muza");
  const there = fs.lstatSync(root, { throwIfNoEntry: false });
  if (there && !there.isDirectory()) fail(`${root} exists and is not a folder.`);
  fs.mkdirSync(root, { recursive: true });
  const created = [];
  // The tokens of a project that has an interface come from it: invented ones would be in the way.
  const found = findInterface(folder);
  locked(root, () => {
    for (const [name, content] of [
      ["config.json", `${JSON.stringify({ format: 1, lang }, null, 2)}\n`],
      [".gitignore", ".cache/\n"],
      ["system/tokens.css", found ? ":root {\n}\n" : firstTokens(lang)],
    ]) {
      if (fs.lstatSync(path.join(root, name), { throwIfNoEntry: false })) continue;
      writeFile(root, path.join(root, name), content);
      created.push(name);
    }
    fs.mkdirSync(path.join(root, "boards"), { recursive: true });
  });
  return { root, created, interface: created.includes("system/tokens.css") ? found : null };
}

const commentsFile = (root, board) => path.join(root, ...(board === "system" ? ["system"] : ["boards", board]), "comments.json");
const now = () => new Date().toISOString();
// What is in the archive is only for reading, for the user and for the agent. So is a proposal after the choice.
const refuseClosed = (project, board, item) => {
  const place = item ? placeOf(project, item) : board;
  if (project.proposals.some((p) => p.id === place && p.choice)) fail(`The proposal "${place}" is decided, so it is only for reading. The user can reopen it on the canvas, and a new round opens it again.`);
  refuseArchived(project, board);
};
const refuseArchived = ({ archived }, board) => archived.has(board) && fail(`The board "${board}" is in the archive, so it is only for reading. It has to leave "archive" in config.json first, when the user asks.`);

export function addComment(root, { target, anchor = "", at, text, steps = [], by = "user" }) {
  if (typeof text !== "string" || !text.trim()) fail("A comment needs a text.");
  if (typeof anchor !== "string" || anchor.length > 200) fail("The element of the comment is the text of its data-mk.");
  if (!Array.isArray(at) || at.length !== 2 || !at.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) fail("A comment needs the point where it was made: [x, y], each from 0 to 1.");
  if (!isSteps(steps)) fail("The steps before a comment are a list of what was clicked or filled, with its name.");
  // Only the known fields: what was typed in the screen has no place here.
  const done = steps.map(({ kind, name, label, times }) => ({ kind, name, label, times }));
  return locked(root, () => {
    const project = load(root);
    const { items, comments } = project;
    const item = items.find((i) => i.target === target) || fail(`There is no "${target}".`);
    refuseClosed(project, item.board, item);
    if (by === "agent" && anchor && !(item.kind === "tokens" ? tokenValues(item.scan.css).has(anchor) : hasAnchor(item.scan, anchor) || namesByScript(item.scan))) fail(`${target} has no data-mk="${anchor}".`);
    const file = commentsFile(root, item.board);
    const data = readJson(file, { comments: [] });
    let id;
    do id = crypto.randomBytes(3).toString("hex"); while (comments.some((c) => c.id === id));
    const comment = { id, screen: item.id, anchor, at, text: text.trim(), ...(by === "agent" ? { by } : {}), ...(done.length ? { steps: done } : {}), status: "open", created: now(), replies: [] };
    writeJson(root, file, { ...data, comments: [...data.comments, comment] });
    return comment;
  });
}

export function changeComment(root, id, { reply, resolve, reopen, by = "agent" }) {
  if (resolve && reopen) fail("Choose --resolve or --reopen.");
  if (reply !== undefined && (typeof reply !== "string" || !reply.trim())) fail("The reply is empty.");
  if (reply === undefined && !resolve && !reopen) fail("Say what to do with the comment: --reply, --resolve or --reopen.");
  return locked(root, () => {
    const project = load(root);
    const found = project.comments.find((c) => c.id === id) || fail(`There is no comment "${id}". See them with: muza status <board>`);
    refuseClosed(project, found.board, project.items.find((i) => i.target === found.target));
    const file = commentsFile(root, found.board);
    const data = readJson(file);
    const comment = data.comments.find((c) => c.id === id);
    if (reply !== undefined) comment.replies = [...(comment.replies || []), { by, at: now(), text: reply.trim() }];
    if (resolve || reopen) comment.status = resolve ? "resolved" : "open";
    writeJson(root, file, data);
    return comment;
  });
}

// A cloned project can hide a git configuration in its folders, and git runs commands that a configuration names.
// Git only looks for the real .git here; versions that do not know how to refuse the others are not asked.
const inGit = (root, file) => {
  const cwd = path.dirname(root);
  for (let dir = cwd; !fs.existsSync(path.join(dir, ".git")); dir = path.dirname(dir)) {
    if (dir === path.dirname(dir) || ["HEAD", "objects", "refs"].every((n) => fs.existsSync(path.join(dir, n)))) return false;
  }
  const git = (...args) => execFileSync("git", ["-c", "safe.bareRepository=explicit", "-c", "core.fsmonitor=false", ...args], { cwd, stdio: "ignore" });
  try {
    git("ls-files", "--error-unmatch", "--", file);
    git("diff", "--no-ext-diff", "--no-textconv", "--quiet", "HEAD", "--", file);
    return true;
  } catch {
    return false;
  }
};
function keepAside(root, target, file) {
  const files = fs.statSync(file).isDirectory() ? fs.readdirSync(file, { recursive: true }).map((f) => path.join(file, f)).filter((f) => fs.statSync(f).isFile()) : [file];
  if (files.every((f) => inGit(root, f))) return null;
  const dir = path.join(root, ".cache", "previous", `${now().replace(/[:.]/g, "-")}-${target.replace("/", "-")}`);
  if (!inside(root, dir)) fail("Refusing to write outside .muza/: .muza/.cache is a link to another place.");
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(file, path.join(dir, path.basename(file)), { recursive: true });
  const board = path.join(path.dirname(file), "board.json");
  if (inside(root, board) && fs.existsSync(board)) fs.cpSync(board, path.join(dir, "board.json"));
  return path.relative(path.dirname(root), dir);
}

// The user decides, in the page, what changes for a difference: "app", "design" or null. It holds for the other
// screens of the board that have the same difference.
export function decide(root, { target, at, index, decision }) {
  if (![null, "app", "design"].includes(decision)) fail('The decision is "app", "design" or null.');
  return locked(root, () => {
    const project = load(root);
    const item = project.items.find((i) => i.target === target && i.kind === "screen");
    if (item) refuseArchived(project, item.board);
    if (!item?.audit || item.audit.at !== at || !Number.isInteger(index) || !item.audit.differences[index]) fail("This difference is not in the last audit of the screen.");
    const file = path.join(item.dir, "audit.json");
    const report = readJson(file);
    const difference = report.audits.findLast((a) => a?.screen === item.id && a.at === at).differences[index];
    const others = report.audits.filter((a) => a?.screen !== item.id && Array.isArray(a?.differences)).flatMap((a) => a.differences).filter((d) => d && sameDifference(difference, d));
    for (const d of [difference, ...others]) {
      if (decision) d.decision = decision;
      else delete d.decision;
    }
    writeJson(root, file, report);
    return difference;
  });
}

// "said" are the words of the user in the chat; the page sends what it showed ("seen") instead.
// An alternative takes the place of the official item.
export function approve(root, target, { said, seen, page = false }) {
  if (!page && (typeof said !== "string" || !said.trim())) fail('Only the user approves. Bring their words: --user-said "…"');
  return locked(root, () => {
    const project = load(root);
    const named = optionNamed(project, target);
    if (named) return decideOn(root, project, { ...named, said });
    const item = project.items.find((i) => i.target === target) || fail(`There is no "${target}". What there is: ${project.items.map((i) => i.target).join(", ")}.`);
    const holder = listedIn(project, item);
    if (holder) fail(`${target} is part of the option ${nameOf(holder.p, holder.round, holder.option)} of a proposal. It is the option that the user ${holder.p.rounds[holder.round].options[holder.option].change ? "approves" : "chooses"}.`);
    refuseArchived(project, item.board);
    if (page && seen !== look(item)) fail(`${target} changed after the page showed it. Look at it again.`, { code: "stale" });
    return approveOne(root, project, item, { said, page });
  });
}

function refuseWrong(root, project, item, more = []) {
  if (item.alternativeOf && !item.official) fail(`${item.target} is an alternative of "${item.alternativeOf}", which has a problem. Run: muza check`);
  const { errors } = check(root, project);
  const blocking = errors.filter((e) => [item.target, item.board, "approvals", ...more].includes(e.target) && !["changed_after_approval", "bad_audit"].includes(e.code));
  if (blocking.length) fail(`${item.target} cannot be approved yet:\n${blocking.map((e) => `  - ${e.message}`).join("\n")}`);
}

// The user chooses an option of a proposal in the page. "seen" is what the page showed of each screen of the option.
export function choose(root, { proposal, round, option, seen }) {
  return locked(root, () => {
    const project = load(root);
    const p = project.proposals.find((x) => x.id === proposal) || fail(`There is no proposal "${proposal}".`, { code: "stale" });
    return decideOn(root, project, { p, round, option, seen, page: true });
  });
}
function decideOn(root, project, { p, round, option, said, seen, page = false }) {
  const chosen = p.rounds[round]?.options[option];
  if (!chosen?.items.length) fail(`The proposal "${p.id}" has no such option. There are: ${p.rounds.flatMap((r, n) => r.options.map((o, k) => `${nameOf(p, n, k)} (${o.name})`)).join(", ")}.`);
  refuseClosed(project, p.id);
  for (const i of chosen.items) {
    if (page && seen?.[i.target] !== look(i)) fail(`${i.target} changed after the page showed it. Look at it again.`, { code: "stale" });
    refuseWrong(root, project, i, [p.id, "choices"]); // All of them before the first one moves.
  }
  const done = { proposal: p.id, option: nameOf(p, round, option), name: chosen.name, approved: [] };
  const record = { round, option, rounds: p.rounds.length, at: now(), ...(page ? { by: "page" } : { said: said.trim() }) };
  if (chosen.change) {
    record.replaced = { ...project.choices[p.id]?.replaced, ...Object.fromEntries(chosen.items.map((i) => [i.target, i.official.target])) };
    const before = p.implicit ? [] : chosen.items.map((i) => [i.official.target, copyBefore(root, p, i.official)]).filter(([, id]) => id);
    if (before.length) record.before = Object.fromEntries(before);
    for (const { target } of chosen.items) {
      const fresh = load(root);
      done.approved.push(approveOne(root, fresh, fresh.items.find((i) => i.target === target), { said, page }));
    }
  }
  if (!p.implicit) {
    const file = path.join(root, "choices.json");
    writeJson(root, file, { ...readJson(file, {}), [p.id]: record });
  }
  return done;
}
export function reopen(root, { proposal }) {
  return locked(root, () => {
    const p = load(root).proposals.find((x) => x.id === proposal && x.choice) || fail(`There is no decided proposal "${proposal}".`);
    if (p.choice.replaced) fail(`"${proposal}" already changed the approved design. To go back, make another proposal.`);
    const file = path.join(root, "choices.json");
    const { [proposal]: _, ...others } = readJson(file, {});
    writeJson(root, file, others);
    return { proposal };
  });
}
// The proposal keeps showing what there was. Its folder is beside the one of the board, so the links hold.
function copyBefore(root, p, official) {
  if (official.kind !== "screen" || !official.scan.files.includes(official.file)) return null;
  const file = path.join(p.dir, "board.json");
  const board = readJson(file);
  const screens = board.screens || [];
  const first = `before-${official.board}-${official.id}`;
  let id = first;
  for (let n = 2; screens.some((s) => s.id === id) || fs.existsSync(path.join(p.dir, `${id}.html`)); n += 1) id = `${first}-${n}`;
  const parts = official.scan.files.filter((f) => f !== official.file && f.startsWith(official.dir + path.sep)).map((f) => [f, path.join(p.dir, path.relative(official.dir, f))]);
  // Another file has that name there: the proposal goes on without the previous version.
  if (parts.some(([from, to]) => fs.existsSync(to) && !fs.readFileSync(from).equals(fs.readFileSync(to)))) return null;
  for (const [from, to] of [[official.file, path.join(p.dir, `${id}.html`)], ...parts]) {
    if (fs.existsSync(to)) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    writeFile(root, to, fs.readFileSync(from));
  }
  const { width, height, notes } = official.entry;
  writeJson(root, file, { ...board, screens: [...screens, { id, name: official.name, width, ...(height ? { height } : {}), ...(notes ? { notes } : {}) }] });
  return id;
}

function approveOne(root, project, item, { said, page }) {
  const { target, official } = item;
  refuseWrong(root, project, item);
  // The file with the comments has to be readable before anything moves.
  const talk = commentsFile(root, item.board);
  const conversation = official ? readJson(talk, { comments: [] }) : null;
  // The comments go first: if something stops in the middle, they are on a screen that exists.
  if (official && conversation.comments.some((c) => c.screen === item.id)) {
    writeJson(root, talk, { ...conversation, comments: conversation.comments.map((c) => (c.screen === item.id ? { ...c, screen: official.id } : c)) });
  }
  const before = new Set(official ? unused(project) : []);
  const kept = official ? replace(root, project, item, official) : null;
  const final = official?.target || target;
  const { [target]: _, ...approvals } = project.approvals;
  // What was compared is what is recorded, also when an editor writes in the same moment.
  const after = official ? load(root) : project;
  const { hash, uses: used } = after.items.find((i) => i.target === final);
  writeJson(root, path.join(root, "approvals.json"), { ...approvals, [final]: { hash, uses: used, at: now(), ...(page ? { by: "page" } : { said: said.trim() }) } });
  const news = item.kind === "screen" ? uses(project, item).filter((c) => project.items.find((i) => i.target === c).situation !== "approved") : [];
  return { target: final, replaced: official ? target : null, kept, notApprovedYet: news, unused: official ? unused(after).filter((f) => !before.has(f)) : [] };
}

function replace(root, project, item, official) {
  if (item.kind === "tokens") {
    const kept = keepAside(root, official.target, official.file);
    writeFile(root, official.file, fs.readFileSync(item.file));
    remove(root, item.file);
    return kept;
  }
  if (item.kind === "component") {
    const kept = keepAside(root, official.target, official.dir);
    const { alternativeOf, ...meta } = item.meta;
    const implemented = meta.implemented ?? official.meta.implemented;
    writeJson(root, path.join(item.dir, "item.json"), { ...meta, name: official.name, ...(implemented === undefined ? {} : { implemented }) });
    const old = path.join(root, ".cache", `old-${crypto.randomBytes(4).toString("hex")}`);
    if (!inside(root, old)) fail("Refusing to write outside .muza/: .muza/.cache is a link to another place.");
    fs.renameSync(official.dir, old);
    try {
      fs.renameSync(item.dir, official.dir);
    } catch (error) {
      fs.renameSync(old, official.dir);
      throw error;
    }
    remove(root, old);
    return kept;
  }
  const boardFile = path.join(item.dir, "board.json");
  const board = readJson(boardFile);
  const shared = (file, but) => project.items.some((i) => i.kind === "screen" && i.file === file && !but.includes(i));
  // A page can also show the file of another one.
  const loaded = (file) => project.items.some((i) => i !== item && i !== official && i.scan.files.includes(file));
  const { id, name, file, alternativeOf, ...shown } = item.entry;
  const entry = { id: official.id, name: official.name, ...shown };
  let kept = null;
  const sameFile = (a, b) => a === b || ((x, y) => x.ino === y.ino && x.dev === y.dev)(fs.statSync(a), fs.statSync(b));
  if (sameFile(item.file, official.file) || shared(official.file, [official, item])) {
    // Another screen lives in that file: the official one moves to the file of the alternative.
    entry.file = path.basename(item.file);
  } else if (shared(item.file, [item])) {
    // The file of the alternative stays for another screen: one file for both, not two copies.
    entry.file = path.basename(item.file);
    kept = keepAside(root, official.target, official.file);
    if (!loaded(official.file)) remove(root, official.file);
  } else {
    kept = keepAside(root, official.target, official.file);
    writeFile(root, official.file, fs.readFileSync(item.file));
    if (official.entry.file) entry.file = official.entry.file;
  }
  writeJson(root, boardFile, { ...board, screens: board.screens.filter((s) => s.id !== item.id).map((s) => (s.id === official.id ? entry : s)) });
  const audits = path.join(item.dir, "audit.json");
  const report = readJson(audits, {});
  if (Array.isArray(report.audits) && report.audits.some((a) => a?.screen === item.id)) writeJson(root, audits, { ...report, audits: report.audits.filter((a) => a?.screen !== item.id) });
  if (!entry.file || entry.file !== path.basename(item.file)) if (!loaded(item.file)) remove(root, item.file);
  return kept;
}

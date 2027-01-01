// Everything that writes. The agent edits the screens itself; approvals and comments pass here.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { copy, fail, inside, locked, move, readJson, remove, writeFile, writeJson } from "./store.mjs";
import { isSteps, load, sameDifference, seen as look, shapeOf, uses, WIDTHS, wrongWidths } from "./project.mjs";
import { inOrder, wrongThemes } from "./themes.mjs";
import { hasAnchor, namesByScript, tokenValues } from "./scan.mjs";
import { check, unused } from "./check.mjs";
import { findInterface } from "./interface.mjs";
import { listedIn, nameOf, optionNamed, placeOf } from "./proposals.mjs";
import { isPrinciple, replacedBy, seenOf } from "./principles.mjs";
import { examine, forget, keep, restore, seal } from "./undo.mjs";

const TOKENS = new URL("../../assets/tokens.css", import.meta.url);
// The comments are the titles of the groups on the canvas.
const TITLES = { pt: [["The starting point of the Design System. Change the values with the user; screens use the names.", "O ponto de partida do Design System. Mude os valores com o usuário; as telas usam os nomes."], ["Color", "Cor"], ["Typography", "Tipografia"], ["Space", "Espaço"], ["Shape", "Forma"], ["Motion", "Movimento"]] };
const firstTokens = (lang) => (TITLES[lang] || []).reduce((css, [en, own]) => css.replace(`/* ${en} */`, `/* ${own} */`), fs.readFileSync(TOKENS, "utf8"));

// The dark values take the names of the light ones. A project that is only dark has them alone.
const DARK = new URL("../../assets/tokens-dark.css", import.meta.url);
function tokensOf(themes, css) {
  if (!themes?.includes("dark")) return css;
  const dark = fs.readFileSync(DARK, "utf8");
  if (themes.length > 1) return `${css}\n${dark}`;
  return [...dark.matchAll(/^\s*(--[\w-]+): (.*);$/gm)].reduce((all, [, name, value]) => all.replace(new RegExp(`(${name}: ).*;`), (_, start) => `${start}${value};`), css);
}

export function init(folder, { lang = "en", widths: asked, themes: named } = {}) {
  if (!["en", "pt"].includes(lang)) fail("--lang is en or pt.");
  const widths = asked === undefined ? WIDTHS : asked.split(",").map((w) => w.trim().match(/^(.+?)\s+(\d+)$/)).map((m) => ({ name: m?.[1] || "", width: Number(m?.[2]) }));
  if (wrongWidths(widths)) fail(`--widths has a name and the pixels of each width, as in "Desktop 1440, Tablet 820, Mobile 390": ${wrongWidths(widths)}.`);
  const list = named?.split(",").map((t) => t.trim());
  if (list && wrongThemes(list)) fail(`--themes is light, dark or both, as in "light,dark": ${wrongThemes(list)}.`);
  const themes = list && inOrder(list);
  const root = path.join(folder, ".muza");
  const there = fs.lstatSync(root, { throwIfNoEntry: false });
  if (there && !there.isDirectory()) fail(`${root} exists and is not a folder.`);
  fs.mkdirSync(root, { recursive: true });
  const created = [];
  // The tokens of a project that has an interface come from it: invented ones would be in the way.
  const found = findInterface(folder);
  locked(root, () => {
    for (const [name, content] of [
      ["config.json", `${JSON.stringify({ format: 1, lang, widths, ...(themes ? { themes } : {}) }, null, 2)}\n`],
      [".gitignore", ".cache/\n"],
      ["system/tokens.css", found ? `:root {\n}\n${themes?.length > 1 ? '\n[data-theme="dark"] {\n}\n' : ""}` : tokensOf(themes, firstTokens(lang))],
    ]) {
      if (fs.lstatSync(path.join(root, name), { throwIfNoEntry: false })) continue;
      writeFile(root, path.join(root, name), content);
      created.push(name);
    }
    fs.mkdirSync(path.join(root, "boards"), { recursive: true });
  });
  const now = load(root);
  return { root, created, widths: now.widths, themes: now.themes, interface: created.includes("system/tokens.css") ? found : null };
}

const commentsFile = (root, board) => path.join(root, ...(board === "system" ? ["system"] : ["boards", board]), "comments.json");
const now = () => new Date().toISOString();
const newId = () => crypto.randomBytes(6).toString("hex");
const by = ({ said, page }) => (page ? { by: "page" } : { said: said.trim() });
const needWords = ({ said, page }) => { if (!page && (typeof said !== "string" || !said.trim())) fail('Only the user decides. Bring their words: --user-said "…"'); };
// What is in the archive is only for reading, for the user and for the agent. So is a proposal after the choice.
const refuseClosed = (project, board, item) => {
  const place = item ? placeOf(project, item) : board;
  if (project.proposals.some((p) => p.id === place && p.choice)) fail(`The proposal "${place}" is decided, so it is only for reading. The user can undo the choice on the canvas, and a new round opens it again.`);
  refuseArchived(project, board);
  refuseArchived(project, place);
};
const refuseArchived = ({ archived }, board) => archived.has(board) && fail(`"${board}" is in the archive, so it is only for reading. The user can bring it back on the canvas; in the chat, with their words: muza approve "${board}" --undo --user-said "…"`);

const principleOf = (project, target) => project.principles.find((p) => p.target === target) || fail(`There is no principle "${target}". What there is: ${project.principles.map((p) => p.target).join(", ") || "none"}.`);
const refuseDiscarded = (project, target) => isPrinciple(target) && project.filed[target] && fail(`"${target}" was discarded, so it is only for reading. The user can bring it back on the canvas; in the chat, with their words: muza approve ${target} --undo --user-said "…"`);

const known = (steps) => steps.map(({ kind, name, label, times }) => ({ kind, name, label, times })); // Only the known fields: what was typed in the screen has no place here.
// Where a comment on the whole is kept: with its screen, its option, or the board or proposal itself.
function wholePlace(project, target, round, option) {
  const item = project.items.find((i) => i.target === target);
  if (item) return { board: item.board, item, place: { screen: item.id } };
  if (isPrinciple(target)) return { board: "system", place: { screen: `principles/${principleOf(project, target).id}` } };
  const p = project.proposals.find((x) => x.id === target);
  const named = option === undefined ? optionNamed(project, target) : p && { p, round, option };
  if (named) {
    const chosen = named.p.rounds[named.round]?.options[named.option] || fail(`The proposal "${named.p.id}" has no such option.`, { code: "stale" });
    // An option that no board lists is its own alternative.
    return named.p.implicit ? { board: chosen.items[0].board, item: chosen.items[0], place: { screen: chosen.items[0].id } } : { board: named.p.id, place: { round: named.round, option: named.option } };
  }
  if (p?.implicit) {
    const { official } = p.rounds[0].options[0].items[0];
    return { board: official.board, shown: p.id, place: { screen: official.id, proposal: true } };
  }
  if (project.boards.some((b) => b.id === target)) return { board: target, place: {} };
  return fail(`There is no "${target}".`);
}
// A comment with no theme is of the first one.
const isLater = (item, theme) => Boolean(theme) && item.themes.indexOf(theme) > 0;
// The comments, and what the agent said that changed: both are in the same files, and move and close together.
const talks = (project) => [...project.comments, ...project.changes];
export function addComment(root, { target, anchor = "", at, text, steps = [], whole = false, round, option, width, theme, by: who = "user", changed = false }) {
  if (typeof text !== "string" || !text.trim()) fail("A comment needs a text.");
  if (typeof anchor !== "string" || anchor.length > 200) fail("The element of the comment is the text of its data-mk.");
  if (!whole && (!Array.isArray(at) || at.length !== 2 || !at.every((n) => Number.isFinite(n) && n >= 0 && n <= 1))) fail("A comment needs the point where it was made: [x, y], each from 0 to 1.");
  if (whole && ![round, option].every((n) => n === undefined || (Number.isInteger(n) && n >= 0))) fail("An option has the number of its round and its own.");
  if (!isSteps(steps)) fail("The steps before a comment are a list of what was clicked or filled, with its name.");
  const done = whole ? [] : known(steps);
  return locked(root, () => {
    const project = load(root);
    const { items } = project;
    const item = items.find((i) => i.target === target);
    if (!whole && !item) fail(`There is no "${target}".`);
    const on = whole ? wholePlace(project, target, round, option) : { board: item.board, item, place: { screen: item.id, anchor, at } };
    refuseClosed(project, on.board, on.item);
    refuseDiscarded(project, target);
    if (on.shown) refuseArchived(project, on.shown);
    if (who === "agent" && anchor && !(item.kind === "tokens" ? tokenValues(item.scan.css).has(anchor) : hasAnchor(item.scan, anchor) || namesByScript(item.scan))) fail(`${target} has no data-mk="${anchor}".`);
    if (width !== undefined && !item?.widths.some((w) => w.width === width)) fail(`${target} is not shown in ${width} pixels any more.`, { code: "stale" });
    if (theme !== undefined && !item?.themes.includes(theme)) fail(`${target} is not shown in the ${theme} theme any more.`, { code: "stale" });
    const file = commentsFile(root, on.board);
    const data = readJson(file, { comments: [] });
    let id;
    do id = crypto.randomBytes(3).toString("hex"); while (talks(project).some((c) => c.id === id) || project.deleted.includes(id));
    const comment = { id, ...(whole ? { whole: true } : {}), ...on.place, ...(!whole && width && item.widths.length > 1 ? { width } : {}), ...(!whole && isLater(item, theme) ? { theme } : {}), text: text.trim(), ...(who === "agent" ? { by: who } : {}), ...(changed ? { changed } : {}), ...(done.length ? { steps: done } : {}), status: "open", created: now(), replies: [] };
    // Only the newest words about each element stay.
    const older = (c) => changed && c?.changed && c.screen === item.id && c.anchor === anchor;
    writeJson(root, file, { ...data, comments: [...data.comments.filter((c) => !older(c)), comment] });
    return comment;
  });
}

// What was deleted, until the canvas closes: only for its Undo. The text is nowhere else.
const erased = new Map();
// The user corrects or takes back only what the agent did not answer. "message" is the place in the conversation: 0 is the comment.
function correct(comment, { edit, message, drop }) {
  const said = [comment, ...(comment.replies || [])];
  const one = said[message];
  const mine = (m) => (m.by ?? "user") === "user";
  if (!one || !mine(one) || comment.status !== "open") fail("This text is not there to be changed any more.", { code: "stale" });
  if (said.slice(message + 1).some((m) => !mine(m))) fail("The agent has answered it already, so it stays as it is.", { code: "answered" });
  if (!drop) one.text = edit.trim();
  else if (message === 0 || message !== said.length - 1) fail("Only the last answer can be deleted.", { code: "stale" });
  else comment.replies.pop();
  return one;
}
// Its place stays in the file without the words, so that the others keep their numbers.
const placeLeft = ({ id, whole, screen, round, option, proposal }) => ({ id, deleted: true, whole, screen, round, option, proposal });
export function editComment(root, id, { edit, message, drop, restore }) {
  if (edit !== undefined && (typeof edit !== "string" || !edit.trim())) fail("A comment needs a text.");
  if (message !== undefined && !(Number.isInteger(message) && message >= 0)) fail("Say which message of the conversation.");
  if ([edit !== undefined, drop, restore].filter(Boolean).length !== 1 || (edit !== undefined && message === undefined)) fail("Say what to do with the comment.");
  const key = `${path.resolve(root)}\0${id}`;
  return locked(root, () => {
    const project = load(root);
    const kept = erased.get(key);
    const found = talks(project).find((c) => c.id === id) || (restore && kept && { ...kept.found }) || fail(`There is no comment "${id}" any more.`, { code: "stale" });
    refuseClosed(project, found.board, project.items.find((i) => i.target === found.target));
    refuseArchived(project, found.place);
    refuseDiscarded(project, found.target);
    if (found.changed) fail(`${id} is what the agent said that changed. It leaves when the user sees it.`);
    const file = commentsFile(root, found.board);
    const data = readJson(file);
    const at = data.comments.findIndex((c) => c.id === id);
    const comment = data.comments[at];
    if (restore) {
      if (!kept || !comment) fail("It cannot come back any more: the canvas was closed after it was deleted.");
      if (kept.reply) comment.replies = (comment.replies || []).toSpliced(kept.message - 1, 0, kept.reply);
      else data.comments[at] = { ...kept.comment, ...(comment.screen ? { screen: comment.screen } : {}) };
    } else if (drop && message === undefined) {
      erased.set(key, { found, comment });
      data.comments[at] = placeLeft(comment);
    } else {
      const one = correct(comment, { edit, message, drop });
      if (drop) erased.set(key, { found, reply: one, message });
    }
    writeJson(root, file, data);
    if (restore) erased.delete(key);
    return data.comments[at];
  });
}

export function changeComment(root, id, { reply, resolve, reopen, width, theme, by: who = "agent" }) {
  if (resolve && reopen) fail("Choose --resolve or --reopen.");
  if (reply !== undefined && (typeof reply !== "string" || !reply.trim())) fail("The reply is empty.");
  if (reply === undefined && !resolve && !reopen) fail("Say what to do with the comment: --reply, --resolve or --reopen.");
  return locked(root, () => {
    const project = load(root);
    const found = talks(project).find((c) => c.id === id) || fail(project.deleted.includes(id) ? `The user deleted the comment "${id}": there is nothing to answer.` : `There is no comment "${id}". See them with: muza status <board>`);
    // A decision closed it before the agent answered: the answer still goes in, and the comment stays closed.
    if (!(found.pending && who === "agent" && !resolve && !reopen)) {
      refuseClosed(project, found.board, project.items.find((i) => i.target === found.target));
      refuseArchived(project, found.place);
      refuseDiscarded(project, found.target);
    }
    if (found.changed && reply !== undefined && who === "agent") fail(`${id} is what you said that changed, and not a question of the user. To say it in another way: muza comment ${found.target} --changed "…"${found.anchor ? ` --on ${found.anchor}` : ""}`);
    const file = commentsFile(root, found.board);
    const data = readJson(file);
    const comment = data.comments.find((c) => c.id === id);
    if (reply !== undefined) comment.replies = [...(comment.replies || []), { by: who, at: now(), text: reply.trim() }];
    // With an answer of the user it is a comment as any other. It goes to the end, so that the others keep their numbers.
    if (found.changed && reply !== undefined) {
      delete comment.changed;
      comment.status = "open";
      delete comment.closed;
      const item = project.items.find((i) => i.target === found.target);
      if (item?.widths.slice(1).some((w) => w.width === width)) comment.width = width;
      if (item && isLater(item, theme)) comment.theme = theme;
      data.comments = [...data.comments.filter((c) => c !== comment), comment];
    }
    if (resolve || reopen) {
      comment.status = resolve ? "resolved" : "open";
      delete comment.closed; // Now it is the word of a person, and undoing a decision does not change it.
    }
    writeJson(root, file, data);
    return comment;
  });
}
// A decision resolves the open comments it covers, and leaves its own mark on them. Undoing it opens only these.
function eachTalk(root, project, change) {
  let count = 0;
  for (const board of new Set(talks(project).map((c) => c.board))) {
    const file = commentsFile(root, board);
    const data = readJson(file, { comments: [] });
    if (!Array.isArray(data.comments)) continue;
    const own = data.comments.filter((c) => c && !c.deleted && change(c, board));
    if (own.length) writeJson(root, file, data);
    count += own.filter((c) => !c.changed).length;
  }
  return count;
}
// Two boards that were joined can have comments with the same id.
const nameIn = (board, c) => `${board} ${c.id}`;
const openOf = (project, covers) => new Set(talks(project).filter((c) => c.status === "open" && covers(c)).map((c) => nameIn(c.board, c)));
// The comments on the items that are approved, and on what they replace. The words about a change that no board lists
// stay open while it still has another alternative.
function aboutItems(project, items) {
  const covered = new Set(items.flatMap((i) => [i, i.official]).filter(Boolean).map((i) => i.target));
  const stays = (c) => c.proposal && project.proposals.find((p) => p.implicit && p.id === c.place)?.rounds[0].options.some((o) => !o.items.every((i) => items.includes(i)));
  return (c) => covered.has(c.target) && !stays(c);
}
const closeComments = (root, project, ids, how, id) => (ids.size ? eachTalk(root, project, (c, board) => c.status === "open" && ids.has(nameIn(board, c)) && Object.assign(c, { status: "resolved", closed: { by: how, id } })) : 0);
const reopenComments = (root, project, id, screen) => (id ? eachTalk(root, project, (c) => {
  if (c.closed?.id !== id || c.status !== "resolved" || (screen && c.screen !== screen)) return false;
  c.status = "open";
  return delete c.closed;
}) : 0);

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
  copy(root, file, path.join(dir, path.basename(file)));
  const board = path.join(path.dirname(file), "board.json");
  if (inside(root, board) && fs.existsSync(board)) copy(root, board, path.join(dir, "board.json"));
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
    if (item) refuseArchived(project, placeOf(project, item));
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
  needWords({ said, page });
  return locked(root, () => {
    const project = load(root);
    if (isPrinciple(target)) return approvePrinciple(root, project, principleOf(project, target), { said, seen, page });
    const named = optionNamed(project, target);
    if (named) return decideOn(root, project, { ...named, said });
    const item = project.items.find((i) => i.target === target) || fail(`There is no "${target}". What there is: ${project.items.map((i) => i.target).join(", ")}.`);
    const holder = listedIn(project, item);
    // What already took the place of the official one is approved by itself when it changes later.
    if (holder && (item.official || item.board === holder.p.id)) fail(`${target} is part of the option ${nameOf(holder.p, holder.round, holder.option)} of a proposal. It is the option that the user ${holder.p.rounds[holder.round].options[holder.option].change ? "approves" : "chooses"}.`);
    refuseArchived(project, item.board);
    refuseArchived(project, placeOf(project, item));
    if (page && seen !== look(item)) fail(`${target} changed after the page showed it. Look at it again.`, { code: "stale" });
    refuseWrong(root, project, item);
    const id = newId();
    const open = openOf(project, aboutItems(project, [item]));
    const wrong = item.official ? problemsOf(root, project) : null;
    const kept = item.official ? keep(root, id, [item], talks(project)) : null;
    const done = approveOne(root, project, item, { said, page, id });
    if (kept) seal(root, id, kept, refuseBroken(root, wrong, [done.target]).items);
    return { ...done, closed: closeComments(root, project, open, "approve", id) };
  });
}

const HARMLESS = ["changed_after_approval", "bad_audit"];
// What took the place of the official items has to work there too. If it does not, nothing changes.
// Nor can it break another screen that the user had approved. "known" is what was already wrong, and who was approved.
const problemsOf = (root, project) => ({ wrong: new Set(check(root, project).errors.map((e) => `${e.target} ${e.message}`)), approved: project.items.filter((i) => i.situation === "approved").map((i) => i.target) });
function refuseBroken(root, known, targets) {
  const project = load(root);
  const blocking = check(root, project).errors.filter((e) => [...targets, ...known.approved].includes(e.target) && !HARMLESS.includes(e.code) && !known.wrong.has(`${e.target} ${e.message}`));
  if (blocking.length) fail(`This cannot be approved yet, because in the place of the current one there would be a problem:\n${blocking.map((e) => `  - ${e.message}`).join("\n")}\nA link to an alternative loses its place: point it to the official screen.`);
  return project;
}
function refuseWrong(root, project, item, more = []) {
  if (item.alternativeOf && !item.official) fail(`${item.target} is an alternative of "${item.alternativeOf}", which has a problem. Run: muza check`);
  const { errors } = check(root, project);
  const blocking = errors.filter((e) => [item.target, item.board, "approvals", ...more].includes(e.target) && !HARMLESS.includes(e.code));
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
  if (page && Object.keys(seen || {}).sort().join() !== chosen.items.map((i) => i.target).sort().join()) fail(`The option ${nameOf(p, round, option)} changed after the page showed it. Look at it again.`, { code: "stale" });
  if (chosen.change && chosen.items.some((i) => !i.official)) fail(`The option ${nameOf(p, round, option)} already took the place of what there was.`);
  for (const i of chosen.items) {
    refuseArchived(project, i.board);
    if (page && seen?.[i.target] !== look(i)) fail(`${i.target} changed after the page showed it. Look at it again.`, { code: "stale" });
    refuseWrong(root, project, i, [p.id, "choices"]); // All of them before the first one moves.
  }
  const id = newId();
  const done = { id, proposal: p.id, option: nameOf(p, round, option), name: chosen.name, approved: [] };
  const last = project.choices[p.id];
  const record = { id, round, option, rounds: p.rounds.length, at: now(), ...by({ said, page }), ...(last ? { previous: last } : {}) };
  // What the decisions before replaced is still how their rounds are read.
  const past = [...(last?.past || []), ...(last?.replaced ? [{ id: last.id, round: last.round, rounds: last.rounds, replaced: last.replaced, before: last.before }] : [])];
  if (past.length) record.past = past;
  const about = aboutItems(project, chosen.items);
  const open = openOf(project, (c) => (!p.implicit && c.place === p.id) || ((p.implicit || chosen.change) && about(c)));
  const write = () => {
    const file = path.join(root, "choices.json");
    if (!p.implicit) writeJson(root, file, { ...readJson(file, {}), [p.id]: record });
  };
  if (chosen.change) {
    const wrong = problemsOf(root, project);
    const kept = keep(root, id, chosen.items, talks(project));
    const made = [];
    const listed = !p.implicit && readJson(path.join(p.dir, "board.json")).screens !== undefined;
    record.replaced = Object.fromEntries(chosen.items.map((i) => [i.target, i.official.target]));
    const before = p.implicit ? [] : chosen.items.map((i) => [i.official.target, copyBefore(root, p, i.official, made)]).filter(([, id]) => id);
    if (before.length) record.before = Object.fromEntries(before);
    for (const { target } of chosen.items) {
      const fresh = load(root);
      done.approved.push(approveOne(root, fresh, fresh.items.find((i) => i.target === target), { said, page, id, choice: p.implicit ? undefined : p.id }));
    }
    record.approved = done.approved.map((a) => a.target);
    write();
    seal(root, id, kept, refuseBroken(root, wrong, [...record.approved, p.id]).items, { board: p.implicit ? "" : p.id, screens: before.map(([, screen]) => screen), files: made, listed });
  } else write();
  return { ...done, closed: closeComments(root, project, open, chosen.change ? "approve" : "choose", id) };
}

// Takes back what the user archived, chose or approved: what it replaced, its record and the comments it closed.
// "decision" is the one that the page showed: another one is never undone in its place. The ones of 0.11.0 have only a date.
export const decisionOf = (record) => record?.id || record?.at || "";
export function undo(root, target, { said, page = false, decision, exact = false }) {
  needWords({ said, page });
  return locked(root, () => {
    const project = load(root);
    const { archived, approvals, items, choices } = project;
    const expect = (record) => { if (decision !== undefined && decision !== decisionOf(record)) fail(`What was decided about ${target} changed after the page showed it. Look at it again.`, { code: "stale" }); };
    if (isPrinciple(target)) return undoPrinciple(root, project, principleOf(project, target), { expect, exact });
    const item = items.find((i) => i.target === target);
    const home = item && placeOf(project, item);
    const place = archived.has(target) ? target : home?.startsWith("~") && archived.has(home) ? home : "";
    if (place) {
      expect(project.filed[place]);
      return bringBack(root, project, place);
    }
    const p = project.proposals.find((x) => x.id === (item ? "" : optionNamed(project, target)?.p.id || target));
    if (p) {
      // Also when a round drawn after it opened the question again.
      expect(choices[p.id] || fail(`The proposal "${p.id}" is not decided, so there is nothing to undo.`));
      return undoChoice(root, project, p.id);
    }
    if (!item) fail(`There is no "${target}".`);
    refuseArchived(project, item.board);
    const record = approvals[target] || fail(`${target} is not approved, so there is nothing to undo.`);
    expect(record);
    if (record.choice && record.id) {
      const now = choices[record.choice];
      if (now?.id === record.id) return undoChoice(root, project, record.choice);
      if (now) later(`The proposal "${record.choice}"`);
    }
    if (!record.id && Object.values(choices).some((c) => [c, ...(c.past || [])].some((d) => Object.values(d.replaced || {}).includes(target)))) noCopy();
    // What was approved together is undone together.
    const group = record.replaced && record.id ? Object.keys(approvals).filter((t) => approvals[t].id === record.id) : [target];
    return undoApproval(root, project, group, record, record.choice);
  });
}
// Its comments can be in a board that went to the archive after it.
const refuseTalk = (project, id, but) => { for (const c of talks(project)) if (id && c.closed?.id === id) [c.board, c.place].filter((place) => place !== but).forEach((place) => refuseArchived(project, place)); };
const noCopy = () => fail("There is no copy here of what this approval replaced, so Muza cannot undo it by itself.", { code: "undo_missing" });
const later = (what) => fail(`${what} was decided again after it. Undo that first.`, { code: "undo_later" });
// The approval goes back to the one before it. An old one that replaced something has no copy to come back from.
function undoApproval(root, project, targets, { id, replaced }, proposal) {
  for (const t of targets) refuseArchived(project, project.items.find((i) => i.target === t)?.board);
  refuseTalk(project, id);
  const data = replaced ? examine(root, id, project.items, targets, proposal) : null;
  if (data) restore(root, id, data);
  const file = path.join(root, "approvals.json");
  const approvals = readJson(file, {});
  for (const target of targets) {
    // A folder that got another name still has its approval under the old one.
    const record = JSON.stringify(project.approvals[target]);
    const key = Object.hasOwn(approvals, target) ? target : Object.keys(approvals).find((k) => JSON.stringify(approvals[k]) === record) || fail(`The approval of ${target} is not in approvals.json.`);
    const { previous } = approvals[key];
    delete approvals[key];
    if (previous) approvals[key] = previous;
  }
  writeJson(root, file, approvals);
  const reopened = reopenComments(root, project, id);
  if (data) {
    const used = new Set(load(root).items.flatMap((i) => i.scan.files));
    for (const f of data.copies.files.map((x) => path.join(root, x.file))) if (!used.has(f)) remove(root, f);
    forget(root, id);
  }
  return { undone: "approve", target: targets[0], targets, restored: Boolean(data), reopened };
}
function undoChoice(root, project, proposal) {
  refuseArchived(project, proposal);
  const { id, previous, replaced, approved } = project.choices[proposal];
  if (replaced && !id) noCopy();
  const again = approved?.filter((t) => project.approvals[t]?.id !== id) || [];
  if (again.length) later(again.join(", "));
  refuseTalk(project, id);
  const done = approved ? undoApproval(root, project, approved, { id, replaced: true }, proposal) : { reopened: reopenComments(root, project, id) };
  const file = path.join(root, "choices.json");
  const { [proposal]: _, ...others } = readJson(file, {});
  writeJson(root, file, previous ? { ...others, [proposal]: previous } : others);
  return { ...done, undone: "choose", target: proposal, proposal };
}
function bringBack(root, project, target) {
  const { [target]: record, ...others } = readJson(path.join(root, "archive.json"), {});
  refuseTalk(project, record?.id, target);
  if (record) writeJson(root, path.join(root, "archive.json"), others);
  if (project.config.archive?.includes?.(target)) {
    const file = path.join(root, "config.json");
    const config = readJson(file);
    writeJson(root, file, { ...config, archive: config.archive.filter((id) => id !== target) });
  }
  return { undone: "archive", target, reopened: reopenComments(root, project, record?.id) };
}
const LONGEST = 500; // The reason of the archive is a line or two on the canvas.
export function archive(root, target, { why = "", said, page = false }) {
  needWords({ said, page });
  if (typeof why !== "string" || why.trim().length > LONGEST) fail(`The reason of the archive is a text of up to ${LONGEST} characters.`);
  return locked(root, () => {
    const project = load(root);
    if (isPrinciple(target)) return discard(root, project, principleOf(project, target), { why, said, page });
    const item = project.items.find((i) => i.target === target);
    const p = project.proposals.find((x) => x.id === target || (x.implicit && item?.official && placeOf(project, item) === x.id));
    const id = p?.id || project.boards.find((b) => b.id === target)?.id || fail(`Only a proposal, a board of screens or a principle goes to the archive, and "${target}" is none of them.`);
    if (project.archived.has(id)) fail(`"${id}" is already in the archive.`);
    const record = { id: newId(), at: now(), ...(why.trim() ? { why: why.trim() } : {}), ...by({ said, page }), ...(p?.implicit ? { options: p.rounds[0].options.flatMap((o) => o.items.map((i) => i.target)) } : {}) };
    const open = openOf(project, (c) => c.place === id || (!p?.implicit && c.board === id));
    const file = path.join(root, "archive.json");
    writeJson(root, file, { ...readJson(file, {}), [id]: record });
    return { id: record.id, archived: id, why: record.why || "", closed: closeComments(root, project, open, "archive", record.id) };
  });
}
// A principle has no files: approving it writes who said so, and puts the ones it replaces among the discarded.
const talkOf = (p) => `principles/${p.id}`;
const setIn = (root, name, change) => {
  const file = path.join(root, name);
  const data = readJson(file, {});
  change(data);
  writeJson(root, file, data);
};
function approvePrinciple(root, project, p, { said, seen, page }) {
  refuseDiscarded(project, p.target);
  if (page && seen !== seenOf(project, p)) fail(`${p.target} changed after the page showed it. Look at it again.`, { code: "stale" });
  const blocking = project.problems.filter((x) => x.target === p.target);
  if (blocking.length) fail(`${p.target} cannot be approved yet:\n${blocking.map((e) => `  - ${e.message}`).join("\n")}`);
  if (p.situation === "approved") fail(`${p.target} is already approved.`);
  const id = newId();
  const old = replacedBy(project, p);
  const open = openOf(project, (c) => [p, ...old].some((o) => o.target === c.target));
  const at = now();
  if (old.length) setIn(root, "archive.json", (data) => { for (const o of old) data[o.target] = { id, at, ...by({ said, page }), instead: p.target, ...(project.approvals[o.target] ? { approval: project.approvals[o.target] } : {}) }; });
  setIn(root, "approvals.json", (data) => {
    const last = data[p.target];
    for (const o of old) delete data[o.target];
    data[p.target] = { id, hash: p.hash, at, ...by({ said, page }), ...(last ? { previous: chain(last) } : {}) };
  });
  return { id, target: p.target, principle: p.name, discarded: old.map((o) => o.target), closed: closeComments(root, project, open, "approve", id) };
}
function discard(root, project, p, { why, said, page }) {
  if (p.filed) fail(`"${p.target}" is already discarded.`);
  const id = newId();
  const open = openOf(project, (c) => c.target === p.target);
  const approval = project.approvals[p.target];
  setIn(root, "archive.json", (data) => { data[p.target] = { id, at: now(), ...(why.trim() ? { why: why.trim() } : {}), ...by({ said, page }), ...(approval ? { approval } : {}) }; });
  if (approval) setIn(root, "approvals.json", (data) => { delete data[p.target]; });
  return { id, archived: p.target, principle: p.name, why: why.trim(), closed: closeComments(root, project, open, "archive", id) };
}
// One that was discarded comes back as a draft. "exact" is for who takes back the discard itself: it comes back as it was.
function undoPrinciple(root, project, p, { expect, exact }) {
  if (p.filed) {
    expect(p.filed);
    const { id, approval } = p.filed;
    setIn(root, "archive.json", (data) => { delete data[p.target]; });
    if (exact && approval) setIn(root, "approvals.json", (data) => { data[p.target] = approval; });
    return { undone: "archive", target: p.target, principle: p.name, restored: Boolean(exact && approval), reopened: reopenComments(root, project, id, talkOf(p)) };
  }
  const record = project.approvals[p.target] || fail(`${p.target} is not approved, so there is nothing to undo.`);
  expect(record);
  // The ones it replaced come back with the approval they had.
  const old = project.principles.filter((o) => o.filed?.instead === p.target && o.filed.id === record.id);
  setIn(root, "approvals.json", (data) => {
    if (record.previous) data[p.target] = record.previous;
    else delete data[p.target];
    for (const o of old) if (o.filed.approval) data[o.target] = o.filed.approval;
  });
  if (old.length) setIn(root, "archive.json", (data) => { for (const o of old) delete data[o.target]; });
  return { undone: "approve", target: p.target, targets: [p.target, ...old.map((o) => o.target)], principle: p.name, restored: old.length > 0, reopened: reopenComments(root, project, record.id) };
}

// The proposal keeps showing what there was. Its folder is beside the one of the board, so the links hold.
function copyBefore(root, p, official, made) {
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
    writeFile(root, to, fs.readFileSync(from));
    made.push(to);
  }
  const { width, widths, height, notes } = official.entry;
  writeJson(root, file, { ...board, screens: [...screens, { id, name: official.name, ...(width ? { width } : {}), ...(widths ? { widths } : {}), ...(height ? { height } : {}), ...(notes ? { notes } : {}) }] });
  return id;
}

const DEEPEST = 5; // How many approvals of the same item can be undone, one after the other.
const chain = ({ previous, ...record }, left = DEEPEST) => ({ ...record, ...(previous && left > 1 ? { previous: chain(previous, left - 1) } : {}) });
function approveOne(root, project, item, { said, page, id, choice }) {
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
  const { hash, uses: used, themes } = after.items.find((i) => i.target === final);
  writeJson(root, path.join(root, "approvals.json"), { ...approvals, [final]: { id, hash, uses: used, ...(themes.length ? { themes } : {}), at: now(), ...by({ said, page }), ...(official ? { replaced: true } : {}), ...(choice ? { choice } : {}), ...(project.approvals[final] ? { previous: chain(project.approvals[final]) } : {}) } });
  const news = item.kind === "screen" ? uses(project, item).filter((c) => project.items.find((i) => i.target === c).situation !== "approved") : [];
  return { id, target: final, replaced: official ? target : null, kept, notApprovedYet: news, unused: official ? unused(after).filter((f) => !before.has(f)) : [] };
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
    const purpose = meta.purpose ?? official.meta.purpose;
    writeJson(root, path.join(item.dir, "item.json"), { ...meta, name: official.name, ...(shapeOf(item).widths === undefined ? {} : { widths: shapeOf(item).widths }), ...(implemented === undefined ? {} : { implemented }), ...(purpose === undefined ? {} : { purpose }) });
    const old = path.join(root, ".cache", `old-${crypto.randomBytes(4).toString("hex")}`);
    if (!inside(root, old)) fail("Refusing to write outside .muza/: .muza/.cache is a link to another place.");
    move(root, official.dir, old);
    move(root, item.dir, official.dir);
    remove(root, old);
    return kept;
  }
  const boardFile = path.join(item.dir, "board.json");
  const board = readJson(boardFile);
  const shared = (file, but) => project.items.some((i) => i.kind === "screen" && i.file === file && !but.includes(i));
  // A page can also show the file of another one.
  const loaded = (file) => project.items.some((i) => i !== item && i !== official && i.scan.files.includes(file));
  const { id, name, file, alternativeOf, ...shown } = item.entry;
  const { width, widths } = shapeOf(item); // What it says nothing about stays as it is.
  const entry = { id: official.id, name: official.name, ...(width === undefined ? {} : { width }), ...(widths === undefined ? {} : { widths }), ...shown };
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

import path from "node:path";
import fs from "node:fs";
import { load } from "./project.mjs";
import { together } from "./memo.mjs";
import { split } from "./specimen.mjs";
import { inside } from "./store.mjs";
import { definedTokens, hasAnchor, namesByScript, neededTokens, tokenValues } from "./scan.mjs";

// What a screen can load and no item loads. A board or a component with an error hides what it uses, so nothing is said then.
const LOADED = /\.(css|m?js|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|mp4|webm|mp3)$/i;
export function unused({ root, items, problems }) {
  if (problems.some((p) => ["bad_board", "bad_component", "bad_json"].includes(p.code))) return [];
  const used = new Set(items.flatMap((i) => i.scan.files));
  return ["boards", "system"].flatMap((top) => (inside(root, path.join(root, top)) && fs.existsSync(path.join(root, top)) ? fs.readdirSync(path.join(root, top), { recursive: true }).map((f) => path.join(top, f)) : []))
    .filter((f) => LOADED.test(f) && !f.split(path.sep).some((n) => n.startsWith(".")) && !used.has(path.join(root, f)) && fs.statSync(path.join(root, f), { throwIfNoEntry: false })?.isFile())
    .map((f) => f.split(path.sep).join("/")).sort();
}

export const check = (root, project) => together(() => judge(root, project || load(root)));
function judge(root, project) {
  const { items, comments, deleted, approvals, choices } = project;
  const problems = [...project.problems];
  const add = (level, code, target, message, more = {}) => problems.push({ level, code, target, message, ...more });

  for (const i of items) {
    // Only the theme is new: what was approved is still there.
    const byTheme = i.newThemes.length > 0 && approvals[i.target].hash === i.hash && !i.sharedChanged.length;
    if (i.situation === "changed") add("error", "changed_after_approval", i.target, `${i.target} changed after it was approved${i.sharedChanged.length ? `: it uses ${i.sharedChanged.join(", ")}, which changed` : ""}${byTheme ? `: it was approved without the ${i.newThemes.join(" and ")} theme, which the project has now` : ""}. ${byTheme ? "Ask the user to look at it there and to approve it again." : "Put the approved version back and make the change in an alternative, or ask the user to approve it again."}`, byTheme ? { newThemes: i.newThemes } : {});
    if (i.kind === "tokens" || !i.scan.files.length) continue;
    const { anchors } = i.scan;
    for (const a of new Set(anchors.filter((x, n) => anchors.indexOf(x) !== n))) add("error", "repeated_anchor", i.target, `${i.target} has data-mk="${a}" more than once.`);
    if (!anchors.length && !namesByScript(i.scan)) add("warning", "no_anchor", i.target, `${i.target} has no data-mk: comments will not follow its elements.`);
    const defined = definedTokens(i.scan);
    for (const name of neededTokens(i.scan)) if (!defined.has(name)) add("error", "unknown_token", i.target, `${i.target} uses ${name}, which no file it links to defines.`);
    if (i.kind === "screen") for (const id of new Set(i.scan.goes)) if (!items.some((o) => o.board === i.board && o.kind === "screen" && o.id === id)) add("error", "goes_nowhere", i.target, `${i.target} has data-go="${id}", which is not a screen of its board.`);
    const lost = i.notes.filter((n) => n.anchor && !hasAnchor(i.scan, n.anchor));
    if (namesByScript(i.scan)) {
      const names = new Set([...lost.map((n) => n.anchor), ...comments.filter((c) => c.target === i.target && c.status === "open" && c.byScript).map((c) => c.anchor)]);
      if (names.size) add("warning", "made_by_script", i.target, `${i.target} makes elements by script. Look on the canvas if these names are there: ${[...names].join(", ")}.`);
    } else for (const n of lost) add("warning", "note_without_place", i.target, `A behavior note of ${i.target} points to "${n.anchor}", which is not in the screen.`);
  }
  for (const c of comments) if (c.status === "open" && !c.placed && !c.byScript) add("warning", "comment_without_place", c.target, `Comment ${c.id} on ${c.target} points to "${c.anchor}", which is not in the screen.`);
  const there = new Set([...items, ...project.principles].map((i) => i.target));
  for (const p of project.principles) {
    if (p.situation === "changed") add("error", "changed_after_approval", p.target, `The principle "${p.name}" (${p.target}) changed after it was approved. Put the approved words back and write the change as another principle, with "replaces": ["${p.id}"], or ask the user to approve it again.`);
    const lost = p.from.filter((id) => !comments.some((c) => c.id === id) && !deleted.includes(id));
    if (lost.length) add("warning", "principle_without_comment", p.target, `The principle "${p.name}" came from ${lost.join(", ")}, which is not a comment of this project.`);
  }
  if (project.themes.length > 1) {
    const official = items.find((i) => i.target === "system/tokens");
    const values = [...tokenValues(official.scan.css)].map(([name, list]) => [name, list.map(split)]);
    const isDark = ([where, what]) => /dark/i.test(where) || /light-dark\(/i.test(what);
    const alone = values.filter(([, list]) => list.every(([where]) => /dark/i.test(where))).map(([name]) => name);
    if (values.length && !values.some(([, list]) => list.some(isDark))) add("warning", "no_dark", "system", 'The project has a dark theme, and no token has a dark value. Write the dark values in tokens.css, in [data-theme="dark"], with the same names.');
    if (alone.length) add("warning", "one_theme", "system", `${alone.join(", ")} ${alone.length > 1 ? "have" : "has"} a value only in the dark theme. Give ${alone.length > 1 ? "them" : "it"} one in :root too.`);
  }
  const silent = items.filter((i) => i.kind === "component" && !i.alternativeOf && i.meta.name && i.meta.purpose === undefined);
  if (silent.length) add("warning", "no_purpose", "system", `${silent.map((i) => i.target).join(", ")} ${silent.length > 1 ? "do" : "does"} not say what ${silent.length > 1 ? "they are" : "it is"} for. Write "purpose" in item.json, in one line: "muza brief" gives it to who draws.`);
  for (const target of Object.keys(approvals)) if (!there.has(target)) add("warning", "approval_of_nothing", target, `${target} was approved and does not exist any more.`);
  for (const id of Object.keys(choices)) if (!project.proposals.some((p) => p.id === id)) add("warning", "choice_of_nothing", id, `The proposal ${id} was decided and does not exist any more.`);
  for (const id of Object.keys(project.filed)) if (!id.startsWith("~") && !there.has(id) && !project.boards.some((b) => b.id === id)) add("warning", "archive_of_nothing", id, `${id} was archived and does not exist any more.`);
  for (const i of items) for (const d of i.audit?.differences || []) if (d.width && !project.archived.has(i.board) && !i.widths.some((w) => w.width === d.width)) add("warning", "audit_width", i.target, `A difference of ${i.target} is of ${d.width} pixels, where the screen is not shown. The canvas marks it on the first width.`);
  // A size alone is for a proposal. What the user already approved like that stays as it is.
  const alone = items.filter((i) => i.kind === "screen" && i.entry.width !== undefined && !approvals[(i.official || i).target] && !project.archived.has(i.board) && !project.proposals.some((p) => p.id === i.board));
  if (alone.length) add("warning", "one_width", "boards", `${alone.length > 5 ? `${alone.slice(0, 5).map((i) => i.target).join(", ")} and ${alone.length - 5} more are` : `${alone.map((i) => i.target).join(", ")} ${alone.length > 1 ? "are" : "is"}`} shown only in the "width" of board.json. A screen is one page for every width of the project (${project.widths.map((w) => `${w.name} ${w.width}`).join(", ")}): leave "width" out. For a state that exists only in some of them, use "widths": ["${project.widths.at(-1).name}"].`);
  for (const b of project.boards.filter((x) => !x.broken)) {
    const known = new Set(items.filter((i) => i.board === b.id).map((i) => path.basename(i.file)));
    // A screen refused in board.json already has its own error.
    if (!problems.some((p) => p.code === "bad_board" && p.target.split("/")[0] === b.id)) for (const f of fs.readdirSync(b.dir)) if (f.endsWith(".html") && !known.has(f)) add("warning", "unlisted_file", b.id, `boards/${b.id}/${f} is not in board.json, so nobody sees it.`);
  }
  for (const f of unused(project)) add("warning", "unused_file", f.split("/").slice(f.startsWith("boards/") ? 1 : 0, 2).join("/"), `No screen or component uses ${f}. Remove it, unless a script puts its name together.`);
  // What is in the archive is only checked when it comes back.
  const kept = problems.filter((p) => ["bad_group", "archive_of_nothing"].includes(p.code) || !project.archived.has(p.target.split("/")[0]));
  const of = (level) => kept.filter((p) => p.level === level).map(({ level: _, ...p }) => p);
  return { errors: of("error"), warnings: of("warning") };
}

// What the agent has to know before it draws: a summary with the paths, and never the content of the files.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fail } from "./store.mjs";
import { load, notesOf } from "./project.mjs";
import { nameOf, optionNamed } from "./proposals.mjs";
import { PRINCIPLES } from "./principles.mjs";
import { tokenValues } from "./scan.mjs";
import { groups, placeName, split } from "./specimen.mjs";

const T = { dark: "dark", light: "light" };
const GUIDE = fileURLToPath(new URL("../../references/design.md", import.meta.url));
const FORMAT = fileURLToPath(new URL("../../references/format.md", import.meta.url));
export const sizes = (widths) => widths.map((w) => `${w.name} ${w.width}`.trim()).join(", ");
export const themesOf = (themes) => (themes.length > 1 ? "light and dark" : `only ${themes[0]}`);
const short = (s, most = 200) => (s.length > most ? `${s.slice(0, most - 1)}…` : s).replace(/\s+/g, " ");

function placeOf(project, name) {
  if (!name) return {};
  const change = project.proposals.find((p) => p.id === name) || optionNamed(project, name)?.p;
  if (change) return { proposal: change };
  if (name === "system" || name.startsWith("system/")) {
    if (name === "system" || name === PRINCIPLES || [...project.items, ...project.principles].some((i) => i.target === name)) return { system: name };
  }
  const board = project.boards.find((b) => b.id === name || project.items.some((i) => i.target === name && i.board === b.id));
  const proposal = board && project.proposals.find((p) => p.id === board.id);
  return proposal ? { proposal } : board ? { board } : fail(`There is no "${name}". Boards and proposals: ${[...project.boards.map((b) => b.id), "system"].join(", ")}. For one that does not exist yet, use muza brief alone.`);
}

export function brief(root, name = "") {
  const project = load(root);
  const { items, principles, comments, archived, filed, proposals } = project;
  const { proposal, board, system } = placeOf(project, name);
  const rel = (f) => path.relative(root, f).split(path.sep).join("/");
  const own = (i) => i.scan.files.filter((f) => f !== i.file && f.startsWith(i.dir + path.sep)).map(rel);

  const official = items.find((i) => i.target === "system/tokens");
  const css = official.scan.files.length ? fs.readFileSync(official.file, "utf8") : "";
  const values = tokenValues(css);
  const foundations = groups(css, "Tokens").map((g) => ({ group: g.title, tokens: g.names.map((n) => {
    const all = values.get(n) || [];
    return { name: n, values: all.map((v) => ({ in: placeName(split(v)[0], all, T), value: split(v)[1] })) };
  }) }));
  const components = items.filter((i) => i.kind === "component" && !i.alternativeOf).map((i) => ({ target: i.target, name: i.name, situation: i.situation, purpose: i.meta.purpose || null, page: rel(i.file), files: own(i) }));
  const refused = [...archived].filter((id) => filed[id]?.why && proposals.some((p) => p.id === id)).map((id) => ({ id, name: proposals.find((p) => p.id === id).name, why: filed[id].why }));

  const screenOf = (i) => ({ target: i.target, name: i.name, situation: i.situation, file: rel(i.file), alternativeOf: i.alternativeOf || null, widths: i.widths, only: i.only, notes: notesOf(project, i).map(({ anchor, title, trigger, effect, duration, curve }) => ({ anchor, title, trigger, effect, duration, curve })) });
  // Files that more than one screen uses, out of the Design System: a change in one of them reaches all of these.
  const sharedBy = (list) => {
    const users = new Map();
    for (const i of list) for (const f of i.scan.files) if (f !== i.file && rel(f).startsWith("boards/")) users.set(f, [...(users.get(f) || []), i.target]);
    return [...users].filter(([, by]) => by.length > 1).map(([f, by]) => ({ file: rel(f), usedBy: by }));
  };
  const talk = (covers) => comments.filter((c) => covers(c) && (c.status === "open" || c.pending)).map((c) => ({ id: c.id, target: c.target, anchor: c.anchor, text: c.text, waitsFor: c.waitsFor }));
  const place = board ? { id: board.id, kind: "board", name: board.name, archived: archived.has(board.id), screens: items.filter((i) => i.board === board.id).map(screenOf), shared: sharedBy(items.filter((i) => i.board === board.id)), comments: talk((c) => c.board === board.id || c.place === board.id) }
    : proposal ? { id: proposal.id, kind: "proposal", name: proposal.name, archived: archived.has(proposal.id), chosen: proposal.choice ? nameOf(proposal, proposal.choice.round, proposal.choice.option) : null, said: proposal.choice?.said || null,
      rounds: proposal.rounds.map((r, n) => r.options.map((o, k) => ({ as: nameOf(proposal, n, k), name: o.name, asks: o.change ? "approve" : "choose", screens: o.items.map((i) => ({ target: i.target, file: rel(i.file), replaces: i.official?.target || null })) }))),
      shared: sharedBy([...new Set(proposal.rounds.flatMap((r) => r.options.flatMap((o) => o.items)))]), comments: talk((c) => c.place === proposal.id || c.board === proposal.id) }
    : system ? { id: system, kind: "system", comments: talk((c) => (system === "system" ? c.board === "system" : c.target === system || (system === PRINCIPLES && c.place === PRINCIPLES))) } : null;

  const words = (p) => ({ target: p.target, name: p.name, text: p.text, where: p.where || null });
  const data = {
    principles: { approved: principles.filter((p) => p.situation === "approved").map(words), waiting: principles.filter((p) => ["draft", "changed"].includes(p.situation)).map((p) => ({ ...words(p), situation: p.situation })), discarded: principles.filter((p) => p.filed && !p.filed.instead).map((p) => ({ ...words(p), why: p.filed.why || null })) },
    widths: project.widths, ...(project.themes.length ? { themes: project.themes } : {}), foundations: { file: rel(official.file), situation: official.situation, groups: foundations }, components, refused, place,
  };
  return { data, text: textOf(data, name) };
}

const MARK = { draft: "draft", approved: "approved", changed: "changed after the approval" };
function textOf({ principles, widths, themes, foundations, components, refused, place }, name) {
  const out = [];
  const part = (title, lines) => { if (lines.length) out.push(...(out.length ? [""] : []), title, ...lines); };
  const rule = (p) => `  ${p.name}${p.where ? ` (${p.where})` : ""}: ${p.text}`;
  part("Principles the user approved: follow them", principles.approved.length ? principles.approved.map(rule) : ["  none yet"]);
  part("Principles that wait for the user: they do not hold yet", principles.waiting.map((p) => `${rule(p)} [${p.target}${p.situation === "changed" ? ", changed after the approval" : ""}]`));
  part("Principles the user discarded: do not write them again", principles.discarded.map((p) => `${rule(p)}${p.why ? ` Why: ${short(p.why)}` : ""}`));
  part("Widths", [`  ${sizes(widths)}. A screen is one page that works in all of them.`]);
  if (themes) part("Themes", [themes.length > 1 ? `  ${themesOf(themes)}. A screen is one page that works in both, with the colors of the tokens.` : `  ${themesOf(themes)}.`]);
  const value = (t) => `${t.name} ${t.values.map((v) => `${v.in ? `${v.in} ` : ""}${v.value}`).join(" / ")}`;
  part(`Foundations: .muza/${foundations.file} (${MARK[foundations.situation]}). Use the names`, foundations.groups.length ? foundations.groups.map((g) => `  ${g.group}: ${g.tokens.map(value).join("; ")}`) : ["  empty"]);
  const component = (c) => `  ${c.name}: ${c.purpose || "it does not say what it is for"} · .muza/${c.page}${c.files.length ? `; link ${c.files.map((f) => f.split("/").slice(2).join("/")).join(", ")}` : ""}${c.situation === "changed" ? " (changed after the approval)" : ""}`;
  part("Components the user approved: use them before you draw another", components.filter((c) => c.situation === "approved").map(component));
  part("Components in draft", components.filter((c) => c.situation !== "approved").map(component));
  if (!components.length) part("Components", ["  none yet"]);
  part("Proposals the user archived: do not come back with the same idea", refused.map((p) => `  ${p.name}: ${short(p.why)}`));

  if (place?.archived) part(`${place.id} is in the archive`, ["  It is only for reading, until the user brings it back."]);
  if (place?.screens) part(`Screens of ${place.name}`, place.screens.length ? place.screens.flatMap((s) => [`  ${s.name}: .muza/${s.file} · ${MARK[s.situation]}${s.alternativeOf ? ` · alternative of ${s.alternativeOf}` : ""}${s.only.length ? ` · only ${s.only.join(", ")}` : ""}`]) : ["  none yet"]);
  if (place?.screens) {
    const notes = new Map();
    for (const s of place.screens) for (const n of s.notes) notes.set(`${n.anchor} ${n.title}`, n);
    part("Notes of behavior", [...notes.values()].map((n) => `  ${n.title}${n.anchor ? ` (${n.anchor})` : ""}: ${n.trigger} → ${n.effect}${n.duration ? `, ${n.duration}` : ""}${n.curve ? `, ${n.curve}` : ""}`));
  }
  if (place?.rounds) {
    part(`Rounds of ${place.name}`, place.rounds.flatMap((r, n) => [`  Round ${n + 1}`, ...r.map((o) => `    ${o.as} ${o.name}${o.as === place.chosen ? ` · chosen by the user${place.said ? `: ${short(place.said)}` : ""}` : ""} · ${o.screens.map((s) => `.muza/${s.file}${s.replaces ? ` in place of ${s.replaces}` : ""}`).join(", ")}`)]));
  }
  part("Files that several screens use: a change in one reaches all of these", (place?.shared || []).map((f) => `  .muza/${f.file}: ${f.usedBy.join(", ")}`));
  part("Comments", (place?.comments || []).map((c) => `  ${c.id} · ${c.target}${c.anchor ? ` · ${c.anchor}` : ""} · waits for the ${c.waitsFor}: ${short(c.text)}`));

  const target = !name ? "<board>" : place.kind === "system" ? (place.id.startsWith(PRINCIPLES) ? "system" : place.id) : place.id;
  const steps = [
    ...(name ? [] : [["Start with a proposal", "what is new, and the user did not choose yet, is two or three options in a proposal; the screens come after the choice"]]),
    [`Read ${GUIDE}`, "how to decide what to draw; the files are as in " + FORMAT],
    [`muza shot ${target.startsWith("~") ? target.slice(1) : target}`, `look at it in every width${themes?.length > 1 ? " and in both themes" : ""} before the user does; --hover, --focus and --click show the states`],
    ["muza check", "what is wrong in the files"],
    ['muza comment <id> --reply "…"', "answer each comment you worked on"],
    [`.muza/${PRINCIPLES}.json`, "a request that holds for the whole project becomes a principle here, as a draft; tell the user"],
  ];
  part("The work, in this order", steps.map(([what, why]) => `  ${what}: ${why}`));
  return out.join("\n");
}

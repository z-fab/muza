import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { MuzaError, fail, findRoot } from "./store.mjs";
import { affects, load } from "./project.mjs";
import { check } from "./check.mjs";
import { addComment, approve, changeComment, init } from "./actions.mjs";
import { letter, nameOf } from "./proposals.mjs";
import { open, running } from "./open.mjs";
import { shot } from "./shot.mjs";

const text = { type: "string" };
const flag = { type: "boolean" };
const many = { type: "string", multiple: true };
const looks = (m) => `at ${m.x},${m.y}, ${m.width}×${m.height}; ${m.font}; color ${m.color}; background ${m.background}; margin ${m.margin}; padding ${m.padding}; gap ${m.gap}; radius ${m.radius}`;
export const COMMANDS = {
  init: { usage: "[--lang en|pt]", about: "create .muza/ in this folder; what exists stays", options: { lang: text } },
  open: { usage: "[--no-browser]", about: "show the canvas in the browser; keeps running, so start it in the background", options: { "no-browser": flag } },
  shot: { usage: "<board>[/<screen>] | system[/<item>] [--click <name>]… [--hover <name>] [--focus <name>] [--scroll <name>|<pixels>] [--at <ms>,<ms>…] [--element <name>] [--width <pixels>] [--dark] [--reduced-motion] [--out <folder>] | <address of the app> [--width <pixels>] [--scroll <pixels>] [--dark] [--reduced-motion] [--out <folder>]", about: "pictures in real size for the agent to look at, with what went wrong; the names are data-mk", args: 1, options: { width: text, click: many, hover: text, focus: text, element: text, scroll: text, at: text, dark: flag, "reduced-motion": flag, out: text } },
  status: { usage: "[<board>|system]", about: "what waits for the user and for the agent; with a board, its open comments", args: "?", options: {} },
  comment: { usage: '<id> [--reply "…"] [--resolve | --reopen] | <board>/<screen> --ask "…" [--on <name>]', about: "answer a comment, or ask the user something on a screen; the name is a data-mk", args: 1, options: { ask: text, on: text, reply: text, resolve: flag, reopen: flag } },
  approve: { usage: '<board>/<screen> | system/<item> | <proposal>/<letter> --user-said "…"', about: "record the approval of the user, or the option they chose in a proposal: trip/A is of the last round, trip/1A of the first", args: 1, options: { "user-said": text } },
  check: { usage: "", about: "everything that is wrong in .muza/", options: {} },
};
const usage = (name) => `Usage: muza ${name} ${COMMANDS[name].usage}\n${COMMANDS[name].about}`;
const help = () => ["muza <command> [--repo <folder>] [--json]", "", ...Object.entries(COMMANDS).map(([n, c]) => `${n.padEnd(8)} ${c.usage}\n         ${c.about}`)].join("\n");

const DECISION = { app: "fix the app", design: "change the design" };
const MARK = { draft: "draft", approved: "approved", changed: "changed after the approval" };
function status(root, board) {
  const project = load(root);
  if (board && board !== "system" && !project.boards.some((b) => b.id === board)) fail(`There is no board "${board}". Boards: ${["system", ...project.boards.map((b) => b.id)].join(", ")}.`);
  const { archived } = project;
  const isProposal = (id) => project.proposals.some((p) => p.id === id);
  const items = project.items.filter((i) => (board ? i.board === board : !archived.has(i.board) && !isProposal(i.board))).map((i) => ({
    target: i.target, name: i.name, kind: i.kind, situation: i.situation, alternativeOf: i.alternativeOf || null, audit: i.audit || null,
    ...(i.kind === "screen" ? {} : { affects: affects(project, i.target) }),
  }));
  const comments = project.comments.filter((c) => c.status === "open" && (board ? c.board === board : !archived.has(c.board)))
    .map(({ id, by = "user", target, anchor, at, text: said, steps = [], replies = [], placed, byScript, waitsFor }) => ({ id, by, target, anchor, at, text: said, steps, replies, placed, byScript, waitsFor }));
  const { errors, warnings } = check(root, project);

  const line = (i) => [`  ${i.target}: ${MARK[i.situation]}`, i.alternativeOf && `alternative of ${i.alternativeOf}`, i.audit && (i.audit.conforms ? "conforms" : `does not conform (${i.audit.differences.length})`),
    i.situation !== "approved" && i.affects?.length && `affects ${i.affects.join(", ")}`].filter(Boolean).join(" · ");
  const talk = (c) => [`  ${c.id} · ${c.target} · ${c.anchor || "no element"}${c.placed ? "" : c.byScript ? " (made by a script)" : " (no place)"} · waits for the ${c.waitsFor}`, ...(c.steps.length ? [`    seen after: ${c.steps.map(step).join(", ")}`] : []), `    ${c.by}: ${c.text}`, ...c.replies.map((r) => `    ${r.by}: ${r.text}`)].join("\n");
  const step = (s) => `${s.kind === "fill" ? "filled" : "clicked"} ${s.label ? JSON.stringify(s.label) : "an element"}${s.name ? ` (${s.name})` : ""}${s.times > 1 ? `, ${s.times} times` : ""}`;
  // An alternative waits inside its proposal.
  const waiting = items.filter((i) => (i.situation !== "approved" && !i.alternativeOf) || i.audit?.conforms === false);
  const proposals = project.proposals.filter((p) => (board ? p.id === board || p.rounds.some((r) => r.options.some((o) => o.items.some((i) => i.board === board))) : !archived.has(p.id))).map((p) => ({
    id: p.implicit ? null : p.id, name: p.name, round: p.rounds.length, decided: p.choice ? { option: nameOf(p, p.choice.round, p.choice.option), at: p.choice.at, said: p.choice.said || null } : null,
    options: (p.rounds.at(-1)?.options || []).map((o, n) => ({ letter: letter(n), name: o.name, asks: o.change ? "approve" : "choose", as: p.implicit ? o.items[0].target : nameOf(p, p.rounds.length - 1, n), screens: o.items.map((i) => i.target) })),
  }));
  const offer = (p) => [`  ${p.name}${p.round > 1 ? `, round ${p.round}` : ""}${p.decided ? `: decided, ${p.decided.option}${p.decided.said ? ` · user: ${p.decided.said}` : ""}` : ""}`, ...p.options.map((o) => `    ${o.letter} ${o.name} · ${o.screens.join(", ")} · to ${o.asks}: ${o.as}`)].join("\n");
  const out = [];
  if (board) out.push(archived.has(board) ? `${board} (archived)` : board, ...items.flatMap((i) => [line(i), ...(i.audit?.differences || []).filter((d) => !d.repeats).map((d) => `    ${d.title ? `${d.title}: ` : ""}${d.expected} → ${d.found}${d.anchor ? ` (${d.anchor})` : ""}${d.also.length ? `, also in ${d.also.join(", ")}` : ""}: ${DECISION[d.decision] || "not decided by the user"}`)]));
  else out.push(`${project.boards.filter((b) => !archived.has(b.id) && !isProposal(b.id)).length} boards, ${items.length} items, ${items.filter((i) => i.situation === "approved").length} approved${archived.size ? `. In the archive: ${[...archived].join(", ")}` : ""}`, ...(waiting.length ? ["", "Waits for the user", ...waiting.map(line)] : []));
  const offers = proposals.filter((p) => board || !p.decided);
  if (offers.length) out.push("", board ? "Proposals" : "Proposals: the user decides", ...offers.map(offer));
  if (comments.length && board) out.push("", "Open comments", ...comments.map(talk));
  if (comments.length && !board) {
    out.push("", "Open comments");
    for (const b of new Set(comments.map((c) => c.target.split("/")[0]))) {
      const own = comments.filter((c) => c.target.startsWith(`${b}/`));
      out.push(`  ${b}: ${own.filter((c) => c.waitsFor === "agent").length} for the agent, ${own.filter((c) => c.waitsFor === "user").length} for the user`);
    }
  }
  if (errors.length) out.push("", `${errors.length} error(s): run muza check`);
  return { data: { groups: project.groups, archived: [...archived], items, proposals, comments, errors: errors.length, warnings: warnings.length }, text: out.join("\n") };
}

const approved = (r) => [`${r.target} is approved.`, r.replaced && `${r.replaced} took its place.`, r.kept && `The previous version was not in git; it is in ${r.kept}.`, r.notApprovedYet.length && `It uses items that are not approved yet: ${r.notApprovedYet.join(", ")}.`, r.unused.length && `Nothing uses these files any more: ${r.unused.join(", ")}.`].filter(Boolean).join("\n");
const RUN = {
  init: (folder, _, v) => {
    const r = init(folder, { lang: v.lang });
    const app = r.interface && `\nThis project already has an interface${r.interface.libraries.length ? ` (${r.interface.libraries.join(", ")})` : ""}${r.interface.folders.length ? `, in ${r.interface.folders.join(", ")}` : ""}. So system/tokens.css is empty: fill it with the values of the app, as in references/existing-app.md of the plugin.`;
    return { data: r, text: `${r.created.length ? `Created in ${r.root}: ${r.created.join(", ")}.` : `${r.root} was already there.`}${app || ""}\nTo help agents without this plugin, add to AGENTS.md: "The design of this project is in .muza/ (HTML files; approvals.json says what the user approved)."` };
  },
  open: async (root, _, v) => {
    const r = await open(root, { browser: !v["no-browser"] });
    return { data: r, text: `${r.url}\n${r.reused ? "The canvas was already open." : "The canvas is open while this command runs."}${r.replaced ? (r.left ? " It took the place of the one of another version of Muza: open pages ask to reload." : " Another one, of an older version of Muza, is still open: close it.") : ""}${r.busy ? ` Another program uses the port ${r.busy}, so the address is not the usual one this time.` : ""}\nTell the user this address.` };
  },
  shot: async (root, [target], v) => {
    const r = await shot(root, target, v);
    const lines = r.shots.flatMap((s) => [`${s.target}${s.at === undefined ? "" : ` at ${s.at} ms`}${s.file ? ` ${s.width}×${s.height}: ${s.file}` : ": no picture"}`, ...(s.measures ? [`  ${looks(s.measures)}`] : []), ...s.problems.map((p) => `  - ${p}`)]);
    // It arrives when the agent is about to show the work, also when what it read at the start is no longer with it.
    const guide = `Before you show it to the user: go through "Before you show it" in ${fileURLToPath(new URL("../../references/design.md", import.meta.url))}, fix what you find, and say in one line what you fixed.`;
    return { data: r, text: [...lines, ...(!r.kept && r.shots.some((s) => s.file) ? ["", "Delete each picture after you look at it."] : []), ...(r.design ? [...(r.kept ? [""] : []), guide] : [])].join("\n"), code: r.shots.every((s) => s.file) ? 0 : 1 };
  },
  status: async (root, [board]) => {
    const { data, text: said } = status(root, board);
    const canvas = await running(root);
    return { data: { canvas: canvas?.url || null, ...data }, text: `${canvas ? `Canvas: ${canvas.url}` : "The canvas is closed. To open it: muza open"}\n\n${said}` };
  },
  comment: (root, [id], v) => {
    if (v.ask !== undefined) {
      if (v.reply !== undefined || v.resolve || v.reopen) fail("--ask starts a conversation: use it alone, with --on if it is about an element.");
      const c = addComment(root, { target: id, anchor: v.on || "", at: [1, 0], text: v.ask, by: "agent" });
      return { data: { comment: c }, text: `Asked the user on ${id}: ${c.id}.` };
    }
    if (v.on !== undefined) fail("--on goes with --ask.");
    const c = changeComment(root, id, v);
    return { data: { comment: c }, text: `Comment ${id}: ${c.status}.` };
  },
  approve: (root, [target], v) => {
    const r = approve(root, target, { said: v["user-said"] });
    if (r.proposal) return { data: r, text: [`${r.option} (${r.name}) is the choice of the user.`, ...(r.approved.length ? r.approved.map(approved) : ["Now make its components and screens: they start as drafts."])].join("\n") };
    return { data: r, text: approved(r) };
  },
  check: (root) => {
    const { errors, warnings } = check(root);
    const list = (title, l) => (l.length ? ["", title, ...l.map((p) => `  - ${p.message}`)] : []);
    return { data: { errors, warnings }, text: [`${errors.length} error(s), ${warnings.length} warning(s)`, ...list("Errors", errors), ...list("Warnings", warnings)].join("\n"), code: errors.length ? 1 : 0 };
  },
};

export const version = () => JSON.parse(fs.readFileSync(new URL("../../.claude-plugin/plugin.json", import.meta.url), "utf8")).version;

export async function main(argv, { out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s) } = {}) {
  const asJson = argv.includes("--json");
  try {
    const [name, ...rest] = argv;
    if (!name || ["help", "--help", "-h"].includes(name)) return out(`${help()}\n`), 0;
    if (["--version", "-v"].includes(name)) return out(`${version()}\n`), 0;
    if (!Object.hasOwn(COMMANDS, name)) fail(`Unknown command "${name}". Commands: ${Object.keys(COMMANDS).join(", ")}.`);
    const command = COMMANDS[name];
    let parsed;
    try {
      parsed = parseArgs({ args: rest, allowPositionals: true, options: { ...command.options, repo: text, json: flag, help: flag } });
    } catch (error) {
      fail(`${error.message}\n${usage(name)}`);
    }
    const { values, positionals } = parsed;
    if (values.help) return out(`${usage(name)}\n`), 0;
    const wanted = command.args ?? 0;
    if (wanted === "?" ? positionals.length > 1 : positionals.length !== wanted) fail(usage(name));
    const folder = path.resolve(values.repo || process.cwd());
    if (!fs.existsSync(folder)) fail(`The folder ${folder} does not exist.`);
    const where = name === "init" ? folder : findRoot(folder) || fail("There is no .muza/ here. Create it with: muza init");
    const result = await RUN[name](where, positionals, values);
    out(asJson ? `${JSON.stringify({ ok: !result.code, ...result.data }, null, 2)}\n` : `${result.text}\n`);
    return result.code || 0;
  } catch (error) {
    const known = error instanceof MuzaError;
    if (asJson) out(`${JSON.stringify({ ok: false, error: error.message }, null, 2)}\n`);
    else err(`${known ? error.message : error.stack}\n`);
    return known ? 1 : 2;
  }
}

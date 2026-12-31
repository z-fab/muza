import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { MuzaError, fail, findRoot } from "./store.mjs";
import { affects, load } from "./project.mjs";
import { check } from "./check.mjs";
import { addComment, approve, archive, changeComment, init, undo } from "./actions.mjs";
import { brief, sizes, themesOf } from "./brief.mjs";
import { isPrinciple, PRINCIPLES } from "./principles.mjs";
import { letter, nameOf } from "./proposals.mjs";
import { open, running } from "./open.mjs";
import { shot } from "./shot.mjs";

const text = { type: "string" };
const flag = { type: "boolean" };
const many = { type: "string", multiple: true };
const looks = (m) => `at ${m.x},${m.y}, ${m.width}×${m.height}; ${m.font}; color ${m.color}; background ${m.background}; margin ${m.margin}; padding ${m.padding}; gap ${m.gap}; radius ${m.radius}`;
export const COMMANDS = {
  init: { usage: "[--lang en|pt] [--widths \"Desktop 1440, Mobile 390\"] [--themes light|dark|light,dark]", about: "create .muza/ in this folder, with the widths and the themes where every screen is shown; what exists stays", options: { lang: text, widths: text, themes: text } },
  brief: { usage: "[<board> | <proposal> | system]", about: "before you draw or change anything: principles, foundations, components, and what there is in that place", args: "?", options: {} },
  open: { usage: "[--no-browser]", about: "show the canvas in the browser; keeps running, so start it in the background", options: { "no-browser": flag } },
  shot: { usage: "<board>[/<screen>] | system[/<item>] [--click <name>]… [--hover <name>] [--focus <name>] [--scroll <name>|<pixels>] [--at <ms>,<ms>…] [--element <name>] [--width <pixels>] [--dark] [--reduced-motion] [--out <folder>] | <address of the app> [--width <pixels>] [--scroll <pixels>] [--dark] [--reduced-motion] [--out <folder>]", about: "pictures in real size for the agent to look at, in each theme of the project, with what went wrong; the names are data-mk. --dark takes only the dark ones", args: 1, options: { width: text, click: many, hover: text, focus: text, element: text, scroll: text, at: text, dark: flag, "reduced-motion": flag, out: text } },
  status: { usage: "[<board>|system]", about: "what waits for the user and for the agent; with a board, its open comments", args: "?", options: {} },
  comment: { usage: '<id> [--reply "…"] [--resolve | --reopen] | <board>/<screen> --ask | --changed "…" [--on <name>] | <board> | <proposal>[/<letter>] --ask "…"', about: "answer a comment, or ask the user something on a screen, or on a whole board, proposal or option; or say what changed on an element, when no comment asked for it. The name is a data-mk", args: 1, options: { ask: text, changed: text, on: text, reply: text, resolve: flag, reopen: flag } },
  approve: { usage: '<board>/<screen> | system/<item> | <proposal>/<letter> --user-said "…" | <board> | <proposal> --archive [--why "…"] --user-said "…" | <any of them> --undo --user-said "…"', about: "record the approval of the user, or the option they chose in a proposal: trip/A is of the last round, trip/1A of the first; or what they archived, with the reason; or take back the last of these. A principle is system/principles/<id>, and --archive discards it", args: 1, options: { "user-said": text, archive: flag, why: text, undo: flag } },
  check: { usage: "", about: "everything that is wrong in .muza/", options: {} },
};
const usage = (name) => `Usage: muza ${name} ${COMMANDS[name].usage}\n${COMMANDS[name].about}`;
const help = () => ["muza <command> [--repo <folder>] [--json]", "", ...Object.entries(COMMANDS).map(([n, c]) => `${n.padEnd(8)} ${c.usage}\n         ${c.about}`)].join("\n");

const DECISION = { app: "fix the app", design: "change the design" };
const MARK = { draft: "draft", approved: "approved", changed: "changed after the approval", discarded: "discarded" };
function status(root, board) {
  const project = load(root);
  const told = ({ id, by = "user", target, place, proposal, anchor, at, width, theme, text: said, steps = [], replies = [], placed, byScript, waitsFor, whole }) => ({ id, by, target: proposal && place.startsWith("~") ? place : target, ...(whole ? { whole } : { anchor, at, ...(width ? { width } : {}), ...(theme ? { theme } : {}) }), text: said, steps, replies, placed, byScript, waitsFor });
  // A change that no board lists has the name of its place: "~home/desktop".
  const change = project.proposals.find((p) => p.implicit && p.id === board);
  const members = change && change.rounds[0].options.flatMap((o) => o.items);
  if (board && !change && board !== "system" && !project.boards.some((b) => b.id === board)) fail(`There is no board "${board}". Boards: ${["system", ...project.boards.map((b) => b.id)].join(", ")}.`);
  const { archived } = project;
  const isProposal = (id) => project.proposals.some((p) => p.id === id);
  const items = project.items.filter((i) => (change ? members.includes(i) || members[0].official === i : board ? i.board === board : !archived.has(i.board) && !isProposal(i.board))).map((i) => ({
    target: i.target, name: i.name, kind: i.kind, situation: i.situation, alternativeOf: i.alternativeOf || null, widths: i.widths, ...(i.only.length ? { only: i.only } : {}), ...(i.same ? { same: true } : {}), audit: i.audit || null,
    ...(i.kind === "screen" ? {} : { affects: affects(project, i.target) }),
  }));
  const comments = project.comments.filter((c) => c.status === "open" && (board ? c.board === board || c.place === board : !archived.has(c.board) && !archived.has(c.place)))
    .map(told);
  // What a decision closed before the agent answered comes also from the archive and from what was decided.
  const pending = project.comments.filter((c) => c.pending && (!board || c.board === board || c.place === board)).map((c) => ({ ...told(c), closed: c.closed.by }));
  const changes = project.changes.filter((c) => board && c.status === "open" && (c.board === board || c.place === board)).map(({ id, target, anchor, text: said, created }) => ({ id, target, anchor, text: said, created }));
  const { errors, warnings } = check(root, project);
  const principles = board && board !== "system" ? [] : project.principles.filter((p) => board || ["draft", "changed"].includes(p.situation)).map((p) => ({ target: p.target, name: p.name, text: p.text, where: p.where || null, situation: p.situation, replaces: p.replaces }));

  const line = (i) => [`  ${i.target}: ${MARK[i.situation]}`, i.alternativeOf && `alternative of ${i.alternativeOf}`, i.only?.length && `only ${i.only.join(", ")}`, i.audit && (i.audit.conforms ? "conforms" : `does not conform (${i.audit.differences.length})`),
    i.situation !== "approved" && i.affects?.length && `affects ${i.affects.join(", ")}`].filter(Boolean).join(" · ");
  const talk = (c) => [`  ${c.id} · ${c.target} · ${c.whole ? "the whole" : c.anchor || "no element"}${c.width ? ` at ${c.width}` : ""}${c.theme ? ` in the ${c.theme} theme` : ""}${c.placed ? "" : c.byScript ? " (made by a script)" : " (no place)"} · waits for the ${c.waitsFor}`, ...(c.steps.length ? [`    seen after: ${c.steps.map(step).join(", ")}`] : []), `    ${c.by}: ${c.text}`, ...c.replies.map((r) => `    ${r.by}: ${r.text}`)].join("\n");
  const step = (s) => `${s.kind === "fill" ? "filled" : "clicked"} ${s.label ? JSON.stringify(s.label) : "an element"}${s.name ? ` (${s.name})` : ""}${s.times > 1 ? `, ${s.times} times` : ""}`;
  // An alternative waits inside its proposal.
  const waiting = items.filter((i) => (i.situation !== "approved" && !i.alternativeOf) || i.audit?.conforms === false);
  const proposals = project.proposals.filter((p) => (change ? p === change : board ? p.id === board || p.rounds.some((r) => r.options.some((o) => o.items.some((i) => i.board === board))) : !archived.has(p.id))).map((p) => ({
    id: p.implicit ? null : p.id, name: p.name, round: p.rounds.length, decided: p.choice ? { option: nameOf(p, p.choice.round, p.choice.option), at: p.choice.at, said: p.choice.said || null } : null,
    options: (p.rounds.at(-1)?.options || []).map((o, n) => ({ letter: letter(n), name: o.name, asks: o.change ? "approve" : "choose", as: p.implicit ? o.items[0].target : nameOf(p, p.rounds.length - 1, n), screens: o.items.map((i) => i.target) })),
  }));
  const offer = (p) => [`  ${p.name}${p.round > 1 ? `, round ${p.round}` : ""}${p.decided ? `: decided, ${p.decided.option}${p.decided.said ? ` · user: ${p.decided.said}` : ""}` : ""}`, ...p.options.map((o) => `    ${o.letter} ${o.name} · ${o.screens.join(", ")} · to ${o.asks}: ${o.as}`)].join("\n");
  const why = (id) => (archived.has(id) && project.filed[id]?.why ? `: ${JSON.stringify(project.filed[id].why)}` : "");
  const HOW = { approve: "approved", choose: "chose", archive: "archived" };
  const out = [];
  if (board) out.push(archived.has(board) ? `${board} (archived)${why(board)}` : board, ...items.flatMap((i) => [line(i), ...(i.audit?.differences || []).filter((d) => !d.repeats).map((d) => `    ${d.title ? `${d.title}: ` : ""}${d.expected} → ${d.found}${d.anchor ? ` (${d.anchor})` : ""}${d.width ? ` at ${d.width}` : ""}${d.theme ? ` in the ${d.theme} theme` : ""}${d.also.length ? `, also in ${d.also.join(", ")}` : ""}: ${DECISION[d.decision] || "not decided by the user"}`)]));
  else out.push(`${project.boards.filter((b) => !archived.has(b.id) && !isProposal(b.id)).length} boards, ${items.length} items, ${items.filter((i) => i.situation === "approved").length} approved${archived.size ? `. In the archive: ${[...archived].map((id) => `${id}${why(id)}`).join(", ")}` : ""}`, `Every screen is shown in ${sizes(project.widths)}${project.themes.length ? `, ${themesOf(project.themes)}` : ""}`, ...(waiting.length ? ["", "Waits for the user", ...waiting.map(line)] : []));
  if (principles.length) out.push("", board ? "Principles" : "Principles: the user approves or discards", ...principles.map((p) => `  ${p.target}: ${MARK[p.situation]} · ${p.name}${p.where ? ` (${p.where})` : ""}: ${p.text}`));
  const offers = proposals.filter((p) => board || !p.decided);
  if (offers.length) out.push("", board ? "Proposals" : "Proposals: the user decides", ...offers.map(offer));
  if (comments.length && board) out.push("", "Open comments", ...comments.map(talk));
  if (comments.length && !board) {
    out.push("", "Open comments");
    const boardOf = (c) => c.target.replace("~", "").split("/")[0];
    for (const b of new Set(comments.map(boardOf))) {
      const own = comments.filter((c) => boardOf(c) === b);
      out.push(`  ${b}: ${own.filter((c) => c.waitsFor === "agent").length} for the agent, ${own.filter((c) => c.waitsFor === "user").length} for the user`);
    }
  }
  if (pending.length) out.push("", "Closed by a decision of the user, and still for you to take into account: then answer, and they stay closed", ...pending.map((c) => `${talk(c).replace(/ · waits for the agent/, ` · closed when the user ${HOW[c.closed]}`)}`));
  if (changes.length) out.push("", "What you said that changed, not seen by the user yet", ...changes.map((c) => `  ${c.target} · ${c.anchor || "no element"}: ${c.text}`));
  if (errors.length) out.push("", `${errors.length} error(s): run muza check`);
  return { data: { widths: project.widths, ...(project.themes.length ? { themes: project.themes } : {}), groups: project.groups, archived: [...archived], reasons: Object.fromEntries([...archived].filter((id) => project.filed[id]?.why).map((id) => [id, project.filed[id].why])), items, principles, proposals, comments, pending, ...(board ? { changes } : {}), errors: errors.length, warnings: warnings.length }, text: out.join("\n") };
}

const approved = (r) => [`${r.target} is approved.`, r.replaced && `${r.replaced} took its place.`, r.kept && `The previous version was not in git; it is in ${r.kept}.`, r.notApprovedYet.length && `It uses items that are not approved yet: ${r.notApprovedYet.join(", ")}.`, r.unused.length && `Nothing uses these files any more: ${r.unused.join(", ")}.`].filter(Boolean).join("\n");
const resolved = (r) => (r.closed ? `It resolved ${r.closed} open comment(s). muza status shows the ones you did not answer yet.` : "");
// It arrives when the agent has just answered the user, which is when a principle is born.
function general({ principles }, target) {
  if (isPrinciple(target)) return `It is about a principle. In draft, change its words in .muza/${PRINCIPLES}.json. Approved, write another one there with "replaces", and it waits for the user.`;
  const list = (title, own) => own.length && `${title}: ${own.map((p) => p.name).join("; ")}.`;
  return [`Does this request hold for the whole project? If it repeats another one, or is about how the product should be and not only this place, write it as a principle in .muza/${PRINCIPLES}.json, with this comment in "from", and tell the user.`,
    list("There are", principles.filter((p) => !p.filed)), list("Discarded by the user", principles.filter((p) => p.filed && !p.filed.instead))].filter(Boolean).join("\n");
}
const RUN = {
  init: (folder, _, v) => {
    const r = init(folder, { lang: v.lang, widths: v.widths, themes: v.themes });
    const app = r.interface && `\nThis project already has an interface${r.interface.libraries.length ? ` (${r.interface.libraries.join(", ")})` : ""}${r.interface.folders.length ? `, in ${r.interface.folders.join(", ")}` : ""}. So system/tokens.css is empty: fill it with the values of the app, as in references/existing-app.md of the plugin.`;
    return { data: r, text: `${r.created.length ? `Created in ${r.root}: ${r.created.join(", ")}.` : `${r.root} was already there.`}${app || ""}\nEvery screen is shown in ${sizes(r.widths)}${r.themes.length ? `, ${themesOf(r.themes)}` : ""}. To change it: "widths"${r.themes.length ? ' and "themes"' : ""} in config.json.${!r.themes.length && r.created.includes("config.json") ? '\nNobody said the themes yet: ask the user if the product is light, dark or both, and write "themes": ["light", "dark"] in config.json.' : ""}\nTo help agents without this plugin, add to AGENTS.md: "The design of this project is in .muza/ (HTML files; approvals.json says what the user approved)."` };
  },
  brief: (root, [place]) => brief(root, place),
  open: async (root, _, v) => {
    const r = await open(root, { browser: !v["no-browser"] });
    return { data: r, text: `${r.url}\n${r.reused ? "The canvas was already open." : "The canvas is open while this command runs."}${r.replaced ? (r.left ? " It took the place of the one of another version of Muza: open pages ask to reload." : " Another one, of an older version of Muza, is still open: close it.") : ""}${r.busy ? ` Another program uses the port ${r.busy}, so the address is not the usual one this time.` : ""}\nTell the user this address.` };
  },
  shot: async (root, [target], v) => {
    const r = await shot(root, target, v);
    const lines = r.shots.flatMap((s) => [`${s.target}${s.port ? `, ${s.port}` : ""}${s.theme ? `, ${s.theme}` : ""}${s.at === undefined ? "" : ` at ${s.at} ms`}${s.file ? ` ${s.width}×${s.height}: ${s.file}` : ": no picture"}`, ...(s.measures ? [`  ${looks(s.measures)}`] : []), ...s.problems.map((p) => `  - ${p}`)]);
    // It arrives when the agent is about to show the work, also when what it read at the start is no longer with it.
    const guide = `Before you show it to the user: go through "Before you show it" in ${fileURLToPath(new URL("../../references/design.md", import.meta.url))}, fix what you find, and say in one line what you fixed.`;
    return { data: r, text: [...lines, ...(!r.kept && r.shots.some((s) => s.file) ? ["", "Delete each picture after you look at it."] : []), ...(r.design ? [...(r.kept ? [""] : []), guide] : [])].join("\n"), code: r.shots.every((s) => s.file || (s.absent && r.shots.some((o) => o.target === s.target && o.file))) ? 0 : 1 };
  },
  status: async (root, [board]) => {
    const { data, text: said } = status(root, board);
    const canvas = await running(root);
    return { data: { canvas: canvas?.url || null, ...data }, text: `${canvas ? `Canvas: ${canvas.url}` : "The canvas is closed. To open it: muza open"}\n\n${said}` };
  },
  comment: (root, [id], v) => {
    if (v.changed !== undefined) {
      if ([v.ask, v.reply, v.resolve, v.reopen].some((x) => x !== undefined && x !== false)) fail("--changed says what changed on a screen: use it alone, with --on if it is about an element.");
      if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id)) fail("--changed is about one screen or item: <board>/<screen> --changed \"…\" [--on <name>].");
      const c = addComment(root, { target: id, anchor: v.on || "", at: [1, 0], text: v.changed, by: "agent", changed: true });
      return { data: { comment: c }, text: `The canvas says what changed on ${id}: ${c.id}. It leaves when the user sees it or approves the screen. An answer of the user makes it a comment that waits for you.` };
    }
    if (v.ask !== undefined) {
      if (v.reply !== undefined || v.resolve || v.reopen) fail("--ask starts a conversation: use it alone, with --on if it is about an element.");
      // A name with a screen or an item is about it; anything else is a whole board, proposal or option.
      const whole = !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id);
      if (whole && v.on !== undefined) fail("--on is an element of a screen: <board>/<screen> --ask \"…\" --on <name>.");
      const c = addComment(root, { target: id, ...(whole ? { whole } : { anchor: v.on || "", at: [1, 0] }), text: v.ask, by: "agent" });
      return { data: { comment: c }, text: `Asked the user on ${id}: ${c.id}.` };
    }
    if (v.on !== undefined) fail("--on goes with --ask or --changed.");
    const c = changeComment(root, id, v);
    const project = v.reply === undefined ? null : load(root);
    const about = project?.comments.find((x) => x.id === id).target;
    return { data: { comment: c, ...(project ? { principles: project.principles.map((p) => ({ target: p.target, name: p.name, situation: p.situation })) } : {}) }, text: `Comment ${id}: ${c.status}.${project ? `\n${general(project, about)}` : ""}` };
  },
  approve: (root, [target], v) => {
    const said = v["user-said"];
    if (v.undo && (v.archive || v.why !== undefined)) fail("Use --undo alone: it takes back the last decision about it.");
    if (v.why !== undefined && !v.archive) fail("--why goes with --archive.");
    if (v.undo) {
      const r = undo(root, target, { said });
      const what = { archive: r.principle ? `${r.target} is back, as a draft.` : `${r.target} is out of the archive.`, choose: `The choice of ${r.target} was undone.`, approve: `The approval of ${r.target} was undone.` }[r.undone];
      return { data: r, text: [what, r.restored && "What it had replaced is back.", r.reopened && `${r.reopened} comment(s) open again.`].filter(Boolean).join("\n") };
    }
    if (v.archive) {
      const r = archive(root, target, { said, why: v.why });
      return { data: r, text: [r.principle ? `${r.archived} is discarded. It stays in the list, so that nobody writes it again.` : `${r.archived} is in the archive.`, resolved(r)].filter(Boolean).join("\n") };
    }
    const r = approve(root, target, { said });
    if (r.principle) return { data: r, text: [`${r.target} is approved, and holds for what is drawn or changed from now on. The screens there are stay as they are.`, r.discarded.length && `It took the place of ${r.discarded.join(", ")}.`, resolved(r)].filter(Boolean).join("\n") };
    if (r.proposal) return { data: r, text: [`${r.option} (${r.name}) is the choice of the user.`, ...(r.approved.length ? r.approved.map(approved) : [`Now make its components and screens: they start as drafts, and each screen is one page that works in ${sizes(load(root).widths)}${load(root).themes.length > 1 ? ", light and dark" : ""}, whatever the proposal showed.`]), resolved(r)].filter(Boolean).join("\n") };
    return { data: r, text: [approved(r), resolved(r)].filter(Boolean).join("\n") };
  },
  check: (root) => {
    const { errors, warnings } = check(root);
    // A project that gains a theme has this in everything it approved: one line says it.
    const byTheme = errors.filter((p) => p.newThemes);
    const said = byTheme.length < 3 ? errors.map((p) => p.message) : [...errors.filter((p) => !p.newThemes).map((p) => p.message), `${byTheme.length} items were approved without the ${byTheme[0].newThemes.join(" and ")} theme, which the project has now: ${byTheme.map((p) => p.target).join(", ")}. Ask the user to look at them there and to approve them again.`];
    const list = (title, l) => (l.length ? ["", title, ...l.map((m) => `  - ${m}`)] : []);
    return { data: { errors, warnings }, text: [`${errors.length} error(s), ${warnings.length} warning(s)`, ...list("Errors", said), ...list("Warnings", warnings.map((p) => p.message))].join("\n"), code: errors.length ? 1 : 0 };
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

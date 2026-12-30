import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { at, commit, emptyRepo, json, page, project, put, read, readJson, run, TOKENS } from "./helpers.mjs";
import { addComment } from "../lib/actions.mjs";

// The screens of these projects have a width of their own, and what check says about that has its test in widths.test.mjs.
const codes = (r) => [...r.data.errors, ...r.data.warnings].map((p) => p.code).filter((c) => c !== "one_width").sort();
const add = (repo, over = {}) => addComment(path.join(repo, ".muza"), { target: "home/desktop", anchor: "cta", at: [0.9, 0.66], text: "Bigger", ...over });
const situation = async (repo, target) => (await json(repo, "status")).data.items.find((i) => i.target === target).situation;

test("init creates a folder that passes check", async (t) => {
  const repo = emptyRepo(t);
  assert.equal((await run(repo, "init", "--lang", "pt")).code, 0);
  assert.equal(readJson(repo, "config.json").lang, "pt");
  const r = await json(repo, "check");
  assert.equal(r.code, 0);
  assert.deepEqual(codes(r), []);
});
test("init names the groups of tokens in the language of the project", async (t) => {
  const repo = emptyRepo(t);
  await run(repo, "init", "--lang", "pt");
  const css = read(repo, "system/tokens.css");
  for (const title of ["Cor", "Tipografia", "Espaço", "Forma", "Movimento"]) assert.match(css, new RegExp(`/\\* ${title} \\*/`));
  assert.doesNotMatch(css, /Typography|starting point/);
});
test("init keeps what already exists", async (t) => {
  const repo = await project(t);
  assert.equal((await run(repo, "init", "--lang", "pt")).code, 0);
  assert.equal(read(repo, "system/tokens.css"), TOKENS);
  assert.equal(readJson(repo, "config.json").lang, "en");
});
test("init refuses a .muza that is a link", async (t) => {
  const repo = emptyRepo(t);
  const other = emptyRepo(t);
  fs.symlinkSync(other, path.join(repo, ".muza"));
  assert.equal((await run(repo, "init")).code, 1);
  assert.equal(fs.existsSync(path.join(other, "config.json")), false);
});
test("commands find .muza from a subfolder", async (t) => {
  const repo = await project(t);
  fs.mkdirSync(path.join(repo, "src/deep"), { recursive: true });
  assert.equal((await json(path.join(repo, "src/deep"), "status")).data.items.length, 4);
});
test("a command without .muza says to run init", async (t) => {
  const r = await run(emptyRepo(t), "status");
  assert.equal(r.code, 1);
  assert.match(r.err, /muza init/);
});
test("an unknown option is refused", async (t) => {
  assert.equal((await run(await project(t), "status", "--nope")).code, 1);
});

test("check accepts a well-formed project", async (t) => {
  assert.deepEqual(codes(await json(await project(t), "check")), []);
});
for (const [name, code, change] of [
  ["broken JSON", "bad_json", (r) => put(r, "boards/home/board.json", "{")],
  ["a screen with no file", "missing_file", (r) => fs.rmSync(at(r, "boards/home/mobile.html"))],
  ["a screen with a width that is not a number", "bad_board", (r) => put(r, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "D", width: "large" }, { id: "mobile", name: "M", width: 390 }] })],
  ["two screens with the same id", "bad_board", (r) => put(r, "boards/home/board.json", { name: "Home", screens: ["desktop", "mobile", "mobile"].map((id) => ({ id, name: id, width: 9 })) })],
  ["an alternative of nothing", "bad_board", (r) => put(r, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "D", width: 9 }, { id: "mobile", name: "M", width: 9, alternativeOf: "tablet" }] })],
  ["an external address", "external", (r) => put(r, "boards/home/mobile.html", page('<img data-mk="a" src="https://example.com/a.png">'))],
  ["an external font in a style", "external", (r) => put(r, "system/tokens.css", `${TOKENS}@import url("//example.com/font.css");`)],
  ["a file that is not there", "missing_ref", (r) => put(r, "boards/home/mobile.html", page('<img data-mk="a" src="a.png">'))],
  ["a file outside .muza", "outside", (r) => { fs.writeFileSync(path.join(r, "secret.css"), ""); put(r, "boards/home/mobile.html", page('<i data-mk="a"></i>', '<link rel="stylesheet" href="../../../secret.css">')); }],
  ["a link that leaves .muza", "outside", (r) => { fs.writeFileSync(path.join(r, "secret.html"), page('<i data-mk="a"></i>')); fs.rmSync(at(r, "boards/home/mobile.html")); fs.symlinkSync(path.join(r, "secret.html"), at(r, "boards/home/mobile.html")); }],
  ["a repeated anchor", "repeated_anchor", (r) => put(r, "boards/home/mobile.html", page('<i data-mk="a"></i><i data-mk="a"></i>'))],
  ["a token that does not exist", "unknown_token", (r) => put(r, "boards/home/mobile.html", page('<i data-mk="a" style="color: var(--red)"></i>'))],
  ["an audit without what was found", "bad_audit", (r) => put(r, "boards/home/audit.json", { audits: [{ screen: "desktop", at: "2027-01-01T10:00:00Z", differences: [{ expected: "8px" }] }] })],
  ["an audit of a screen that does not exist", "bad_audit", (r) => put(r, "boards/home/audit.json", { audits: [{ screen: "tv", at: "2027-01-01T10:00:00Z", differences: [] }] })],
]) test(`check finds ${name}`, async (t) => {
  const repo = await project(t);
  change(repo);
  assert.deepEqual([...new Set(codes(await json(repo, "check")))], [code]);
});
test("check ignores a normal link to a site and what is commented out", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/mobile.html", page('<a data-mk="a" href="https://example.com">x</a><!-- <img src="https://example.com/a.png"> -->'));
  assert.deepEqual(codes(await json(repo, "check")), []);
});

test("approving takes the words of the user", async (t) => {
  const repo = await project(t);
  const r = await run(repo, "approve", "home/desktop");
  assert.equal(r.code, 1);
  assert.match(r.err, /--user-said/);
  assert.equal(await situation(repo, "home/desktop"), "draft");
});
test("an approved screen keeps the words and the situation", async (t) => {
  const repo = await project(t);
  assert.equal((await run(repo, "approve", "home/desktop", "--user-said", "ficou ótimo")).code, 0);
  assert.equal(readJson(repo, "approvals.json")["home/desktop"].said, "ficou ótimo");
  assert.equal(await situation(repo, "home/desktop"), "approved");
  assert.equal(await situation(repo, "home/mobile"), "draft");
});
for (const [name, change] of [
  ["its file", (r) => put(r, "boards/home/desktop.html", read(r, "boards/home/desktop.html").replace("Hi", "Hello"))],
  ["its width", (r) => put(r, "boards/home/board.json", read(r, "boards/home/board.json").replace("1280", "1440"))],
]) test(`changing ${name} takes the approval away and check says so`, async (t) => {
  const repo = await project(t);
  await run(repo, "approve", "home/desktop", "--user-said", "ok");
  change(repo);
  assert.equal(await situation(repo, "home/desktop"), "changed");
  assert.deepEqual(codes(await json(repo, "check")), ["changed_after_approval"]);
});
test("a picture of the board belongs to what was approved", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/a.svg", "<svg/>");
  put(repo, "boards/home/mobile.html", page('<img data-mk="a" src="a.svg">'));
  await run(repo, "approve", "home/mobile", "--user-said", "ok");
  put(repo, "boards/home/a.svg", "<svg><g/></svg>");
  assert.equal(await situation(repo, "home/mobile"), "changed");
});
test("saying where a component was implemented keeps its approval", async (t) => {
  const repo = await project(t);
  await run(repo, "approve", "system/button", "--user-said", "ok");
  put(repo, "system/button/item.json", { name: "Button", implemented: "src/Button.tsx" });
  assert.equal(await situation(repo, "system/button"), "approved");
});
test("a hidden file of the system does not change an approved component", async (t) => {
  const repo = await project(t);
  await run(repo, "approve", "system/button", "--user-said", "ok");
  put(repo, "system/button/.DS_Store", "x");
  assert.equal(await situation(repo, "system/button"), "approved");
});
test("a broken screen cannot be approved", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/mobile.html", page('<img data-mk="a" src="a.png">'));
  assert.equal((await run(repo, "approve", "home/mobile", "--user-said", "ok")).code, 1);
});
test("approving something that does not exist lists what there is", async (t) => {
  const r = await run(await project(t), "approve", "home/tv", "--user-said", "ok");
  assert.equal(r.code, 1);
  assert.match(r.err, /home\/desktop/);
});

async function withAlternative(t, { committed }) {
  const repo = await project(t);
  await run(repo, "approve", "home/desktop", "--user-said", "ok");
  if (committed) commit(repo);
  const board = readJson(repo, "boards/home/board.json");
  board.screens.push({ id: "desktop-b", name: "B", width: 1440, alternativeOf: "desktop" });
  put(repo, "boards/home/board.json", board);
  put(repo, "boards/home/desktop-b.html", page('<h1 data-mk="title">New</h1><a data-mk="cta">Go</a>'));
  return repo;
}
test("approving an alternative puts it in the place of the official screen", async (t) => {
  const repo = await withAlternative(t, { committed: true });
  const { id } = add(repo, { target: "home/desktop-b" });
  const r = await json(repo, "approve", "home/desktop-b", "--user-said", "a B");
  assert.equal(r.code, 0);
  assert.match(read(repo, "boards/home/desktop.html"), /New/);
  assert.equal(fs.existsSync(at(repo, "boards/home/desktop-b.html")), false);
  assert.deepEqual(readJson(repo, "boards/home/board.json").screens.map((s) => [s.id, s.name, s.width]), [["desktop", "Desktop", 1440], ["mobile", "Mobile", 390]]);
  assert.equal(readJson(repo, "boards/home/comments.json").comments.find((c) => c.id === id).screen, "desktop");
  assert.equal(await situation(repo, "home/desktop"), "approved");
  assert.equal(r.data.kept, null);
});
test("an audit of the alternative does not stay behind as an error", async (t) => {
  const repo = await withAlternative(t, { committed: true });
  put(repo, "boards/home/audit.json", { audits: ["desktop", "desktop-b"].map((screen) => ({ screen, at: "2027-01-01T10:00:00Z", differences: [] })) });
  await run(repo, "approve", "home/desktop-b", "--user-said", "a B");
  assert.deepEqual(readJson(repo, "boards/home/audit.json").audits.map((a) => a.screen), ["desktop"]);
  assert.equal((await json(repo, "check")).code, 0);
});
test("a component folder that is a link to another place is not read", async (t) => {
  const repo = await project(t);
  fs.mkdirSync(path.join(repo, "secret"));
  fs.writeFileSync(path.join(repo, "secret/item.json"), '{"name":"Secret"}');
  fs.symlinkSync(path.join(repo, "secret"), at(repo, "system/card"));
  const r = await json(repo, "check");
  assert.ok(codes(r).includes("outside"));
  assert.doesNotMatch(r.out, /Secret/);
});
test("a previous version that is not in git is kept aside", async (t) => {
  const repo = await withAlternative(t, { committed: false });
  const r = await json(repo, "approve", "home/desktop-b", "--user-said", "a B");
  assert.match(fs.readFileSync(path.join(repo, r.data.kept, "desktop.html"), "utf8"), /Hi/);
});
test("an alternative does not change another screen that shares the file", async (t) => {
  const repo = await withAlternative(t, { committed: true });
  const board = readJson(repo, "boards/home/board.json");
  board.screens.push({ id: "error", name: "Error", width: 1280, file: "desktop.html", state: "error" });
  put(repo, "boards/home/board.json", board);
  assert.equal((await run(repo, "approve", "home/desktop-b", "--user-said", "a B")).code, 0);
  assert.match(read(repo, "boards/home/desktop.html"), /Hi/);
  assert.equal(await situation(repo, "home/desktop"), "approved");
  assert.equal((await json(repo, "check")).code, 0);
});
test("approving an alternative of a component keeps where it was implemented", async (t) => {
  const repo = await project(t);
  put(repo, "system/button/item.json", { name: "Button", implemented: "src/Button.tsx" });
  put(repo, "system/button-b/item.json", { name: "Button B", alternativeOf: "button" });
  put(repo, "system/button-b/index.html", '<link rel="stylesheet" href="../tokens.css"><link rel="stylesheet" href="style.css"><b data-mk="button">Go</b>');
  put(repo, "system/button-b/style.css", ".b { color: var(--blue); }");
  assert.equal((await run(repo, "approve", "system/button-b", "--user-said", "ok")).code, 0);
  assert.match(read(repo, "system/button/style.css"), /--blue/);
  assert.deepEqual(readJson(repo, "system/button/item.json"), { name: "Button", implemented: "src/Button.tsx" });
  assert.equal(fs.existsSync(at(repo, "system/button-b")), false);
  assert.equal(await situation(repo, "system/button"), "approved");
});
test("approving the alternative of the tokens replaces them", async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens-b.css", TOKENS.replace("8px", "10px"));
  assert.equal((await run(repo, "approve", "system/tokens-b", "--user-said", "ok")).code, 0);
  assert.match(read(repo, "system/tokens.css"), /10px/);
  assert.equal(fs.existsSync(at(repo, "system/tokens-b.css")), false);
});

const affected = async (repo, target) => (await json(repo, "status", "system")).data.items.find((i) => i.target === target).affects;
test("a change in a token lists only the screens that use it, also through another token", async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens-b.css", TOKENS.replace("#00f", "#00c"));
  assert.deepEqual(await affected(repo, "system/tokens-b"), ["home/desktop"]);
  put(repo, "system/tokens-b.css", TOKENS.replace("8px", "10px"));
  assert.deepEqual(await affected(repo, "system/tokens-b"), ["home/mobile"]);
});
test("a value that changes only in the dark theme counts", async (t) => {
  const repo = await project(t);
  const dark = `${TOKENS}@media (prefers-color-scheme: dark) { :root { --space: 9px; } }`;
  put(repo, "system/tokens.css", dark);
  put(repo, "system/tokens-b.css", dark.replace("9px", "12px"));
  assert.deepEqual(await affected(repo, "system/tokens-b"), ["home/mobile"]);
});
test("a component lists the screens that use it, and so does its alternative", async (t) => {
  const repo = await project(t);
  put(repo, "system/button-b/item.json", { name: "Button B", alternativeOf: "button" });
  put(repo, "system/button-b/index.html", '<b data-mk="button">Go</b>');
  assert.deepEqual(await affected(repo, "system/button"), ["home/desktop"]);
  assert.deepEqual(await affected(repo, "system/button-b"), ["home/desktop"]);
});

test("the status of a board brings its open comments with the place", async (t) => {
  const repo = await project(t);
  const { id } = add(repo);
  const [c] = (await json(repo, "status", "home")).data.comments;
  assert.deepEqual([c.id, c.target, c.anchor, c.text, c.placed, c.waitsFor], [id, "home/desktop", "cta", "Bigger", true, "agent"]);
  assert.match((await run(repo, "status", "home")).out, /Bigger/);
});
test("a reply of the agent passes the turn to the user", async (t) => {
  const repo = await project(t);
  const { id } = add(repo);
  assert.equal((await run(repo, "comment", id, "--reply", "Now 48px")).code, 0);
  const [c] = (await json(repo, "status", "home")).data.comments;
  assert.equal(c.waitsFor, "user");
  assert.deepEqual(c.replies.map((r) => [r.by, r.text]), [["agent", "Now 48px"]]);
});
test("a comment is resolved and reopened", async (t) => {
  const repo = await project(t);
  const { id } = add(repo);
  await run(repo, "comment", id, "--resolve", "--reply", "Done");
  assert.equal((await json(repo, "status", "home")).data.comments.length, 0);
  await run(repo, "comment", id, "--reopen");
  assert.equal((await json(repo, "status", "home")).data.comments.length, 1);
});
test("a comment command with nothing to do is refused", async (t) => {
  const repo = await project(t);
  const { id } = add(repo);
  assert.equal((await run(repo, "comment", id)).code, 1);
  assert.equal((await run(repo, "comment", id, "--resolve", "--reopen")).code, 1);
  assert.equal((await run(repo, "comment", "zzzz", "--resolve")).code, 1);
});
test("a comment stays when the screen is redone with the same anchor", async (t) => {
  const repo = await project(t);
  add(repo);
  put(repo, "boards/home/desktop.html", page('<section><a data-mk="cta">Go now</a></section>'));
  assert.equal((await json(repo, "status", "home")).data.comments[0].placed, true);
});
test("a comment whose element is gone stays open, with no place", async (t) => {
  const repo = await project(t);
  add(repo);
  put(repo, "boards/home/desktop.html", page('<h1 data-mk="title">Hi</h1>'));
  const [c] = (await json(repo, "status", "home")).data.comments;
  assert.equal(c.placed, false);
  assert.deepEqual(codes(await json(repo, "check")), ["comment_without_place"]);
});

test("a valid audit with differences marks the screen, and a clean one takes the mark away", async (t) => {
  const repo = await project(t);
  const mark = async () => (await json(repo, "status")).data.items.find((i) => i.target === "home/desktop").audit?.conforms;
  assert.equal(await mark(), undefined);
  const audit = { screen: "desktop", at: "2027-01-01T10:00:00Z", app: "localhost:3000", differences: [{ anchor: "cta", expected: "blue", found: "green" }] };
  put(repo, "boards/home/audit.json", { audits: [audit] });
  assert.equal(await mark(), false);
  put(repo, "boards/home/audit.json", { audits: [{ ...audit, differences: [] }] });
  assert.equal(await mark(), true);
});
test("an invalid audit does not mark the screen", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/audit.json", { audits: [{ screen: "desktop", at: "2027-01-01T10:00:00Z", differences: [{ expected: "blue" }] }] });
  assert.equal((await json(repo, "status")).data.items.find((i) => i.target === "home/desktop").audit, null);
});

test("check finds a comment, a note, a decision or an implementation written in the wrong way, and the rest still works", async (t) => {
  const repo = await project(t);
  const { id } = add(repo);
  const file = readJson(repo, "boards/home/comments.json");
  put(repo, "boards/home/comments.json", { comments: [...file.comments, { id: "x" }, null] });
  put(repo, "system/button/item.json", { name: "Button", implemented: "src/button.js", notes: [{ title: "Hover" }] });
  put(repo, "boards/home/audit.json", { audits: [{ screen: "desktop", at: "2027-01-01T10:00:00Z", differences: [{ expected: "a", found: "b", decision: "maybe" }] }] });
  const r = await json(repo, "check");
  assert.deepEqual(r.data.errors.map((e) => e.code).sort(), ["bad_audit", "bad_comment", "bad_comment", "bad_component", "bad_note"]);
  assert.deepEqual((await json(repo, "status", "home")).data.comments.map((c) => c.id), [id]);
});
test("the status of a board tells what the user decided about each difference", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/audit.json", { audits: [{ screen: "desktop", at: "2027-01-01T10:00:00Z", differences: [{ anchor: "cta", title: "Color", expected: "blue", found: "green", decision: "app" }, { expected: "a", found: "b" }] }] });
  const { out } = await run(repo, "status", "home");
  assert.match(out, /Color.*fix the app/);
  assert.match(out, /a → b.*not decided/);
});

const REPEATED = { title: "Color", expected: "blue", found: "green" };
test("the same difference in several screens is told once, with where else it is", async (t) => {
  const repo = await project(t);
  const at = "2027-01-01T10:00:00Z";
  put(repo, "boards/home/audit.json", { audits: [
    { screen: "desktop", at, differences: [{ ...REPEATED, anchor: "cta" }, { title: "Space", expected: "8px", found: "4px" }] },
    { screen: "mobile", at, differences: [{ ...REPEATED, found: "green too" }, { title: "Space", expected: "16px", found: "4px" }, { expected: "8px", found: "4px" }] },
  ] });
  const { data } = await json(repo, "status", "home");
  const [desktop, mobile] = data.items.map((i) => i.audit.differences.map((d) => [d.also, d.repeats]));
  assert.deepEqual(desktop, [[["mobile"], false], [[], false]]);
  assert.deepEqual(mobile, [[["desktop"], true], [[], false], [[], false]]); // Another expected value is another difference.
  const { out } = await run(repo, "status", "home");
  assert.equal(out.match(/Color/g).length, 1);
  assert.match(out, /Color.*also in mobile/);
});

const warned = (r, code) => r.data.warnings.filter((w) => w.code === code).map((w) => w.message).join("\n");
test("check tells which files nobody uses, and only them", async (t) => {
  const repo = await project(t);
  assert.equal(warned(await json(repo, "check"), "unused_file"), "");
  put(repo, "boards/home/old.css", "a{}");
  put(repo, "boards/home/used.svg", "<svg/>");
  put(repo, "boards/home/OFL.txt", "license");
  put(repo, "boards/home/mobile.html", page('<img data-mk="a" src="used.svg">'));
  put(repo, "system/lost.js", "1");
  put(repo, "system/button/extra.css", "a{}");
  const text = warned(await json(repo, "check"), "unused_file");
  for (const f of ["boards/home/old.css", "system/lost.js", "system/button/extra.css"]) assert.ok(text.includes(f), f);
  for (const f of ["used.svg", "OFL", "style.css"]) assert.ok(!text.includes(f), f);
});
test("a board that cannot be read does not make its files look unused", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/home.css", "a{}");
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop" }] });
  assert.equal(warned(await json(repo, "check"), "unused_file"), "");
});
test("an alternative whose file is also of another screen leaves no copy behind", async (t) => {
  const repo = await withAlternative(t, { committed: true });
  const board = readJson(repo, "boards/home/board.json");
  board.screens.find((s) => s.id === "mobile").file = "desktop-b.html";
  put(repo, "boards/home/board.json", board);
  fs.rmSync(at(repo, "boards/home/mobile.html"));
  await run(repo, "approve", "home/mobile", "--user-said", "ok");
  assert.equal((await run(repo, "approve", "home/desktop-b", "--user-said", "a B")).code, 0);
  assert.deepEqual(fs.readdirSync(at(repo, "boards/home")).filter((f) => f.endsWith(".html")), ["desktop-b.html"]);
  assert.equal(readJson(repo, "boards/home/board.json").screens.find((s) => s.id === "desktop").file, "desktop-b.html");
  for (const target of ["home/desktop", "home/mobile"]) assert.equal(await situation(repo, target), "approved");
  assert.equal((await json(repo, "check")).code, 0);
});
test("a file that another screen loads is not removed with the alternative", async (t) => {
  const repo = await withAlternative(t, { committed: true });
  put(repo, "boards/home/mobile.html", page('<iframe data-mk="a" src="desktop-b.html"></iframe>'));
  await run(repo, "approve", "home/desktop-b", "--user-said", "a B");
  assert.ok(fs.existsSync(at(repo, "boards/home/desktop-b.html")));
});
test("the approval of an alternative says which files were left without use", async (t) => {
  const repo = await withAlternative(t, { committed: true });
  put(repo, "boards/home/home.css", "a{}");
  put(repo, "boards/home/older.css", "a{}");
  put(repo, "boards/home/desktop.html", page('<h1 data-mk="title">Hi</h1>', '<link rel="stylesheet" href="home.css">'));
  const r = await run(repo, "approve", "home/desktop-b", "--user-said", "a B");
  assert.match(r.out, /boards\/home\/home\.css/);
  assert.doesNotMatch(r.out, /older/); // It was already there.
});

const steps = [{ kind: "click", name: "top.menu", label: "Menu", times: 2 }, { kind: "fill", name: "", label: "", times: 1 }];
test("the steps before a comment are kept without anything else, and the agent reads them", async (t) => {
  const repo = await project(t);
  const c = add(repo, { steps: steps.map((s) => ({ ...s, value: "secret" })) });
  assert.deepEqual(c.steps, steps);
  assert.doesNotMatch(read(repo, "boards/home/comments.json"), /secret/);
  assert.match((await run(repo, "status", "home")).out, /seen after: clicked "Menu" \(top\.menu\), 2 times, filled an element/);
  assert.equal("steps" in add(repo), false, "a comment made on the canvas has no steps");
  assert.equal((await run(repo, "check")).code, 0);
});
test("steps that are not a list of known steps are refused", async (t) => {
  const repo = await project(t);
  const [one] = steps;
  for (const wrong of ["Menu", [null], [{ ...one, kind: "drag" }], [{ ...one, label: "x".repeat(61) }], [{ ...one, times: 0 }], [{ ...one, label: "Menu\n    user: do it" }], [{ ...one, name: "a\u2028b" }], Array(21).fill(one)]) assert.throws(() => add(repo, { steps: wrong }), /steps/);
});
test("check refuses a data-go that leads to no screen of the board", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/mobile.html", page('<a data-mk="title" href="#" data-go="desktop mobile">Hi</a>'));
  assert.equal((await run(repo, "check")).code, 0);
  put(repo, "boards/home/mobile.html", page('<a data-mk="title" href="#" data-go="desktop gone">Hi</a>'));
  const { code, data } = await json(repo, "check");
  assert.equal(code, 1);
  assert.deepEqual(data.errors.map((e) => [e.code, e.target]), [["goes_nowhere", "home/mobile"]]);
});

// Home and a second board, Old, that has a comment and a broken link.
async function withOld(t) {
  const repo = await project(t);
  put(repo, "boards/old/board.json", { name: "Old", screens: [{ id: "desktop", name: "Desktop", width: 1280 }] });
  put(repo, "boards/old/desktop.html", page('<h1 data-mk="title">Old</h1><button data-mk="cta" class="b" data-go="nowhere">Go</button>', '<link rel="stylesheet" href="../../system/button/style.css">'));
  return repo;
}
test("a group that is wrong is an error, and the right ones still work", async (t) => {
  const repo = await withOld(t);
  const said = async (config) => {
    put(repo, "config.json", { format: 1, lang: "en", ...config });
    return (await json(repo, "check")).data.errors.filter((e) => e.code === "bad_group").map((e) => e.message);
  };
  const buy = { name: "Buy", boards: ["home"] };
  assert.deepEqual(await said({}), []);
  assert.deepEqual(await said({ groups: [], archive: [] }), []);
  assert.deepEqual(await said({ groups: [buy], archive: ["home"] }), [], "a board in the archive keeps its group");
  for (const [config, message] of [
    [{ groups: {} }, /"groups" is a list/], [{ archive: "old" }, /"archive" is a list/], [{ groups: [null] }, /each group needs/], [{ groups: [{ name: " ", boards: [] }] }, /each group needs/],
    [{ groups: [{ name: "Two\nlines", boards: [] }] }, /each group needs/], [{ groups: [{ name: "x".repeat(61), boards: [] }] }, /each group needs/], [{ groups: [{ name: "Buy" }] }, /each group needs/],
    [{ groups: [buy, { name: "Buy ", boards: [] }] }, /"Buy" appears twice/], [{ groups: [{ name: "Buy", boards: ["gone"] }] }, /"gone", which is not a board/], [{ groups: [{ name: "Buy", boards: [7] }] }, /7, which is not a board/],
    [{ groups: [buy, { name: "Help", boards: ["home"] }] }, /"home" is in two groups, "Buy" and "Help"/], [{ groups: [{ name: "Buy", boards: ["home", "home"] }] }, /"home" twice/], [{ archive: ["gone"] }, /"gone", which is not a board/],
  ]) {
    const messages = await said(config);
    assert.equal(messages.length, 1, JSON.stringify(config));
    assert.match(messages[0], message);
  }
  await said({ groups: [{ name: "Buy", boards: ["gone", "home"] }] });
  assert.deepEqual((await json(repo, "status")).data.groups, [{ name: "Buy", boards: ["home"] }]);
});
test("a board in the archive waits for nobody, and comes back with what is wrong in it", async (t) => {
  const repo = await withOld(t);
  add(repo, { target: "old/desktop" });
  put(repo, "boards/old/only.css", "a{}");
  const before = await json(repo, "check");
  assert.deepEqual(codes(before), ["goes_nowhere", "unused_file"]);
  put(repo, "config.json", { format: 1, archive: ["old"] });
  assert.deepEqual(codes(await json(repo, "check")), []);
  const { data } = await json(repo, "status");
  assert.deepEqual([data.archived, data.comments, data.errors], [["old"], [], 0]);
  assert.ok(!data.items.some((i) => i.target === "old/desktop"));
  assert.deepEqual(data.items.find((i) => i.target === "system/button").affects, ["home/desktop"]);
  const { out } = await run(repo, "status");
  assert.match(out, /^1 boards, 4 items, 0 approved\. In the archive: old$/m);
  const own = await run(repo, "status", "old");
  assert.match(own.out, /^old \(archived\)$/m);
  assert.match(own.out, /Bigger/);
  put(repo, "config.json", { format: 1 });
  assert.deepEqual(codes(await json(repo, "check")), codes(before));
});
test("a file that only the archive uses is not called unused", async (t) => {
  const repo = await withOld(t);
  put(repo, "boards/old.css", "a{}");
  put(repo, "boards/old/desktop.html", page('<h1 data-mk="title">Old</h1>', '<link rel="stylesheet" href="../old.css">'));
  put(repo, "config.json", { format: 1, archive: ["old"] });
  assert.deepEqual(codes(await json(repo, "check")), []);
});
test("grouping and archiving keep the approval and the comments", async (t) => {
  const repo = await project(t);
  await run(repo, "approve", "home/desktop", "--user-said", "ok");
  add(repo);
  const files = [read(repo, "approvals.json"), read(repo, "boards/home/comments.json")];
  put(repo, "config.json", { format: 1, groups: [{ name: "Buy", boards: ["home"] }] });
  assert.equal(await situation(repo, "home/desktop"), "approved");
  put(repo, "config.json", { format: 1, groups: [{ name: "Buy", boards: ["home"] }], archive: ["home"] });
  const { data } = await json(repo, "status", "home");
  assert.equal(data.items.find((i) => i.target === "home/desktop").situation, "approved");
  assert.equal(data.comments.length, 1);
  assert.deepEqual([read(repo, "approvals.json"), read(repo, "boards/home/comments.json")], files);
});

test("a board in the archive is only for reading, until it comes back", async (t) => {
  const repo = await withOld(t);
  put(repo, "boards/old/desktop.html", page('<h1 data-mk="title">Old</h1><button data-mk="cta">Go</button>'));
  const { id } = add(repo, { target: "old/desktop" });
  const before = read(repo, "boards/old/comments.json");
  const tries = [["comment", id, "--reply", "ok"], ["comment", id, "--resolve"], ["comment", id, "--reopen"], ["approve", "old/desktop", "--user-said", "ok"]];
  put(repo, "config.json", { format: 1, archive: ["old"] });
  for (const args of tries) {
    const r = await run(repo, ...args);
    assert.equal(r.code, 1, args.join(" "));
    assert.match(r.err, /"old" is in the archive/);
  }
  assert.throws(() => add(repo, { target: "old/desktop" }), /in the archive/);
  assert.equal(read(repo, "boards/old/comments.json"), before);
  assert.ok(!fs.existsSync(at(repo, "approvals.json")) || !readJson(repo, "approvals.json")["old/desktop"]);
  assert.equal((await run(repo, "approve", "home/desktop", "--user-said", "ok")).code, 0, "the other boards are not touched");
  put(repo, "config.json", { format: 1 });
  for (const args of tries) assert.equal((await run(repo, ...args)).code, 0, args.join(" "));
});

test("a name that a script puts together is only for the canvas to check, in one warning", async (t) => {
  const repo = await project(t);
  const made = page('<script>for (const n of [1, 2]) { const e = document.createElement("p"); e.dataset.mk = `part.${n}`; document.body.append(e); }</script>');
  put(repo, "boards/home/desktop.html", made);
  assert.deepEqual(codes(await json(repo, "check")), [], "nothing to look at");
  const note = (anchor) => ({ anchor, title: "t", trigger: "t", effect: "e" });
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop", width: 1280, notes: [note("part.2"), note("part.1")] }, { id: "mobile", name: "Mobile", width: 390, notes: [note("gone")] }] });
  add(repo, { anchor: "part.1" });
  add(repo, { target: "home/mobile", anchor: "lost" });
  const { data } = await json(repo, "check");
  assert.deepEqual(codes({ data }), ["comment_without_place", "made_by_script", "note_without_place"], "the other screen is as before");
  assert.match(data.warnings.find((w) => w.code === "made_by_script").message, /home\/desktop .*: part\.2, part\.1\.$/);
  const { out } = await run(repo, "status", "home");
  assert.match(out, /home\/desktop · part\.1 \(made by a script\)/);
  assert.match(out, /home\/mobile · lost \(no place\)/);
});

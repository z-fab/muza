import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { ports, screens } from "../../app/views.mjs";
import { WORDS } from "../../app/words.mjs";
import { addComment, approve, choose } from "../lib/actions.mjs";
import { load } from "../lib/project.mjs";
import { withPending } from "../../app/pending.mjs";
import { check } from "../lib/check.mjs";
import { changesWithWidth } from "../lib/scan.mjs";
import { serve } from "../lib/server.mjs";
import { at, emptyRepo, json, page, project, put, readJson, run } from "./helpers.mjs";

// A Home that is one page for every width, a menu that only exists on the phone, and a button that changes.
async function wide(t, config) {
  const repo = await project(t);
  if (config) put(repo, "config.json", { format: 1, lang: "en", ...config });
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "home", name: "Home" }, { id: "menu", name: "Menu", widths: ["mobile"] }] });
  for (const f of ["desktop", "mobile"]) fs.rmSync(at(repo, `boards/home/${f}.html`));
  put(repo, "boards/home/home.html", page('<h1 data-mk="title">Hi</h1>'));
  put(repo, "boards/home/menu.html", page('<h1 data-mk="title">Menu</h1>'));
  return repo;
}
const itemOf = (repo, target) => load(path.join(repo, ".muza")).items.find((i) => i.target === target);
const widthsOf = (repo, target) => itemOf(repo, target).widths.map((w) => w.width);
const root = (repo) => path.join(repo, ".muza");
async function canvas(t, repo) {
  const server = await serve(root(repo));
  t.after(() => server.close());
  return async () => (await fetch(`${server.url}project`)).json();
}
const codes = async (repo) => { const { data } = await json(repo, "check"); return [...data.errors, ...data.warnings].map((p) => p.code); };

test("init writes the widths of the project, and refuses the ones it does not understand", async (t) => {
  const repo = emptyRepo(t);
  for (const bad of ["Mobile", "Mobile 390, Mobile 400", "Mobile 390, Phone 390", "Mobile 20", ""]) assert.equal((await run(repo, "init", "--widths", bad)).code, 1, bad);
  assert.equal(fs.existsSync(at(repo, "config.json")), false);
  const { out } = await run(repo, "init", "--widths", "Desktop 1440, Tablet 820, Mobile 390");
  assert.match(out, /Tablet 820/);
  assert.deepEqual(readJson(repo, "config.json").widths, [{ name: "Desktop", width: 1440 }, { name: "Tablet", width: 820 }, { name: "Mobile", width: 390 }]);
});
test("a project that does not say its widths, or says them wrong, uses desktop and mobile", async (t) => {
  const repo = await wide(t, {});
  assert.deepEqual(widthsOf(repo, "home/home"), [1440, 390]);
  assert.deepEqual(await codes(repo), []);
  for (const widths of ["1440", [], [{ name: "A", width: 390 }, { name: "a", width: 400 }], [{ name: "A" }]]) {
    put(repo, "config.json", { format: 1, lang: "en", widths });
    assert.deepEqual(widthsOf(repo, "home/home"), [1440, 390]);
    assert.deepEqual(await codes(repo), ["bad_config"]);
  }
});
test("a screen is shown in all the widths, and one that is only of some says it", async (t) => {
  const repo = await wide(t);
  const read = await canvas(t, repo);
  const { frames } = (await read()).boards.find((b) => b.id === "home");
  assert.deepEqual(frames.map((f) => [f.id, f.set, f.target, f.width, f.port, f.view]), [["home", "home", "home/home", 1440, "Desktop", 800], ["home@390", "home", "home/home", 390, "Mobile", 844], ["menu", "menu", "home/menu", 390, "Mobile", 844]]);
  assert.deepEqual(frames.map((f) => f.only), [[], [], ["Mobile"]]);
  assert.equal(new Set(frames.map((f) => f.key)).size, 3);
  assert.notEqual(frames[0].photo, frames[1].photo);
  assert.equal(frames[0].seen, frames[1].seen);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "home", name: "Home", widths: ["Watch"] }, { id: "menu", name: "Menu", width: 390, widths: ["Mobile"] }] });
  assert.ok((await codes(repo)).includes("bad_board"));
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "home", name: "Home", widths: ["Watch"] }, { id: "menu", name: "Menu", widths: ["Mobile"] }] });
  assert.deepEqual(await codes(repo), ["bad_widths"]);
});
test("a screen with a width of its own stays as it was, and only a draft is told to change", async (t) => {
  const repo = await project(t);
  const old = itemOf(repo, "home/desktop");
  assert.deepEqual([old.widths, old.region], [[{ name: "", width: 1280 }], false]);
  assert.deepEqual(await codes(repo), ["one_width"]);
  for (const s of ["desktop", "mobile"]) await run(repo, "approve", `home/${s}`, "--user-said", "ok");
  assert.deepEqual(await codes(repo), []);
  put(repo, "boards/ideas/board.json", { name: "Ideas", screens: [{ id: "a", name: "A", width: 1200 }], rounds: [{ options: [{ name: "A", screens: ["a"] }] }] });
  put(repo, "boards/ideas/a.html", page('<h1 data-mk="t">A</h1>'));
  assert.deepEqual(await codes(repo), [], "a proposal is free");
});
test("the styles say if something changes between two widths", () => {
  const changes = (css) => changesWithWidth(css, 390, 1080);
  for (const css of ["@media (max-width: 760px) { a {} }", "@media screen and (min-width: 48em) { a {} }", "@media (width < 700px) {}", "@media (400px <= width <= 900px) {}", "@container (max-width: 300px) {}", "@container card (inline-size > 20rem) {}", "@media print, (max-width: 760px) {}", "@media (max-width: calc(700px + 1px)) {}", "@media (max-width: calc(1200px - 200px)) {}", "@media (min-width: calc(20rem + 5rem)) {}", "@media (width > 390px) {}", "@media (900px > width) {}", "@media (width: 800px) {}", "@media (min-width: 60vw) {}"]) assert.equal(changes(css), true, css);
  for (const css of ["a { max-width: 760px }", "@media (min-width: 1300px) { a {} }", "@media (max-width: 320px) {}", "@media print and (max-width: 760px) {}", "@media (prefers-reduced-motion: reduce) { a { width: 3px } }", "@media (min-width: 390px) {}", "@media (max-width: 1080px) {}", "@container style(--a: b) {}", "@media (min-height: 700px) {}", "@media (width >= 390px) {}", "@media (width <= 1080px) {}", "@media (1200px <= width <= 1400px) {}", "@media print and (max-width: 600px), screen and (min-width: 1200px) {}"]) assert.equal(changes(css), false, css);
});
test("the Design System is shown in all the widths, keeps its approvals, and says what has no rule for width", async (t) => {
  const repo = await project(t);
  put(repo, "system/button/item.json", { name: "Button", widths: false }); // As it was before.
  await run(repo, "approve", "system/button", "--user-said", "ok");
  const read = await canvas(t, repo);
  const shown = async (id) => (await read()).boards.find((b) => b.id === id).frames;
  const [before] = await shown("system/button");
  assert.deepEqual([(await shown("system/button")).length, before.width, before.region], [1, 1080, false]);
  put(repo, "system/button/item.json", { name: "Button" });
  const after = await shown("system/button");
  assert.deepEqual(after.map((f) => [f.id, f.width, f.port, f.situation, f.same]), [["button", 1080, "Desktop", "approved", true], ["button@390", 390, "Mobile", "approved", true]]);
  assert.notEqual(after[0].stamp, before.stamp);
  assert.deepEqual((await shown("system/tokens")).map((f) => [f.width, f.same]), [[1080, undefined], [390, undefined]]);
  put(repo, "system/button/style.css", ".b { background: var(--action); } @media (max-width: 760px) { .b { width: 100%; } }");
  assert.deepEqual((await shown("system/button")).map((f) => f.same), [undefined, undefined]);
  put(repo, "system/button/item.json", { name: "Button", widths: ["Mobile"] });
  assert.deepEqual([widthsOf(repo, "system/button"), itemOf(repo, "system/button").only], [[390], ["Mobile"]]);
  put(repo, "config.json", { format: 1, lang: "en", widths: [{ name: "Desktop", width: 1440 }] });
  put(repo, "system/button/item.json", { name: "Button" });
  assert.deepEqual([widthsOf(repo, "system/button"), itemOf(repo, "system/button").region], [[1080], false]);
});
test("a rule of the tokens is not a rule of the component", async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens.css", `${":root {\n  --blue: #00f;\n  --action: var(--blue);\n  --space: 8px;\n}\n"}@media (max-width: 760px) { :root { --space: 4px; } }`);
  assert.equal(itemOf(repo, "system/button").same, true);
});
test("a width that came after the user looked asks for another look before the approval", async (t) => {
  const repo = await wide(t);
  const read = await canvas(t, repo);
  const { seen } = (await read()).boards.find((b) => b.id === "home").frames[0];
  put(repo, "config.json", { format: 1, lang: "en", widths: [{ name: "Desktop", width: 1440 }, { name: "Tablet", width: 820 }, { name: "Mobile", width: 390 }] });
  assert.throws(() => approve(root(repo), "home/home", { seen, page: true }), (e) => e.data.code === "stale");
  await run(repo, "approve", "home/home", "--user-said", "ok");
  put(repo, "config.json", { format: 1, lang: "en" });
  assert.equal(itemOf(repo, "home/home").situation, "approved", "the widths of the project do not change what was approved");
});
test("an alternative takes the widths of what it replaces, and undoing brings everything back", async (t) => {
  const repo = await wide(t);
  await run(repo, "approve", "home/menu", "--user-said", "ok");
  const board = readJson(repo, "boards/home/board.json");
  put(repo, "boards/home/board.json", { ...board, screens: [...board.screens, { id: "menu-b", name: "Menu, large", alternativeOf: "menu" }] });
  put(repo, "boards/home/menu-b.html", page('<h1 data-mk="title">Large menu</h1>'));
  const before = readJson(repo, "boards/home/board.json");
  assert.deepEqual(widthsOf(repo, "home/menu-b"), [390]);
  await run(repo, "approve", "home/menu-b", "--user-said", "ok");
  assert.deepEqual([itemOf(repo, "home/menu").entry.widths, itemOf(repo, "home/menu").situation], [["mobile"], "approved"]);
  assert.equal((await run(repo, "approve", "home/menu", "--undo", "--user-said", "volta")).err, "");
  assert.deepEqual(readJson(repo, "boards/home/board.json"), before);
  put(repo, "boards/home/board.json", { ...board, screens: [...board.screens, { id: "home-b", name: "B", alternativeOf: "home", width: 390 }] });
  put(repo, "boards/home/home-b.html", page('<h1 data-mk="title">B</h1>'));
  assert.ok((await codes(repo)).includes("bad_widths"));
  assert.deepEqual(widthsOf(repo, "home/home-b"), [1440, 390]);
});
test("a comment belongs to the width where it was made, and one from before to the first", async (t) => {
  const repo = await wide(t);
  const phone = addComment(root(repo), { target: "home/home", anchor: "title", at: [0.5, 0.5], text: "Smaller here", width: 390 });
  const before = addComment(root(repo), { target: "home/home", anchor: "title", at: [0.5, 0.5], text: "No width" });
  const alone = addComment(root(repo), { target: "home/menu", anchor: "title", at: [0.5, 0.5], text: "One width", width: 390 });
  assert.throws(() => addComment(root(repo), { target: "home/home", anchor: "title", at: [0, 0], text: "x", width: 820 }), (e) => e.data.code === "stale");
  const read = await canvas(t, repo);
  const frameOf = async (c) => (await read()).comments.find((x) => x.id === c.id).frame;
  assert.deepEqual([await frameOf(phone), await frameOf(before), await frameOf(alone)], ["home@390", "home", "menu"]);
  assert.match((await run(repo, "status", "home")).out, /title at 390/);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "home", name: "Home", widths: ["Desktop"] }, { id: "menu", name: "Menu" }] });
  assert.equal(await frameOf(phone), "home", "its width is gone");
});
test("a proposal shows the option in the widths it has, and the choice says to make it for all", async (t) => {
  const repo = await wide(t);
  put(repo, "boards/ideas/board.json", { name: "Ideas", screens: [{ id: "one", name: "A", width: 1200 }, { id: "two", name: "B" }], rounds: [{ options: [{ name: "A", screens: ["one"] }, { name: "B", screens: ["two"] }] }] });
  for (const id of ["one", "two"]) put(repo, `boards/ideas/${id}.html`, page('<h1 data-mk="t">A</h1>'));
  const read = await canvas(t, repo);
  const board = (await read()).boards.find((b) => b.id === "ideas");
  assert.deepEqual(board.rounds[0].options.map((o) => o.frames), [["one"], ["two", "two@390"]]);
  const seen = Object.fromEntries(board.frames.map((f) => [f.target, f.seen]));
  assert.throws(() => choose(root(repo), { proposal: "ideas", round: 0, option: 0, seen: {} }));
  assert.ok(seen["ideas/one"]);
  assert.match(Object.values(await run(repo, "approve", "ideas/A", "--user-said", "a primeira")).join(), /Desktop 1440, Mobile 390/);
});
test("a difference of an audit can be of one width", async (t) => {
  const repo = await wide(t);
  await run(repo, "approve", "home/home", "--user-said", "ok");
  const audit = (width) => put(repo, "boards/home/audit.json", { audits: [{ screen: "home", at: "2027-01-01T10:00:00Z", differences: [{ expected: "8px", found: "4px", width }] }] });
  audit(390);
  assert.match((await run(repo, "status", "home")).out, /8px → 4px at 390/);
  audit("small");
  assert.deepEqual(await codes(repo), ["bad_audit"]);
});
test("the prototype lists each screen once, and its widths apart", () => {
  const frame = (id, width, port, more = {}) => ({ id, set: "home", name: "Home", width, port, region: true, only: [], problems: [], situation: "draft", ...more });
  const html = ports([frame("home", 1440, "Desktop"), frame("home@390", 390, "<b>")], "home@390");
  assert.match(html, /data-port="home@390" role="menuitemradio" aria-checked="true"/);
  assert.ok(!html.includes("<b><b>"));
  assert.match(screens([frame("menu", 390, "Mobile", { only: ["Mobile"] })], "menu", WORDS.pt), /Só mobile/);
  assert.ok(!screens([frame("menu", 390, "<img>", { only: ["<img>"] })], "menu", WORDS.pt).includes("<img>"));
});
test("the widest widths are one in a component, with the name of the ones it asks for", async (t) => {
  const repo = await project(t);
  put(repo, "config.json", { format: 1, lang: "en", widths: [{ name: "TV", width: 1920 }, { name: "Desktop", width: 1440 }, { name: "Mobile", width: 390 }] });
  put(repo, "system/button/item.json", { name: "Button", widths: true });
  assert.deepEqual(itemOf(repo, "system/button").widths, [{ name: "TV", width: 1080 }, { name: "Mobile", width: 390 }]);
  put(repo, "system/button/item.json", { name: "Button", widths: ["Desktop"] });
  assert.deepEqual(itemOf(repo, "system/button").widths, [{ name: "Desktop", width: 1080 }]);
});
test("a width that the current screen won asks to look at its alternative again", async (t) => {
  const repo = await wide(t);
  const board = readJson(repo, "boards/home/board.json");
  put(repo, "boards/home/board.json", { ...board, screens: [...board.screens, { id: "home-b", name: "B", alternativeOf: "home", widths: ["Mobile"] }] });
  put(repo, "boards/home/home-b.html", page('<h1 data-mk="title">B</h1>'));
  const read = await canvas(t, repo);
  const { seen } = (await read()).boards.flatMap((b) => b.frames).find((f) => f.target === "home/home-b");
  put(repo, "config.json", { format: 1, lang: "en", widths: [{ name: "Desktop", width: 1440 }, { name: "Tablet", width: 820 }, { name: "Mobile", width: 390 }] });
  assert.throws(() => approve(root(repo), "home/home-b", { seen, page: true }), (e) => e.data.code === "stale");
});
test("the same difference in two widths of a screen is decided apart", async (t) => {
  const repo = await wide(t);
  const d = { title: "Gap", expected: "8px", found: "4px" };
  put(repo, "boards/home/audit.json", { audits: [{ screen: "home", at: "2027-01-01T10:00:00Z", differences: [{ ...d, width: 1440 }, { ...d, width: 390 }] }] });
  const read = await canvas(t, repo);
  const data = await read();
  const after = withPending(data, [{ action: "decide", body: { target: "home/home", at: "2027-01-01T10:00:00Z", index: 0, decision: "app" } }]);
  for (const f of after.boards.find((b) => b.id === "home").frames.filter((x) => x.set === "home")) assert.deepEqual(f.audit.differences.map((x) => x.decision), ["app", undefined]);
});
test("a difference of a width that is not there gets a warning, and stays in the report", async (t) => {
  const repo = await wide(t);
  put(repo, "boards/home/audit.json", { audits: [{ screen: "home", at: "2027-01-01T10:00:00Z", differences: [{ expected: "8px", found: "4px", width: 820 }] }] });
  assert.deepEqual(check(root(repo)).warnings.map((w) => w.code), ["audit_width"]);
  assert.equal(itemOf(repo, "home/home").audit.differences.length, 1);
});
test("undoing gives back a proposal with its empty list of screens", async (t) => {
  const repo = await wide(t);
  const board = readJson(repo, "boards/home/board.json");
  put(repo, "boards/home/board.json", { ...board, screens: [...board.screens, { id: "home-b", name: "B", alternativeOf: "home" }] });
  put(repo, "boards/home/home-b.html", page('<h1 data-mk="title">B</h1>'));
  const proposal = { name: "New", screens: [], rounds: [{ options: [{ name: "B", screens: ["home/home-b"] }] }] };
  put(repo, "boards/new/board.json", proposal);
  await run(repo, "approve", "home/home", "--user-said", "ok");
  const done = await run(repo, "approve", "new/A", "--user-said", "ok");
  assert.equal(done.code, 0, done.err);
  assert.equal(readJson(repo, "boards/new/board.json").screens.length, 1);
  assert.equal((await run(repo, "approve", "new", "--undo", "--user-said", "volta")).err, "");
  assert.deepEqual(readJson(repo, "boards/new/board.json"), proposal);
});

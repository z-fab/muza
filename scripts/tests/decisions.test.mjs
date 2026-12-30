// Archiving, commenting on the whole, and undoing what the user decided.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { addComment, approve, archive, changeComment, choose, undo } from "../lib/actions.mjs";
import { load, seen } from "../lib/project.mjs";
import { serve } from "../lib/server.mjs";
import { locked, move, remove, writeFile } from "../lib/store.mjs";
import { at, json, page, project, put, readJson, run } from "./helpers.mjs";

const root = (repo) => path.join(repo, ".muza");
const PAGE = { page: true };
const screen = (id, more = {}) => ({ id, name: id, width: 390, ...more });
const option = (name, ...screens) => ({ name, screens });
const html = (text) => page(`<h1 data-mk="title">${text}</h1>`);
// Everything in .muza/ except what is only of this computer.
const all = (repo) => Object.fromEntries(fs.readdirSync(root(repo), { recursive: true }).filter((f) => !f.startsWith(".cache") && fs.statSync(at(repo, f)).isFile()).sort().map((f) => [f, f.endsWith(".json") ? readJson(repo, f) : fs.readFileSync(at(repo, f), "utf8")]));
const without = (files, ...names) => Object.fromEntries(Object.entries(files).filter(([f]) => !names.includes(f)));
const talk = (repo) => Object.fromEntries(load(root(repo)).comments.map((c) => [c.text, c.status]));
const say = (repo, target, text, more = {}) => addComment(root(repo), { target, at: [0, 0], text, ...more });
const okNow = (repo, target) => approve(root(repo), target, { seen: seen(load(root(repo)).items.find((i) => i.target === target)), page: true });
const situation = (repo, target) => load(root(repo)).items.find((i) => i.target === target)?.situation;
function trip(repo) {
  for (const id of ["a", "b", "c"]) put(repo, `boards/trip/${id}.html`, html(id));
  put(repo, "boards/trip/board.json", { name: "The trip", screens: ["a", "b", "c"].map((s) => screen(s)), rounds: [{ options: [option("Map", "a")] }, { options: [option("Line", "b"), option("Count", "c")] }] });
}
function alternatives(repo, listed = true) {
  const board = readJson(repo, "boards/home/board.json");
  board.screens.splice(1, 0, screen("desktop-b", { width: 1200, alternativeOf: "desktop", notes: [{ title: "t", trigger: "x", effect: "y" }] }));
  board.screens.push(screen("mobile-b", { alternativeOf: "mobile" }));
  put(repo, "boards/home/board.json", board);
  for (const id of ["desktop-b", "mobile-b"]) put(repo, `boards/home/${id}.html`, html(id));
  put(repo, "boards/home/audit.json", { audits: [{ screen: "desktop-b", at: "2026-01-01T00:00:00Z", differences: [] }] });
  if (listed) put(repo, "boards/fresh/board.json", { name: "Fresh", rounds: [{ options: [option("Both", "home/desktop-b", "home/mobile-b")] }] });
}

test("undoing an option of two screens puts everything back as it was", async (t) => {
  const repo = await project(t);
  approve(root(repo), "home/desktop", { said: "ok" });
  alternatives(repo);
  say(repo, "home/desktop-b", "on the alternative");
  say(repo, "home/desktop", "on the current one");
  say(repo, "fresh", "on all of it", { whole: true });
  const done = say(repo, "home/mobile-b", "resolved by hand");
  changeComment(root(repo), done.id, { resolve: true, by: "user" });
  const before = all(repo);
  const r = approve(root(repo), "fresh/A", { said: "this one" });
  assert.equal(r.closed, 3);
  assert.deepEqual([...new Set(Object.values(talk(repo)))], ["resolved"]);
  assert.match(fs.readFileSync(at(repo, "boards/home/desktop.html"), "utf8"), /desktop-b/);
  const back = undo(root(repo), "fresh", PAGE);
  assert.deepEqual([back.undone, back.restored, back.reopened], ["choose", true, 3]);
  assert.deepEqual(without(all(repo), "choices.json"), before);
  assert.deepEqual(readJson(repo, "choices.json"), {});
  assert.equal(talk(repo)["resolved by hand"], "resolved");
  assert.equal(fs.readdirSync(at(repo, ".cache/undo")).length, 0);
  assert.equal(approve(root(repo), "fresh/A", { said: "again" }).approved.length, 2, "it can be approved again");
});
test("undoing one of its screens undoes the whole option", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  approve(root(repo), "fresh/A", { said: "this one" });
  assert.equal(undo(root(repo), "home/mobile", { said: "no, take it back" }).proposal, "fresh");
  assert.equal(situation(repo, "home/desktop"), "draft");
  assert.ok(load(root(repo)).items.some((i) => i.target === "home/desktop-b"));
});
test("an alternative that no board lists, a component and the tokens come back too", async (t) => {
  const repo = await project(t);
  alternatives(repo, false);
  put(repo, "system/tokens-b.css", ":root{--ink:red}");
  put(repo, "system/button-b/item.json", { name: "Other", alternativeOf: "button" });
  put(repo, "system/button-b/index.html", html("other"));
  put(repo, "system/button-b/parts/new.css", "b{color:red}");
  if (!fs.existsSync(at(repo, "system/button"))) {
    put(repo, "system/button/item.json", { name: "Button" });
    put(repo, "system/button/index.html", html("button"));
  }
  for (const [target, official] of [["home/desktop-b", "home/desktop"], ["system/tokens-b", "system/tokens"], ["system/button-b", "system/button"]]) {
    say(repo, target, `about ${target}`);
    const before = without(all(repo), "approvals.json");
    okNow(repo, target);
    assert.equal(situation(repo, official), "approved");
    assert.notDeepEqual(without(all(repo), "approvals.json"), before);
    assert.equal(undo(root(repo), official, PAGE).restored, true, target);
    assert.deepEqual(without(all(repo), "approvals.json"), before, target);
    assert.equal(situation(repo, official), "draft");
  }
});
test("what changed after the approval is never deleted by undoing it", async (t) => {
  const changes = {
    file: (repo) => put(repo, "boards/home/desktop.html", html("later work")),
    entry: (repo) => {
      const board = readJson(repo, "boards/home/board.json");
      put(repo, "boards/home/board.json", { ...board, screens: board.screens.map((s) => (s.id === "desktop" ? { ...s, width: 1111 } : s)) });
    },
    name: (repo) => put(repo, "boards/home/desktop-b.html", html("another alternative")),
  };
  for (const [name, change] of Object.entries(changes)) {
    const repo = await project(t);
    alternatives(repo);
    approve(root(repo), "fresh/A", { said: "this one" });
    change(repo);
    const before = all(repo);
    assert.throws(() => undo(root(repo), "fresh", PAGE), (e) => e.data.code === "undo_changed" && /home/.test(e.message), name);
    assert.deepEqual(all(repo), before, name);
  }
});
test("other work in the same board does not stop it, and stays", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  approve(root(repo), "fresh/A", { said: "this one" });
  const board = readJson(repo, "boards/home/board.json");
  put(repo, "boards/home/board.json", { ...board, name: "Start", screens: [...board.screens, screen("tablet")] });
  put(repo, "boards/home/tablet.html", html("tablet"));
  say(repo, "home/desktop", "later");
  undo(root(repo), "fresh", PAGE);
  const now = readJson(repo, "boards/home/board.json");
  assert.equal(now.name, "Start");
  assert.deepEqual(now.screens.map((s) => s.id).sort(), ["desktop", "desktop-b", "mobile", "mobile-b", "tablet"]);
  assert.equal(load(root(repo)).comments.find((c) => c.text === "later").target, "home/desktop");
});
test("without the copy, and for what an older version approved, it says so and changes nothing", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  approve(root(repo), "fresh/A", { said: "this one" });
  fs.rmSync(at(repo, ".cache/undo"), { recursive: true });
  const before = all(repo);
  assert.throws(() => undo(root(repo), "fresh", PAGE), (e) => e.data.code === "undo_missing");
  const choices = readJson(repo, "choices.json");
  const { id, approved, ...old } = choices.fresh;
  put(repo, "choices.json", { fresh: old });
  const approvals = readJson(repo, "approvals.json");
  put(repo, "approvals.json", Object.fromEntries(Object.entries(approvals).map(([k, { hash, uses, at: when, said }]) => [k, { hash, uses, at: when, said }])));
  for (const target of ["fresh", "home/desktop"]) assert.throws(() => undo(root(repo), target, PAGE), (e) => e.data.code === "undo_missing", target);
  assert.deepEqual(without(all(repo), "choices.json", "approvals.json"), without(before, "choices.json", "approvals.json"));
});
test("approvals of the same item are undone one after the other", async (t) => {
  const repo = await project(t);
  okNow(repo, "home/desktop");
  const first = readJson(repo, "approvals.json");
  put(repo, "boards/home/desktop.html", html("two"));
  say(repo, "home/desktop", "one");
  say(repo, "home/mobile", "other screen");
  okNow(repo, "home/desktop");
  assert.deepEqual(talk(repo), { one: "resolved", "other screen": "open" });
  undo(root(repo), "home/desktop", PAGE);
  assert.deepEqual(readJson(repo, "approvals.json"), first);
  assert.equal(situation(repo, "home/desktop"), "changed");
  assert.equal(talk(repo).one, "open");
  undo(root(repo), "home/desktop", PAGE);
  assert.equal(situation(repo, "home/desktop"), "draft");
  assert.throws(() => undo(root(repo), "home/desktop", PAGE), /not approved/);
});
test("a comment that the user touched after the decision is not opened by undoing it", async (t) => {
  const repo = await project(t);
  const { id } = say(repo, "home/desktop", "one");
  okNow(repo, "home/desktop");
  changeComment(root(repo), id, { reopen: true, by: "user" });
  changeComment(root(repo), id, { resolve: true, by: "user" });
  assert.equal(undo(root(repo), "home/desktop", PAGE).reopened, 0);
  assert.equal(talk(repo).one, "resolved");
});

test("choosing resolves the comments of all rounds, and the agent still hears the ones it did not answer", async (t) => {
  const repo = await project(t);
  trip(repo);
  const asked = say(repo, "trip", "no price in any", { whole: true });
  say(repo, "trip", "bigger number", { whole: true, round: 1, option: 1 });
  const heard = say(repo, "trip/a", "first round");
  changeComment(root(repo), heard.id, { reply: "done" });
  assert.deepEqual(load(root(repo)).comments.map((c) => [c.target, c.place, c.placed]), [["trip", "trip", true], ["trip/2B", "trip", true], ["trip/a", "trip", true]]);
  const info = load(root(repo)).items.find((i) => i.target === "trip/b");
  assert.equal(choose(root(repo), { proposal: "trip", round: 1, option: 0, seen: { "trip/b": seen(info) } }).closed, 3);
  const { data, text } = { data: (await json(repo, "status")).data, text: (await run(repo, "status")).out };
  assert.deepEqual(data.pending.map((c) => c.text), ["no price in any", "bigger number"]);
  assert.match(text, /still for you[\s\S]*closed when the user chose/);
  assert.throws(() => changeComment(root(repo), asked.id, { reopen: true }), /decided/);
  assert.equal((await run(repo, "comment", asked.id, "--reply", "it goes in the real screens")).code, 0);
  assert.throws(() => changeComment(root(repo), asked.id, { reply: "again" }), /decided/);
  assert.equal((await json(repo, "status")).data.pending.length, 1);
  assert.equal(undo(root(repo), "trip", PAGE).reopened, 3);
  assert.equal(load(root(repo)).proposals.find((p) => p.id === "trip").choice, null);
});

test("the whole of a screen, a board and a change with no board of its own can be commented", async (t) => {
  const repo = await project(t);
  alternatives(repo, false);
  say(repo, "home", "the board", { whole: true });
  say(repo, "home/desktop", "the screen", { whole: true });
  say(repo, "~home/desktop", "the change", { whole: true, at: undefined });
  say(repo, "~home/desktop", "its option", { whole: true, round: 0, option: 0 });
  const places = () => Object.fromEntries(load(root(repo)).comments.map((c) => [c.text, c.place]));
  assert.deepEqual(places(), { "the board": "home", "the screen": "home", "the change": "~home/desktop", "its option": "~home/desktop" });
  assert.deepEqual((await json(repo, "check")).data.errors, []);
  const server = await serve(root(repo));
  t.after(() => server.close());
  const { comments } = await (await fetch(`${server.url}project`)).json();
  assert.deepEqual(comments.map((c) => [c.text, c.board, c.frame, c.whole]), [["the board", "home", "", true], ["the screen", "home", "desktop", true], ["the change", "~home/desktop", "", true], ["its option", "~home/desktop", "home/desktop-b", true]]);
  okNow(repo, "home/desktop-b");
  assert.deepEqual(talk(repo), { "the board": "open", "the screen": "resolved", "the change": "resolved", "its option": "resolved" });
  assert.throws(() => say(repo, "nowhere", "x", { whole: true }), /no "nowhere"/);
  assert.throws(() => say(repo, "home/desktop", "x", { at: undefined }), /point/);
  assert.equal((await run(repo, "comment", "home", "--ask", "Which one first?")).code, 0);
});

test("a board, a proposal and a change with no board go to the archive and come back", async (t) => {
  const repo = await project(t);
  trip(repo);
  alternatives(repo, false);
  for (const [target, id] of [["trip", "trip"], ["home/desktop-b", "~home/desktop"], ["home", "home"]]) {
    say(repo, id, `about ${id}`, { whole: true });
    const before = without(all(repo), "archive.json");
    assert.equal((await run(repo, "approve", target, "--archive", "--why", "none is good", "--user-said", "archive it")).code, 0);
    const now = load(root(repo));
    assert.ok(now.archived.has(id));
    assert.equal(talk(repo)[`about ${id}`], "resolved");
    assert.throws(() => say(repo, id, "x", { whole: true }), /archive/, id);
    const { data } = await json(repo, "status");
    assert.equal(data.reasons[id], "none is good");
    assert.ok(data.pending.some((c) => c.text === `about ${id}`));
    assert.ok(!data.proposals.some((p) => p.id === id));
    assert.throws(() => archive(root(repo), id, PAGE), /already/);
    if (id.startsWith("~")) assert.throws(() => okNow(repo, "home/desktop-b"), /archive/);
    assert.equal((await run(repo, "approve", target, "--undo", "--user-said", "bring it back")).code, 0);
    assert.deepEqual(without(all(repo), "archive.json"), before, id);
  }
});
test("a new alternative opens an archived change again", async (t) => {
  const repo = await project(t);
  alternatives(repo, false);
  archive(root(repo), "~home/desktop", PAGE);
  const board = readJson(repo, "boards/home/board.json");
  put(repo, "boards/home/board.json", { ...board, screens: [...board.screens, screen("desktop-c", { alternativeOf: "desktop" })] });
  put(repo, "boards/home/desktop-c.html", html("c"));
  assert.ok(!load(root(repo)).archived.has("~home/desktop"));
});
test("what the agent archived by hand comes back too, and the Design System does not go", async (t) => {
  const repo = await project(t);
  put(repo, "config.json", { format: 1, lang: "pt", archive: ["home"] });
  undo(root(repo), "home", PAGE);
  assert.deepEqual(readJson(repo, "config.json"), { format: 1, lang: "pt", archive: [] });
  assert.throws(() => archive(root(repo), "system/tokens", PAGE), /Only a proposal or a board/);
  assert.throws(() => archive(root(repo), "home", { ...PAGE, why: "x".repeat(501) }), /500/);
  assert.throws(() => archive(root(repo), "home", {}), /user-said/);
  assert.equal((await run(repo, "approve", "home", "--undo")).code, 1);
});
test("a record that points out of the project is refused, and nothing is read or written", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  approve(root(repo), "fresh/A", { said: "this one" });
  const [id] = fs.readdirSync(at(repo, ".cache/undo"));
  const good = readJson(repo, `.cache/undo/${id}/undo.json`);
  fs.writeFileSync(path.join(repo, "secret"), "secret");
  const before = all(repo);
  const refused = (what) => {
    assert.throws(() => undo(root(repo), "fresh", PAGE), (e) => e.data.code === "undo_missing", what);
    assert.deepEqual(all(repo), before, what);
    assert.equal(fs.readFileSync(path.join(repo, "secret"), "utf8"), "secret", what);
  };
  const [first, ...rest] = good.files;
  const bad = { copy: { files: [{ ...first, copy: "../../../../secret" }, ...rest] }, file: { files: [{ ...first, file: "../secret" }, ...rest] }, records: { files: [{ ...first, file: "approvals.json" }, ...rest] }, dir: { dirs: ["../"] }, copies: { copies: { ...good.copies, files: ["boards/../../secret"] } }, board: { comments: [{ id: "x", board: "../..", screen: "a", official: "b" }] } };
  for (const [what, change] of Object.entries(bad)) {
    put(repo, `.cache/undo/${id}/undo.json`, { ...good, ...change });
    refused(what);
  }
  put(repo, `.cache/undo/${id}/undo.json`, good);
  fs.rmSync(at(repo, `.cache/undo/${id}/0`));
  fs.symlinkSync(path.join(repo, "secret"), at(repo, `.cache/undo/${id}/0`));
  refused("link");
  const approvals = readJson(repo, "approvals.json");
  put(repo, "approvals.json", { ...approvals, "home/desktop": { ...approvals["home/desktop"], id: "../..", choice: undefined } });
  assert.throws(() => undo(root(repo), "home/desktop", PAGE), (e) => e.data.code === "undo_missing", "id");
  assert.ok(fs.existsSync(at(repo, "config.json")));
});

// What a second look found: each of these left the project half changed, or undid something else.
const refusedAsItWas = (repo, work, wanted, what) => {
  const before = all(repo);
  assert.throws(work, (e) => (typeof wanted === "string" ? e.data?.code === wanted : wanted.test(e.message)), what);
  assert.deepEqual(all(repo), before, what);
};
const board = (repo, id, change) => put(repo, `boards/${id}/board.json`, change(readJson(repo, `boards/${id}/board.json`)));
function pairs(repo) {
  for (const id of ["x", "xx", "y", "yy", "z", "zz"]) put(repo, `boards/h/${id}.html`, html(id));
  put(repo, "boards/h/board.json", { name: "H", screens: [screen("x"), screen("xx", { alternativeOf: "x" }), screen("y"), screen("yy", { alternativeOf: "y" }), screen("z"), screen("zz", { alternativeOf: "z" })] });
  put(repo, "boards/h/audit.json", { audits: ["xx", "x", "yy", "z"].map((s) => ({ screen: s, at: "2026-01-01T00:00:00Z", differences: [] })) });
  put(repo, "boards/p/board.json", { name: "P", rounds: [{ options: [option("Two", "h/xx", "h/yy")] }] });
}
test("work on the previous versions that the proposal keeps is not deleted", async (t) => {
  for (const change of [(repo) => put(repo, "boards/fresh/before-home-desktop.html", html("mine")), (repo) => board(repo, "fresh", (b) => ({ ...b, screens: b.screens.map((s) => ({ ...s, width: 777 })) }))]) {
    const repo = await project(t);
    alternatives(repo);
    approve(root(repo), "fresh/A", { said: "this one" });
    change(repo);
    refusedAsItWas(repo, () => undo(root(repo), "fresh", PAGE), "undo_changed");
  }
});
test("undoing gives back the same order of screens and audits, and what fails in the middle changes nothing", async (t) => {
  const repo = await project(t);
  pairs(repo);
  say(repo, "h/xx", "one");
  const before = without(all(repo), "choices.json", "approvals.json");
  approve(root(repo), "p/A", { said: "both" });
  fs.mkdirSync(at(repo, "boards/h/yy.html"));
  refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), "undo_changed", "a folder in the place of a file");
  fs.rmdirSync(at(repo, "boards/h/yy.html"));
  const talk = fs.readFileSync(at(repo, "boards/h/comments.json"));
  const approvals = fs.readFileSync(at(repo, "approvals.json"), "utf8");
  fs.writeFileSync(at(repo, "approvals.json"), approvals.replace('"h/y"', '"h/w"'));
  assert.throws(() => undo(root(repo), "p", PAGE));
  assert.match(fs.readFileSync(at(repo, "boards/h/x.html"), "utf8"), /xx/, "nothing moved");
  fs.writeFileSync(at(repo, "approvals.json"), approvals);
  assert.deepEqual(fs.readFileSync(at(repo, "boards/h/comments.json")), talk);
  put(repo, "boards/zzz/board.json", { name: "Other", screens: [] });
  fs.writeFileSync(at(repo, "boards/zzz/comments.json"), "{ broken");
  undo(root(repo), "p", PAGE);
  fs.rmSync(at(repo, "boards/zzz"), { recursive: true });
  assert.deepEqual(without(all(repo), "choices.json", "approvals.json"), before);
});
test("an option that would not work in the place of the current one is refused whole", async (t) => {
  for (const [from, to] of [["yy", "xx"], ["xx", "yy"]]) {
    const repo = await project(t);
    pairs(repo);
    put(repo, `boards/h/${from}.html`, page(`<button data-mk="go" data-go="${to}">go</button>`));
    assert.equal((await json(repo, "check")).data.errors.length, 0);
    refusedAsItWas(repo, () => approve(root(repo), "p/A", { said: "both" }), new RegExp(to), from);
  }
});
test("a choice from before a new round is not undone in part, nor lost by the next one", async (t) => {
  const repo = await project(t);
  pairs(repo);
  approve(root(repo), "p/A", { said: "both" });
  board(repo, "p", (b) => ({ ...b, rounds: [...b.rounds, { options: [option("Third", "h/zz")] }] }));
  assert.throws(() => approve(root(repo), "p/1A", { said: "again" }), /already took the place/);
  const middle = without(all(repo), "choices.json", "approvals.json");
  approve(root(repo), "p/A", { said: "and this" });
  assert.deepEqual((await json(repo, "check")).data.errors, []);
  refusedAsItWas(repo, () => undo(root(repo), "h/x", PAGE), "undo_later");
  undo(root(repo), "p", PAGE);
  assert.deepEqual(without(all(repo), "choices.json", "approvals.json"), middle);
  assert.deepEqual(undo(root(repo), "h/x", PAGE).targets, ["h/x", "h/y"]);
  // A round of plain screens after one that replaced something.
  const plain = await project(t);
  pairs(plain);
  approve(root(plain), "p/A", { said: "both" });
  put(plain, "boards/p/way.html", html("way"));
  board(plain, "p", (b) => ({ ...b, screens: [...b.screens, screen("way")], rounds: [...b.rounds, { options: [option("Way", "way")] }] }));
  approve(root(plain), "p/A", { said: "this way" });
  assert.deepEqual((await json(plain, "check")).data.errors, []);
  assert.deepEqual(load(root(plain)).proposals.find((p) => p.id === "p").rounds.map((r) => r.current.map((i) => i.id)), [["before-h-x", "before-h-y"], []]);
  assert.equal(undo(root(plain), "p", PAGE).restored, undefined);
  assert.equal(undo(root(plain), "h/y", PAGE).restored, true);
});
test("a file that another screen started to use does not change under it", async (t) => {
  const repo = await project(t);
  pairs(repo);
  board(repo, "h", (b) => ({ ...b, screens: b.screens.map((s) => (s.id === "x" ? { ...s, file: "shared.html" } : s)) }));
  fs.renameSync(at(repo, "boards/h/x.html"), at(repo, "boards/h/shared.html"));
  approve(root(repo), "p/A", { said: "both" });
  board(repo, "h", (b) => ({ ...b, screens: [...b.screens, screen("mobile", { file: "shared.html" })] }));
  okNow(repo, "h/mobile");
  refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), "undo_changed");
});
test("a board in the archive does not change through a proposal", async (t) => {
  const repo = await project(t);
  pairs(repo);
  archive(root(repo), "h", PAGE);
  refusedAsItWas(repo, () => approve(root(repo), "p/A", { said: "both" }), /archive/);
  undo(root(repo), "h", PAGE);
  approve(root(repo), "p/A", { said: "both" });
  archive(root(repo), "h", PAGE);
  refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), /archive/);
});
test("a change that no board lists is apart from the one that a proposal has", async (t) => {
  const repo = await project(t);
  pairs(repo);
  put(repo, "boards/h/xxx.html", html("xxx"));
  board(repo, "h", (b) => ({ ...b, screens: [...b.screens, screen("xxx", { alternativeOf: "x" })] }));
  say(repo, "~h/x", "the change", { whole: true });
  say(repo, "h/x", "the screen", { whole: true });
  assert.deepEqual((await json(repo, "status")).data.comments.map((c) => c.target), ["~h/x", "h/x"]);
  assert.deepEqual((await json(repo, "status", "~h/x")).data.comments.map((c) => c.text), ["the change"]);
  assert.throws(() => archive(root(repo), "h/x", PAGE), /Only a proposal/);
  archive(root(repo), "h/xxx", PAGE);
  assert.ok(load(root(repo)).archived.has("~h/x"));
  undo(root(repo), "h/xxx", PAGE);
  approve(root(repo), "p/A", { said: "both" });
  assert.deepEqual(talk(repo), { "the change": "open", "the screen": "resolved" });
  undo(root(repo), "p", PAGE);
  okNow(repo, "h/xxx");
  assert.equal(talk(repo)["the change"], "resolved");
});
test("only what was decided is undone: the page says which decision, and a damaged copy is refused", async (t) => {
  const repo = await project(t);
  const { id } = okNow(repo, "home/mobile");
  put(repo, "boards/home/mobile.html", html("two"));
  okNow(repo, "home/mobile");
  refusedAsItWas(repo, () => undo(root(repo), "home/mobile", { ...PAGE, decision: id }), "stale");
  pairs(repo);
  approve(root(repo), "p/A", { said: "both" });
  const [copy] = fs.readdirSync(at(repo, ".cache/undo"));
  fs.truncateSync(at(repo, `.cache/undo/${copy}/0`), 5);
  refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), "undo_missing");
});
test("an old approval of a board with another name is undone, and equal ids of two boards are two comments", async (t) => {
  const repo = await project(t);
  okNow(repo, "home/desktop");
  const { "home/desktop": { id, ...old } } = readJson(repo, "approvals.json");
  put(repo, "approvals.json", { "home/desktop": old });
  fs.renameSync(at(repo, "boards/home"), at(repo, "boards/start"));
  assert.equal(situation(repo, "start/desktop"), "approved");
  undo(root(repo), "start/desktop", PAGE);
  assert.equal(situation(repo, "start/desktop"), "draft");
  pairs(repo);
  const one = say(repo, "h/z", "one");
  put(repo, "boards/start/comments.json", { comments: [{ ...one, screen: "mobile", text: "other", status: "resolved" }] });
  okNow(repo, "h/z");
  assert.equal(undo(root(repo), "h/z", PAGE).reopened, 1);
  assert.deepEqual(talk(repo), { one: "open", other: "resolved" });
});
test("work that stops in the middle leaves every file, folder and link as it was", async (t) => {
  const repo = await project(t);
  put(repo, "system/part/item.json", { name: "Part" });
  put(repo, "system/part/index.html", html("part"));
  fs.symlinkSync("index.html", at(repo, "system/part/link.html"));
  const before = all(repo);
  assert.throws(() => locked(root(repo), () => {
    writeFile(root(repo), at(repo, "system/part/index.html"), "other");
    move(root(repo), at(repo, "system/part"), at(repo, ".cache/old"));
    writeFile(root(repo), at(repo, "system/part/new.html"), "new");
    writeFile(root(repo), at(repo, "boards/fresh/deep/a.html"), "new");
    remove(root(repo), at(repo, "boards/home"));
    throw new Error("stop");
  }), /stop/);
  assert.deepEqual(all(repo), before);
  assert.ok(fs.lstatSync(at(repo, "system/part/link.html")).isSymbolicLink());
  assert.ok(!fs.existsSync(at(repo, "boards/fresh")) && !fs.existsSync(at(repo, ".cache/old")));
});

// A third look: what a stop, a damaged record, an old page or a later round could still do.
test("when a file cannot be written, what was already replaced comes back", { skip: process.getuid?.() === 0 }, async (t) => {
  const repo = await project(t);
  pairs(repo);
  okNow(repo, "h/z");
  const before = all(repo);
  fs.chmodSync(root(repo), 0o555);
  try {
    assert.throws(() => approve(root(repo), "p/A", { said: "both" }), /EACCES|EPERM/);
  } finally {
    fs.chmodSync(root(repo), 0o755);
  }
  assert.deepEqual(all(repo), before);
});
test("a refused approval leaves the empty folders, and no copy of its own", async (t) => {
  const repo = await project(t);
  pairs(repo);
  put(repo, "boards/h/parts/a.css", "b{}");
  put(repo, "boards/h/x.html", page('<link rel="stylesheet" href="parts/a.css"><b data-mk="b">x</b>'));
  put(repo, "boards/h/xx.html", page('<button data-mk="go" data-go="xx">go</button>'));
  fs.mkdirSync(at(repo, "boards/p/parts"));
  const cache = () => fs.readdirSync(at(repo, ".cache"), { recursive: true }).filter((f) => /undo|previous/.test(f));
  refusedAsItWas(repo, () => approve(root(repo), "p/A", { said: "both" }), /xx/);
  assert.ok(fs.existsSync(at(repo, "boards/p/parts")));
  assert.deepEqual(cache(), []);
});
test("a record of the copy that was changed or cut is not used", async (t) => {
  const repo = await project(t);
  pairs(repo);
  approve(root(repo), "p/A", { said: "both" });
  const name = `.cache/undo/${fs.readdirSync(at(repo, ".cache/undo"))[0]}/undo.json`;
  const good = readJson(repo, name);
  for (const files of [good.files.map((f, n) => (n ? f : { ...f, copy: null })), good.files.slice(1)]) {
    put(repo, name, { ...good, files });
    refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), "undo_missing");
  }
  put(repo, name, good);
  assert.equal(undo(root(repo), "p", PAGE).restored, true);
});
test("an old page cannot undo a newer decision, nor approve an option that changed", async (t) => {
  const repo = await project(t);
  pairs(repo);
  okNow(repo, "h/x");
  const { "h/x": { id, ...old } } = readJson(repo, "approvals.json");
  put(repo, "approvals.json", { "h/x": old });
  const server = await serve(root(repo));
  t.after(() => server.close());
  const { boards } = await (await fetch(`${server.url}project`)).json();
  const { decision } = boards.find((b) => b.id === "h").frames.find((f) => f.target === "h/x");
  assert.equal(decision, old.at);
  const shown = Object.fromEntries(load(root(repo)).items.filter((i) => ["h/xx", "h/yy"].includes(i.target)).map((i) => [i.target, seen(i)]));
  board(repo, "p", (b) => ({ ...b, rounds: [{ options: [option("Two", "h/xx")] }] }));
  refusedAsItWas(repo, () => choose(root(repo), { proposal: "p", round: 0, option: 0, seen: shown }), "stale");
  approve(root(repo), "p/A", { said: "ok" });
  for (const sent of [decision, ""]) refusedAsItWas(repo, () => undo(root(repo), "h/x", { ...PAGE, decision: sent }), "stale");
});
test("undoing a component does not take a file that a new screen uses", async (t) => {
  const repo = await project(t);
  for (const id of ["btn", "btn-b"]) {
    put(repo, `system/${id}/item.json`, { name: id, ...(id === "btn-b" ? { alternativeOf: "btn" } : {}) });
    put(repo, `system/${id}/index.html`, html(id));
  }
  put(repo, "system/btn-b/theme.css", "b{color:red}");
  okNow(repo, "system/btn-b");
  const uses = (name) => put(repo, "boards/home/mobile.html", page(`<link rel="stylesheet" href="../../system/btn/${name}"><b data-mk="b">x</b>`));
  uses("theme.css");
  refusedAsItWas(repo, () => undo(root(repo), "system/btn", PAGE), "undo_changed");
  put(repo, "boards/home/mobile.html", html("mobile"));
  assert.equal(undo(root(repo), "system/btn", PAGE).restored, true);
});
test("each round keeps what it showed when a later one replaces the same screen", async (t) => {
  const repo = await project(t);
  pairs(repo);
  put(repo, "boards/p/board.json", { name: "P", rounds: [{ options: [option("One", "h/xx")] }] });
  approve(root(repo), "p/A", { said: "one" });
  // The same name again, for another drawing.
  put(repo, "boards/h/xx.html", html("second"));
  board(repo, "h", (b) => ({ ...b, screens: [...b.screens, screen("xx", { alternativeOf: "x" })] }));
  board(repo, "p", (b) => ({ ...b, rounds: [...b.rounds, { options: [option("Two", "h/xx")] }] }));
  const rounds = () => load(root(repo)).proposals.find((p) => p.id === "p").rounds.map((r) => [r.current.map((i) => i.target), r.options.flatMap((o) => o.items.map((i) => i.target))]);
  assert.deepEqual(rounds(), [[["p/before-h-x"], ["h/x"]], [["h/x"], ["h/xx"]]]);
  approve(root(repo), "p/A", { said: "two" });
  assert.deepEqual(rounds(), [[["p/before-h-x"], ["p/before-h-x-2"]], [["p/before-h-x-2"], ["h/x"]]]);
  assert.deepEqual((await json(repo, "check")).data.errors, []);
  undo(root(repo), "p", PAGE);
  assert.deepEqual(rounds(), [[["p/before-h-x"], ["h/x"]], [["h/x"], ["h/xx"]]]);
});
test("many rounds later the order of the decisions still holds", async (t) => {
  const repo = await project(t);
  pairs(repo);
  approve(root(repo), "p/A", { said: "both" });
  const start = all(repo);
  for (let n = 0; n < 7; n += 1) {
    put(repo, `boards/p/way${n}.html`, html(`way${n}`));
    board(repo, "p", (b) => ({ ...b, screens: [...b.screens, screen(`way${n}`)], rounds: [...b.rounds, { options: [option("Way", `way${n}`)] }] }));
    approve(root(repo), "p/A", { said: "this" });
  }
  refusedAsItWas(repo, () => undo(root(repo), "h/x", PAGE), "undo_later");
  for (let n = 0; n < 7; n += 1) {
    undo(root(repo), "p", PAGE);
    board(repo, "p", (b) => ({ ...b, rounds: b.rounds.slice(0, -1) }));
  }
  assert.deepEqual(readJson(repo, "choices.json"), start["choices.json"]);
});
test("undoing does not open comments of a board that is in the archive", async (t) => {
  const repo = await project(t);
  pairs(repo);
  put(repo, "boards/p/board.json", { name: "P", rounds: [{ options: [option("One", "h/xx"), option("Two", "home/mobile-b")] }] });
  alternatives(repo, false);
  say(repo, "home/mobile-b", "the other one");
  approve(root(repo), "p/A", { said: "one" });
  assert.equal(talk(repo)["the other one"], "resolved");
  archive(root(repo), "home", PAGE);
  refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), /archive/);
  undo(root(repo), "home", PAGE);
  undo(root(repo), "p", PAGE);
  assert.equal(talk(repo)["the other one"], "open");
});
test("an alternative that did not win, or that comes back in another round, can be approved there", async (t) => {
  for (const first of [false, true]) {
    const repo = await project(t);
    pairs(repo);
    put(repo, "boards/h/xxx.html", html("xxx"));
    board(repo, "h", (b) => ({ ...b, screens: [...b.screens, screen("xxx", { alternativeOf: "x" })] }));
    put(repo, "boards/p/board.json", { name: "P", rounds: [{ options: [option("One", "h/xx"), option("Two", "h/xxx")] }] });
    if (first) approve(root(repo), "p/A", { said: "one" });
    board(repo, "p", (b) => ({ ...b, rounds: [...b.rounds, { options: [option("Two again", "h/xxx")] }] }));
    const before = without(all(repo), "approvals.json", "choices.json");
    approve(root(repo), "p/A", { said: "two" });
    assert.match(fs.readFileSync(at(repo, "boards/h/x.html"), "utf8"), /xxx/);
    assert.deepEqual((await json(repo, "check")).data.errors, []);
    undo(root(repo), "p", PAGE);
    assert.deepEqual(without(all(repo), "approvals.json", "choices.json"), before);
  }
});
test("a refused option leaves an approved component as it was, and an approved screen is not broken by one", async (t) => {
  const repo = await project(t);
  pairs(repo);
  for (const id of ["btn", "btn-b"]) {
    put(repo, `system/${id}/item.json`, { name: id, ...(id === "btn-b" ? { alternativeOf: "btn" } : {}) });
    put(repo, `system/${id}/index.html`, html(id));
  }
  put(repo, "system/btn/style.css", "b{color:red}");
  put(repo, "system/btn-b/theme.css", "b{color:blue}");
  okNow(repo, "system/btn");
  put(repo, "boards/h/xx.html", page('<button data-mk="go" data-go="xx">go</button>'));
  put(repo, "boards/p/board.json", { name: "P", rounds: [{ options: [option("Both", "system/btn-b", "h/xx")] }] });
  refusedAsItWas(repo, () => approve(root(repo), "p/A", { said: "both" }), /xx/);
  assert.equal(situation(repo, "system/btn"), "approved");
  put(repo, "boards/h/xx.html", html("xx"));
  put(repo, "boards/h/z.html", page('<link rel="stylesheet" href="../../system/btn/style.css"><b data-mk="b">x</b>'));
  okNow(repo, "h/z");
  refusedAsItWas(repo, () => approve(root(repo), "p/A", { said: "both" }), /style\.css/);
  put(repo, "system/btn-b/style.css", "b{}");
  approve(root(repo), "p/A", { said: "both" });
  // A link of the board to a file that would leave.
  fs.symlinkSync("../../system/btn/theme.css", at(repo, "boards/h/own.css"));
  put(repo, "boards/h/y.html", page('<link rel="stylesheet" href="own.css"><b data-mk="b">x</b>'));
  refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), "undo_changed");
});
test("a decision can still be undone when a later round is open", async (t) => {
  const repo = await project(t);
  pairs(repo);
  const start = without(all(repo), "choices.json", "approvals.json", "boards/p/board.json");
  approve(root(repo), "p/A", { said: "both" });
  for (const n of [1, 2]) {
    board(repo, "p", (b) => ({ ...b, screens: [...(b.screens || []), screen(`way${n}`)], rounds: [...b.rounds, { options: [option("Way", `way${n}`)] }] }));
    put(repo, `boards/p/way${n}.html`, html("way"));
    approve(root(repo), "p/A", { said: "this" });
  }
  for (let n = 0; n < 3; n += 1) undo(root(repo), "p", PAGE);
  assert.deepEqual(without(all(repo), "choices.json", "approvals.json", "boards/p/board.json", "boards/p/way1.html", "boards/p/way2.html"), start);
  assert.throws(() => undo(root(repo), "p", PAGE), /not decided/);
});
test("a proposal does not come back with open comments in a board of the archive", async (t) => {
  const repo = await project(t);
  pairs(repo);
  say(repo, "h/xx", "one");
  archive(root(repo), "p", PAGE);
  archive(root(repo), "h", PAGE);
  refusedAsItWas(repo, () => undo(root(repo), "p", PAGE), /"h" is in the archive/);
  undo(root(repo), "h", PAGE);
  undo(root(repo), "p", PAGE);
  assert.equal(talk(repo).one, "open");
});
test("a link to a file out of the project is kept as a link, and that file is never read nor written", async (t) => {
  const repo = await project(t);
  const secret = path.join(repo, "secret.txt");
  fs.writeFileSync(secret, "a secret of this computer");
  for (const id of ["btn", "btn-b"]) {
    put(repo, `system/${id}/item.json`, { name: id, ...(id === "btn-b" ? { alternativeOf: "btn" } : {}) });
    put(repo, `system/${id}/index.html`, html(id));
    fs.symlinkSync(secret, at(repo, `system/${id}/${id}.txt`));
    fs.symlinkSync(id === "btn" ? secret : "index.html", at(repo, `system/${id}/both.txt`));
  }
  const links = () => ["btn/btn.txt", "btn/both.txt", "btn-b/btn-b.txt", "btn-b/both.txt"].map((f) => fs.readlinkSync(at(repo, `system/${f}`)));
  const before = links();
  okNow(repo, "system/btn-b");
  const cache = at(repo, ".cache/undo");
  for (const f of fs.readdirSync(cache, { recursive: true }).map((x) => path.join(cache, x))) if (fs.lstatSync(f).isFile()) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /a secret of this/);
  assert.equal(undo(root(repo), "system/btn", PAGE).restored, true);
  assert.deepEqual(links(), before);
  assert.equal(fs.readFileSync(secret, "utf8"), "a secret of this computer");
  assert.deepEqual(fs.readdirSync(at(repo, "system/btn")).sort(), ["both.txt", "btn.txt", "index.html", "item.json"]);
});

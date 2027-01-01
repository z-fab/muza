import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { addComment, approve, changeComment, choose, undo } from "../lib/actions.mjs";
import { load } from "../lib/project.mjs";
import { serve } from "../lib/server.mjs";
import { at, json, page, project, put, readJson, run } from "./helpers.mjs";

const screen = (id, more = {}) => ({ id, name: id, width: 390, ...more });
const option = (name, ...screens) => ({ name, screens });
const root = (repo) => path.join(repo, ".muza");
function trip(repo, rounds, screens = ["a", "a-2", "b", "c"]) {
  for (const id of screens) put(repo, `boards/trip/${id}.html`, page(`<h1 data-mk="title">${id}</h1>`));
  put(repo, "boards/trip/board.json", { name: "The trip", screens: screens.map((s) => screen(s)), rounds });
}
const ROUNDS = [{ options: [option("Map", "a", "a-2"), option("Line", "b")] }, { options: [option("Count", "c")] }];
function alternatives(repo) {
  const board = readJson(repo, "boards/home/board.json");
  board.screens.push(screen("desktop-b", { width: 1280, alternativeOf: "desktop" }), screen("mobile-b", { alternativeOf: "mobile" }));
  put(repo, "boards/home/board.json", board);
  for (const id of ["desktop-b", "mobile-b"]) put(repo, `boards/home/${id}.html`, page(`<h1 data-mk="title">${id}</h1>`));
  put(repo, "boards/fresh/board.json", { name: "Fresh", rounds: [{ options: [option("Both", "home/desktop-b", "home/mobile-b")] }] });
}
const problems = async (repo) => (await json(repo, "check")).data.errors.filter((e) => e.code.startsWith("bad_")).map((e) => e.message);
async function state(t, repo) {
  const server = await serve(root(repo));
  t.after(() => server.close());
  return async () => (await fetch(`${server.url}project`)).json();
}

test("a good proposal has no problem", async (t) => {
  const repo = await project(t);
  trip(repo, ROUNDS);
  alternatives(repo);
  assert.deepEqual(await problems(repo), []);
});
for (const [name, rounds, said] of [
  ["no round", [], /one round or more/],
  ["no options", [{}], /needs an "options" list/],
  ["an option without screens", [{ options: [{ name: "X" }] }], /needs a "name" and a "screens" list/],
  ["a screen that does not exist", [{ options: [option("X", "z")] }], /not in "screens"/],
  ["a target that is not an alternative", [{ options: [option("X", "home/desktop")] }], /not an alternative/],
  ["the two kinds together", [{ options: [option("X", "a", "home/desktop-b")] }], /mixes/],
  ["the same screen in two options", [{ options: [option("X", "a"), option("Y", "a")] }], /already in this round/],
  ["a screen in no option", [{ options: [option("X", "a")] }], /"b" is in no option/],
]) {
  test(`check points out ${name}`, async (t) => {
    const repo = await project(t);
    alternatives(repo);
    fs.rmSync(at(repo, "boards/fresh"), { recursive: true });
    trip(repo, rounds);
    assert.match((await problems(repo)).join("\n"), said);
  });
}
test("an alternative is in one proposal only", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  put(repo, "boards/other/board.json", { name: "Other", rounds: [{ options: [option("X", "home/desktop-b")] }] });
  assert.match((await problems(repo)).join("\n"), /is also in the proposal/);
});
test("a proposal is not in a group", async (t) => {
  const repo = await project(t);
  trip(repo, ROUNDS);
  put(repo, "config.json", { ...readJson(repo, "config.json"), groups: [{ name: "G", boards: ["trip"] }] });
  assert.match((await problems(repo)).join("\n"), /is a proposal/);
});

test("choosing records the way to go and approves nothing", async (t) => {
  const repo = await project(t);
  trip(repo, ROUNDS);
  const r = await run(repo, "approve", "trip/1A", "--user-said", "go with the map");
  assert.equal(r.code, 0, r.err);
  const { trip: c } = readJson(repo, "choices.json");
  assert.deepEqual([c.round, c.option, c.rounds, c.said], [0, 0, 2, "go with the map"]);
  assert.ok(load(root(repo)).items.filter((i) => i.board === "trip").every((i) => i.situation === "draft"));
  assert.match((await run(repo, "status", "trip")).out, /decided, trip\/1A · user: go with the map/);
  assert.match((await run(repo, "approve", "trip/Z", "--user-said", "x")).err, /no such option/);
});
test("a screen of an option is not approved alone", async (t) => {
  const repo = await project(t);
  trip(repo, ROUNDS);
  alternatives(repo);
  assert.match((await run(repo, "approve", "trip/c", "--user-said", "x")).err, /trip\/A/);
  assert.match((await run(repo, "approve", "home/desktop-b", "--user-said", "x")).err, /fresh\/A/);
});
test("the page cannot choose what changed after it was shown", async (t) => {
  const repo = await project(t);
  trip(repo, ROUNDS);
  assert.throws(() => choose(root(repo), { proposal: "trip", round: 1, option: 0, seen: { "trip/c": "old" } }), /changed after/);
  assert.ok(!fs.existsSync(at(repo, "choices.json")));
});
test("a decided proposal is only for reading, until it is reopened or has a new round", async (t) => {
  const repo = await project(t);
  trip(repo, ROUNDS);
  const c = addComment(root(repo), { target: "trip/c", at: [0, 0], text: "Hi" });
  approve(root(repo), "trip/A", { said: "this" });
  assert.throws(() => addComment(root(repo), { target: "trip/c", at: [0, 0], text: "More" }), /decided/);
  assert.throws(() => changeComment(root(repo), c.id, { reopen: true }), /decided/);
  assert.throws(() => approve(root(repo), "trip/1A", { said: "other" }), /decided/);
  undo(root(repo), "trip", { page: true });
  changeComment(root(repo), c.id, { reply: "x" });
  approve(root(repo), "trip/A", { said: "this" });
  trip(repo, [...ROUNDS, { options: [option("Mix", "d")] }], ["a", "a-2", "b", "c", "d"]);
  assert.equal(load(root(repo)).proposals[0].choice, null);
  approve(root(repo), "trip/A", { said: "the mix" });
  assert.equal(readJson(repo, "choices.json").trip.round, 2);
});

test("approving an option changes all its screens and keeps what there was", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  const before = fs.readFileSync(at(repo, "boards/home/desktop.html"), "utf8");
  const said = await run(repo, "approve", "fresh/A", "--user-said", "approved");
  assert.equal(said.code, 0, said.err);
  assert.match(fs.readFileSync(at(repo, "boards/home/desktop.html"), "utf8"), /desktop-b/);
  assert.match(fs.readFileSync(at(repo, "boards/home/mobile.html"), "utf8"), /mobile-b/);
  assert.equal(fs.readFileSync(at(repo, "boards/fresh/before-home-desktop.html"), "utf8"), before);
  assert.deepEqual(load(root(repo)).items.filter((i) => i.board === "home").map((i) => [i.id, i.situation]), [["desktop", "approved"], ["mobile", "approved"]]);
  assert.deepEqual((await json(repo, "check")).data.errors, []);
  const p = (await (await state(t, repo))()).boards.find((b) => b.id === "fresh");
  assert.deepEqual(p.rounds, [{ done: true, current: ["before-home-desktop", "before-home-mobile"], options: [{ letter: "A", name: "Both", change: true, frames: ["home/desktop", "home/mobile"] }] }]);
});
test("an option with a problem in one screen changes none", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  fs.rmSync(at(repo, "boards/home/mobile-b.html"));
  const files = () => fs.readdirSync(at(repo, "boards"), { recursive: true }).sort();
  const before = files();
  assert.match((await run(repo, "approve", "fresh/A", "--user-said", "ok")).err, /mobile-b/);
  assert.deepEqual(files(), before);
  assert.ok(!fs.existsSync(at(repo, "choices.json")));
});
test("a new round after an approval proposes over the new current screen", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  approve(root(repo), "fresh/A", { said: "ok" });
  const board = readJson(repo, "boards/home/board.json");
  board.screens.push(screen("desktop-b", { width: 1280, alternativeOf: "desktop" }));
  put(repo, "boards/home/board.json", board);
  put(repo, "boards/home/desktop-b.html", page('<h1 data-mk="title">second</h1>'));
  const fresh = readJson(repo, "boards/fresh/board.json");
  put(repo, "boards/fresh/board.json", { ...fresh, rounds: [...fresh.rounds, { options: [option("Again", "home/desktop-b")] }] });
  assert.deepEqual(await problems(repo), []);
  assert.equal(load(root(repo)).proposals[0].choice, null);
  approve(root(repo), "fresh/A", { said: "again" });
  assert.match(fs.readFileSync(at(repo, "boards/home/desktop.html"), "utf8"), /second/);
  assert.deepEqual(await problems(repo), []);
});
test("an alternative in no proposal becomes one, and its comments go there", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  fs.rmSync(at(repo, "boards/fresh"), { recursive: true });
  addComment(root(repo), { target: "home/desktop-b", anchor: "title", at: [0, 0], text: "Bigger" });
  const data = await (await state(t, repo))();
  assert.deepEqual(data.boards.filter((b) => b.rounds).map((b) => b.id), ["~home/desktop", "~home/mobile"]);
  assert.deepEqual(data.boards.find((b) => b.id === "home").frames.map((f) => f.id), ["desktop", "mobile"]);
  const [c] = data.comments;
  assert.deepEqual([c.board, c.frame, c.n], ["~home/desktop", "home/desktop-b", 1]);
});

test("the agent asks on an element, and the turn goes from the user to the agent", async (t) => {
  const repo = await project(t);
  const r = await json(repo, "comment", "home/desktop", "--ask", "Which one?", "--on", "cta");
  assert.equal(r.code, 0);
  const { id } = r.data.comment;
  const turn = () => load(root(repo)).comments.find((c) => c.id === id).waitsFor;
  assert.deepEqual([r.data.comment.by, turn()], ["agent", "user"]);
  assert.match((await run(repo, "status", "home")).out, /agent: Which one\?/);
  changeComment(root(repo), id, { reply: "The first", by: "user" });
  assert.equal(turn(), "agent");
  assert.match((await run(repo, "comment", "home/desktop", "--ask", "x", "--on", "nothing")).err, /no data-mk/);
  assert.match((await run(repo, "comment", "home/desktop", "--ask", "x", "--reply", "y")).err, /alone/);
  assert.match((await run(repo, "comment", id, "--on", "cta")).err, /--ask/);
});
test("the stamp of a screen changes with its files, and not with the Design System", async (t) => {
  const repo = await project(t);
  const get = await state(t, repo);
  const stamps = async () => (await get()).boards.find((b) => b.id === "home").frames.map((f) => f.stamp);
  const [desktop, mobile] = await stamps();
  put(repo, "system/tokens.css", fs.readFileSync(at(repo, "system/tokens.css"), "utf8").replace("8px", "9px"));
  assert.deepEqual(await stamps(), [desktop, mobile]);
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title">New</h1>'));
  const after = await stamps();
  assert.equal(after[0], desktop);
  assert.notEqual(after[1], mobile);
});

test("what took the place of the official one by a proposal is approved again by itself", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  const said = ["--user-said", "ok"];
  assert.equal((await run(repo, "approve", "fresh/A", ...said)).code, 0);
  const situation = (target) => load(root(repo)).items.find((i) => i.target === target).situation;
  const change = () => { for (const id of ["desktop", "mobile"]) put(repo, `boards/home/${id}.html`, page(`<h1 data-mk="title">${id}, later</h1>`)); };
  change();
  assert.equal(situation("home/desktop"), "changed");
  const again = await run(repo, "approve", "home/desktop", ...said);
  assert.equal(again.code, 0, again.err);
  assert.equal(situation("home/desktop"), "approved");
  // On the page too.
  const frame = (await (await state(t, repo))()).boards.flatMap((b) => b.frames).find((f) => f.target === "home/mobile");
  approve(root(repo), "home/mobile", { page: true, seen: frame.seen });
  assert.equal(situation("home/mobile"), "approved");
  // Undoing takes back only this approval, and the one of the proposal is there again.
  for (const target of ["home/mobile", "home/desktop"]) undo(root(repo), target, { page: true });
  assert.equal(situation("home/desktop"), "changed");
  assert.equal(readJson(repo, "choices.json").fresh.option, 0);
  assert.equal(readJson(repo, "approvals.json")["home/desktop"].choice, "fresh");
  // With the archive too, which is only about the proposal.
  assert.equal((await run(repo, "approve", "fresh", "--archive", ...said)).code, 0);
  assert.equal((await run(repo, "approve", "home/desktop", ...said)).code, 0);
});
test("one that gains the second theme after a proposal is approved again", async (t) => {
  const repo = await project(t);
  alternatives(repo);
  await run(repo, "approve", "fresh/A", "--user-said", "ok");
  put(repo, "config.json", { ...readJson(repo, "config.json"), themes: ["light", "dark"] });
  const r = await run(repo, "approve", "home/mobile", "--user-said", "ok");
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(readJson(repo, "approvals.json")["home/mobile"].themes, ["light", "dark"]);
});
test("an alternative that waits for the user, or a screen of the proposal, is not approved by itself", async (t) => {
  const repo = await project(t);
  trip(repo, ROUNDS);
  alternatives(repo);
  for (const target of ["home/desktop-b", "trip/c"]) assert.match((await run(repo, "approve", target, "--user-said", "ok")).err, /is part of the option/);
  await run(repo, "approve", "trip/A", "--user-said", "ok");
  assert.match((await run(repo, "approve", "trip/c", "--user-said", "ok")).err, /is part of the option/);
});

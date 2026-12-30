// What the agent says that changed: it is not a comment until the user answers it.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { addComment, approve, archive, changeComment, undo } from "../lib/actions.mjs";
import { load, seen } from "../lib/project.mjs";
import { forPage } from "../lib/server.mjs";
import { json, page, project, put, readJson, run } from "./helpers.mjs";

const root = (repo) => path.join(repo, ".muza");
const say = async (repo, target, text, ...more) => (await json(repo, "comment", target, "--changed", text, ...more)).data.comment;
const changes = (repo) => load(root(repo)).changes.map((c) => [c.anchor, c.text, c.status]);
const okNow = (repo, target) => approve(root(repo), target, { seen: seen(load(root(repo)).items.find((i) => i.target === target)), page: true });

test("it is not a comment: it takes no number and waits for nobody", async (t) => {
  const repo = await project(t);
  const first = await say(repo, "home/desktop", "The button says Go", "--on", "cta");
  assert.deepEqual([first.by, first.changed, first.status], ["agent", true, "open"]);
  addComment(root(repo), { target: "home/desktop", at: [0, 0], text: "Hi" });
  const p = load(root(repo));
  assert.deepEqual(p.comments.map((c) => [c.text, c.n]), [["Hi", 1]]);
  const data = forPage(p, "/");
  assert.deepEqual([data.comments.length, data.changes.length, data.changes[0].changed, data.changes[0].frame], [1, 1, true, "desktop"]);
  const all = (await json(repo, "status")).data;
  assert.deepEqual([all.comments.length, all.changes], [1, undefined]);
  assert.match((await run(repo, "status", "home")).out, /not seen by the user yet\n {2}home\/desktop · cta: The button says Go/);
  assert.equal((await run(repo, "check")).code, 0);
});
test("only the newest words about each element stay", async (t) => {
  const repo = await project(t);
  await say(repo, "home/desktop", "One", "--on", "cta");
  await say(repo, "home/desktop", "Title", "--on", "title");
  await say(repo, "home/desktop", "All");
  const { id } = await say(repo, "home/mobile", "Other screen", "--on", "title");
  changeComment(root(repo), id, { resolve: true, by: "user" });
  await say(repo, "home/desktop", "Two", "--on", "cta");
  assert.deepEqual(changes(repo), [["title", "Title", "open"], ["", "All", "open"], ["title", "Other screen", "resolved"], ["cta", "Two", "open"]]);
  await say(repo, "home/mobile", "Again", "--on", "title");
  assert.deepEqual(changes(repo).at(-1), ["title", "Again", "open"]);
  assert.equal(changes(repo).length, 4);
});
test("with an answer it is a comment that waits for the agent, and the others keep their numbers", async (t) => {
  const repo = await project(t);
  const { id } = await say(repo, "home/desktop", "The button says Go", "--on", "cta");
  addComment(root(repo), { target: "home/desktop", at: [0, 0], text: "One" });
  addComment(root(repo), { target: "home/mobile", at: [0, 0], text: "Two" });
  assert.match((await run(repo, "comment", id, "--reply", "x")).err, /--changed/, "the agent does not answer itself");
  changeComment(root(repo), id, { reply: "Go back", by: "user" });
  const p = load(root(repo));
  assert.deepEqual(p.comments.map((c) => [c.text, c.n, c.waitsFor]), [["One", 1, "agent"], ["Two", 2, "agent"], ["The button says Go", 3, "agent"]]);
  assert.deepEqual(p.changes, []);
  assert.equal((await run(repo, "comment", id, "--reply", "Done")).code, 0);
});
test("the answer stays in the width where the user read it", async (t) => {
  const repo = await project(t);
  put(repo, "boards/one/board.json", { name: "One", screens: [{ id: "a", name: "A" }] });
  put(repo, "boards/one/a.html", page('<h1 data-mk="title">Hi</h1>'));
  const { id } = await say(repo, "one/a", "Smaller", "--on", "title");
  changeComment(root(repo), id, { reply: "Ok", width: 390, by: "user" });
  assert.equal(load(root(repo)).comments[0].width, 390);
});
test("approving takes it out without counting it, and undoing brings it back", async (t) => {
  const repo = await project(t);
  await say(repo, "home/desktop", "One", "--on", "cta");
  await say(repo, "home/mobile", "Other", "--on", "title");
  assert.equal(okNow(repo, "home/desktop").closed, 0);
  assert.deepEqual(changes(repo).map((c) => c[2]), ["resolved", "open"]);
  const back = undo(root(repo), "home/desktop", { page: true });
  assert.equal(back.reopened, 0);
  assert.deepEqual(changes(repo).map((c) => c[2]), ["open", "open"]);
  assert.equal(archive(root(repo), "home", { page: true }).closed, 0);
  assert.deepEqual(changes(repo).map((c) => c[2]), ["resolved", "resolved"]);
});
test("it goes with an alternative that takes the place of its screen, and comes back with it", async (t) => {
  const repo = await project(t);
  okNow(repo, "home/desktop");
  const board = readJson(repo, "boards/home/board.json");
  board.screens.push({ id: "desktop-b", name: "Other", width: 1280, alternativeOf: "desktop" });
  put(repo, "boards/home/board.json", board);
  put(repo, "boards/home/desktop-b.html", page('<h1 data-mk="title">New</h1>'));
  await say(repo, "home/desktop-b", "A new title", "--on", "title");
  okNow(repo, "home/desktop-b");
  const at = () => load(root(repo)).changes.map((c) => [c.target, c.status]);
  assert.deepEqual(at(), [["home/desktop", "resolved"]]);
  undo(root(repo), "home/desktop", { page: true });
  assert.deepEqual(at(), [["home/desktop-b", "open"]]);
});
test("it is about one screen or item, and alone", async (t) => {
  const repo = await project(t);
  const err = async (...argv) => (await run(repo, "comment", ...argv)).err;
  assert.match(await err("home", "--changed", "x"), /one screen/);
  assert.match(await err("system/principles/total", "--changed", "x"), /one screen/);
  assert.match(await err("home/desktop", "--changed", "x", "--ask", "y"), /alone/);
  assert.match(await err("home/desktop", "--changed", "x", "--on", "nothing"), /no data-mk/);
  assert.match(await err("home/desktop", "--changed", " "), /needs a text/);
  assert.match(await err("home/nothing", "--changed", "x"), /There is no/);
  assert.equal((await run(repo, "comment", "system/button", "--changed", "Rounder", "--on", "button")).code, 0);
});

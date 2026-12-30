import test from "node:test";
import assert from "node:assert/strict";
import { at, json, page, project, put, run } from "./helpers.mjs";
import { addComment, approve, archive } from "../lib/actions.mjs";

const root = (repo) => at(repo, "");
const said = { said: "ok" };

test("the brief has what holds apart from what waits", async (t) => {
  const repo = await project(t);
  put(repo, "system/principles.json", { principles: [{ id: "a", name: "First", text: "Do this." }, { id: "b", name: "Second", text: "Do that." }, { id: "c", name: "Third", text: "No." }, { id: "d", name: "Newer", text: "Do this well.", replaces: ["a"] }] });
  approve(root(repo), "system/principles/a", said);
  archive(root(repo), "system/principles/c", { ...said, why: "Ugly" });
  approve(root(repo), "system/button", said);
  put(repo, "system/card/item.json", { name: "Card" });
  put(repo, "system/card/index.html", "<p data-mk='p'>x</p>");
  const { data } = await json(repo, "brief");
  assert.deepEqual(data.principles.approved.map((p) => p.name), ["First"]);
  assert.deepEqual(data.principles.waiting.map((p) => p.name), ["Second", "Newer"]);
  assert.deepEqual(data.principles.discarded.map((p) => p.why), ["Ugly"]);
  assert.deepEqual(data.components.map((c) => [c.name, c.situation, c.purpose]), [["Button", "approved", "The action of a screen"], ["Card", "draft", null]]);
  assert.deepEqual(data.foundations.groups[0].tokens[0], { name: "--blue", values: [{ in: "", value: "#00f" }] });
  assert.equal(data.place, null);
  approve(root(repo), "system/principles/d", said);
  assert.equal((await json(repo, "brief")).data.principles.discarded.length, 1, "one that was replaced is not a refusal");
  const { out } = await run(repo, "brief");
  assert.ok(out.indexOf("Newer: Do this well.") < out.indexOf("they do not hold yet"));
  for (const command of ["muza shot <board>", "muza check", "muza comment <id>", ".muza/system/principles.json", "design.md"]) assert.ok(out.includes(command), command);
});
test("the brief of a board has its screens, notes, comments and shared files, and the commands with its name", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop", notes: [{ anchor: "cta", title: "Going", trigger: "Click", effect: "It goes", duration: "200ms" }] }, { id: "mobile", name: "Mobile" }] });
  put(repo, "boards/home/home.css", "p{margin:0}");
  for (const s of ["desktop", "mobile"]) put(repo, `boards/home/${s}.html`, page('<button data-mk="cta">Go</button>', '<link rel="stylesheet" href="home.css">'));
  const c = addComment(root(repo), { target: "home/desktop", anchor: "cta", at: [0.5, 0.5], text: "Bigger" });
  for (const name of ["home", "home/desktop"]) {
    const { place } = (await json(repo, "brief", name)).data;
    assert.deepEqual(place.screens.map((s) => s.target), ["home/desktop", "home/mobile"]);
    assert.deepEqual(place.shared, [{ file: "boards/home/home.css", usedBy: ["home/desktop", "home/mobile"] }]);
    assert.deepEqual(place.comments.map((x) => x.id), [c.id]);
  }
  const { out } = await run(repo, "brief", "home");
  assert.equal(out.split("Click → It goes").length, 2, "a note of several screens comes once");
  assert.match(out, /muza shot home:/);
});
test("the brief of a proposal has its rounds and the choice, and every brief what was archived with a reason", async (t) => {
  const repo = await project(t);
  const make = (id, name) => {
    put(repo, `boards/${id}/board.json`, { name, screens: [{ id: "a", name: "A" }, { id: "b", name: "B" }], rounds: [{ options: [{ name: "Map", screens: ["a"] }, { name: "Line", screens: ["b"] }] }] });
    for (const s of ["a", "b"]) put(repo, `boards/${id}/${s}.html`, page('<p data-mk="p">x</p>'));
  };
  make("trip", "Follow the trip");
  make("old", "Old idea");
  approve(root(repo), "trip/A", { said: "The map" });
  archive(root(repo), "old", { ...said, why: "Too heavy" });
  const { data } = await json(repo, "brief", "trip");
  assert.equal(data.place.chosen, "trip/A");
  assert.deepEqual(data.place.rounds[0].map((o) => o.name), ["Map", "Line"]);
  assert.match((await run(repo, "brief", "trip")).out, /trip\/A Map · chosen by the user: The map/);
  assert.match((await run(repo, "brief")).out, /Old idea: Too heavy/);
  assert.match((await run(repo, "brief", "old")).out, /only for reading/);
});
test("the brief of the Design System, of a change with no board, and of nothing", async (t) => {
  const repo = await project(t);
  assert.equal((await json(repo, "brief", "system")).data.place.kind, "system");
  assert.match((await run(repo, "brief", "system/button")).out, /muza shot system\/button:/);
  put(repo, "system/button-b/item.json", { name: "Button B", alternativeOf: "button" });
  put(repo, "system/button-b/index.html", "<button data-mk='button'>x</button>");
  const r = await run(repo, "brief", "~system/button");
  assert.match(r.out, /in place of system\/button/);
  assert.match(r.out, /muza shot system\/button:/);
  const none = await run(repo, "brief", "nope");
  assert.equal(none.code, 1);
  assert.match(none.err, /muza brief alone/);
});

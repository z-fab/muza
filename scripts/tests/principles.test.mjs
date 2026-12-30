import test from "node:test";
import assert from "node:assert/strict";
import { at, json, project, put, readJson, run } from "./helpers.mjs";
import { addComment, approve, archive, changeComment, undo } from "../lib/actions.mjs";
import { load } from "../lib/project.mjs";
import { forPage } from "../lib/server.mjs";
import { principles as html } from "../../app/views.mjs";
import { quick, withPending } from "../../app/pending.mjs";
import { WORDS } from "../../app/words.mjs";

const P = "system/principles";
const root = (repo) => at(repo, "");
const LIST = [
  { id: "total", name: "Prices are totals", text: "Fees are already in the price.", where: "Payments" },
  { id: "time", name: "The time comes first", text: "The time is the largest text." },
  { id: "times", name: "Both times together", text: "The arrival is next to the departure.", replaces: ["time"] },
];
const write = (repo, list = LIST) => put(repo, `${P}.json`, { principles: list });
async function made(t, list) {
  const repo = await project(t);
  write(repo, list);
  return repo;
}
const situations = (repo) => Object.fromEntries(load(root(repo)).principles.map((p) => [p.id, p.situation]));
const shown = (repo) => forPage(load(root(repo)), "/v/x/").boards.find((b) => b.id === P);
const one = (repo, id) => shown(repo).principles.find((p) => p.id === id);
const said = { said: "ok" };

test("a principle is a draft until the user approves it, and has no part in the screens", async (t) => {
  const repo = await made(t);
  assert.deepEqual(situations(repo), { total: "draft", time: "draft", times: "draft" });
  assert.equal((await json(repo, "check")).data.errors.length, 0);
  assert.equal((await json(repo, "status")).data.items.length, 4);
  assert.equal((await run(repo, "approve", `${P}/total`, "--user-said", "Yes, always")).code, 0);
  assert.equal(readJson(repo, "approvals.json")[`${P}/total`].said, "Yes, always");
  assert.equal(situations(repo).total, "approved");
  assert.equal((await json(repo, "check")).data.warnings.some((w) => w.code === "approval_of_nothing"), false);
});
test("without words of the user nothing is approved nor discarded", async (t) => {
  const repo = await made(t);
  assert.equal((await run(repo, "approve", `${P}/total`)).code, 1);
  assert.equal((await run(repo, "approve", `${P}/total`, "--archive")).code, 1);
  assert.equal(situations(repo).total, "draft");
});
for (const [name, bad] of [
  ["no id", { name: "A", text: "b" }], ["an id that is a path", { id: "../x", name: "A", text: "b" }], ["no name", { id: "a", text: "b" }], ["no text", { id: "a", name: "A" }],
  ["a text of two lines", { id: "a", name: "A", text: "b\nc" }], ["a long name", { id: "a", name: "A".repeat(81), text: "b" }], ["the same id twice", { id: "total", name: "A", text: "b" }],
  ["a list that is not one", { id: "a", name: "A", text: "b", from: "x" }], ["itself to replace", { id: "a", name: "A", text: "b", replaces: ["a"] }], ["nothing to replace", { id: "a", name: "A", text: "b", replaces: ["zz"] }], ["null", null],
]) test(`a principle with ${name} is refused, and the others stay`, async (t) => {
  const repo = await made(t, [LIST[0], bad]);
  const { errors } = (await json(repo, "check")).data;
  assert.deepEqual(errors.map((e) => e.code), ["bad_principle"]);
  assert.equal(situations(repo).total, "draft");
  assert.equal(shown(repo).problems.length, 1);
});
test("a file that is broken is told on its page", async (t) => {
  const repo = await project(t);
  put(repo, `${P}.json`, "{");
  assert.equal((await json(repo, "check")).data.errors[0].target, P);
  assert.equal(shown(repo).problems.length, 1);
});
test("one that changed after the approval is an error, and another one can take its place", async (t) => {
  const repo = await made(t);
  approve(root(repo), `${P}/time`, said);
  write(repo, LIST.map((p) => (p.id === "time" ? { ...p, text: "Other" } : p)));
  assert.equal(situations(repo).time, "changed");
  assert.match((await json(repo, "check")).data.errors[0].message, /"replaces": \["time"\]/);
  assert.equal(one(repo, "time").situation, "changed");
});
test("a new version discards the one it replaces, and undoing brings it back approved", async (t) => {
  const repo = await made(t);
  approve(root(repo), `${P}/time`, said);
  const before = readJson(repo, "approvals.json");
  const done = approve(root(repo), `${P}/times`, said);
  assert.deepEqual(done.discarded, [`${P}/time`]);
  assert.deepEqual(situations(repo), { total: "draft", time: "discarded", times: "approved" });
  assert.equal(one(repo, "time").instead, `${P}/times`);
  assert.throws(() => approve(root(repo), `${P}/time`, said), /discarded/);
  undo(root(repo), `${P}/times`, said);
  assert.deepEqual(situations(repo), { total: "draft", time: "approved", times: "draft" });
  assert.deepEqual(readJson(repo, "approvals.json"), before);
  assert.deepEqual(readJson(repo, "archive.json"), {});
});
test("one that is discarded comes back as a draft, and exactly as it was when the discard is taken back", async (t) => {
  const repo = await made(t);
  approve(root(repo), `${P}/total`, said);
  assert.equal((await run(repo, "approve", `${P}/total`, "--archive", "--why", "Not here", "--user-said", "out")).code, 0);
  assert.equal(situations(repo).total, "discarded");
  assert.equal(one(repo, "total").why, "Not here");
  assert.equal((await json(repo, "check")).data.warnings.some((w) => w.code === "archive_of_nothing"), false);
  const r = await run(repo, "approve", `${P}/total`, "--undo", "--user-said", "back");
  assert.match(r.out, /as a draft/);
  assert.equal(situations(repo).total, "draft");
  approve(root(repo), `${P}/total`, said);
  const { id } = archive(root(repo), `${P}/total`, { page: true });
  assert.throws(() => undo(root(repo), `${P}/total`, { page: true, decision: "other", exact: true }), (e) => e.data.code === "stale");
  undo(root(repo), `${P}/total`, { page: true, decision: id, exact: true });
  assert.equal(situations(repo).total, "approved");
});
test("the page does not approve words that it did not show", async (t) => {
  const repo = await made(t);
  const { seen } = one(repo, "times");
  write(repo, LIST.map((p) => (p.id === "time" ? { ...p, text: "Other" } : p)));
  assert.throws(() => approve(root(repo), `${P}/times`, { page: true, seen }), (e) => e.data.code === "stale");
  approve(root(repo), `${P}/times`, { page: true, seen: one(repo, "times").seen });
  assert.equal(situations(repo).times, "approved");
});
test("a comment on a principle is on its page, closed by the decision and open again without it", async (t) => {
  const repo = await made(t);
  const c = addComment(root(repo), { target: `${P}/total`, whole: true, text: "Shorter" });
  assert.equal(c.screen, "principles/total");
  const told = () => forPage(load(root(repo)), "/v/x/").comments.find((x) => x.id === c.id);
  assert.deepEqual([told().board, told().frame, told().n, told().placed], [P, "principles/total", 1, true]);
  const answered = await run(repo, "comment", c.id, "--reply", "Done");
  assert.match(answered.out, /about a principle/);
  assert.equal(approve(root(repo), `${P}/total`, said).closed, 1);
  assert.equal(told().status, "resolved");
  assert.equal(undo(root(repo), `${P}/total`, said).reopened, 1);
  archive(root(repo), `${P}/total`, said);
  assert.throws(() => addComment(root(repo), { target: `${P}/total`, whole: true, text: "x" }), /discarded/);
  assert.throws(() => changeComment(root(repo), c.id, { reopen: true, by: "user" }), /discarded/);
  assert.throws(() => addComment(root(repo), { target: `${P}/none`, whole: true, text: "x" }), /no principle/);
});
test("answering a comment asks if it holds for the project, with what there is", async (t) => {
  const repo = await made(t);
  archive(root(repo), `${P}/total`, said);
  const c = addComment(root(repo), { target: "home/desktop", anchor: "cta", at: [0.5, 0.5], text: "Bigger" });
  const r = await run(repo, "comment", c.id, "--reply", "Done");
  assert.match(r.out, /hold for the whole project\?/);
  assert.match(r.out, /There are: The time comes first; Both times together\./);
  assert.match(r.out, /Discarded by the user: Prices are totals\./);
  assert.doesNotMatch((await run(repo, "comment", c.id, "--resolve")).out, /whole project/);
});
test("a comment that a principle came from and is gone gets a warning", async (t) => {
  const repo = await made(t, [{ ...LIST[0], from: ["zzz"] }]);
  assert.deepEqual((await json(repo, "check")).data.warnings.filter((w) => w.target.startsWith(P)).map((w) => w.code), ["principle_without_comment"]);
});
test("the purpose of a component touches no approval, and check asks for it", async (t) => {
  const repo = await project(t);
  approve(root(repo), "system/button", said);
  put(repo, "system/button/item.json", { name: "Button" });
  let r = (await json(repo, "check")).data;
  assert.deepEqual([r.errors.length, r.warnings.some((w) => w.code === "no_purpose")], [0, true]);
  put(repo, "system/button/item.json", { name: "Button", purpose: "Other" });
  r = (await json(repo, "check")).data;
  assert.deepEqual([r.errors.length, r.warnings.some((w) => w.code === "no_purpose")], [0, false]);
  put(repo, "system/button/item.json", { name: "Button", purpose: "a\nb" });
  assert.equal((await json(repo, "check")).data.errors[0].code, "bad_component");
});
test("a component cannot be called principles", async (t) => {
  const repo = await project(t);
  put(repo, "system/principles/item.json", { name: "P" });
  put(repo, "system/principles/index.html", "<p data-mk='p'>x</p>");
  assert.equal((await json(repo, "check")).data.errors[0].code, "bad_component");
});

test("what people wrote is escaped on the page", async (t) => {
  const evil = '<img src=x onerror="a">';
  const repo = await made(t, [{ id: "a", name: evil, text: evil, where: evil, from: ["c1"] }, { id: "b", name: evil, text: evil, replaces: ["a"] }]);
  archive(root(repo), `${P}/b`, { ...said, why: evil });
  const out = html(shown(repo), [{ id: "c1", boardName: evil, text: evil }], WORDS.en, { origins: new Set(["a"]), unfolded: true, ways: () => ({ pins: "", does: "" }) });
  assert.ok(!out.includes("<img"));
  assert.ok(out.includes('data-go="c1"'));
});
test("what the user does shows before it is written", async (t) => {
  const repo = await made(t);
  approve(root(repo), `${P}/time`, said);
  const truth = { boards: [shown(repo)], comments: [] };
  const after = (...pending) => Object.fromEntries(withPending(truth, pending).boards[0].principles.map((p) => [p.id, p.situation]));
  assert.ok(["approve", "archive", "undo"].every(quick));
  const adopt = { action: "approve", body: { target: `${P}/times` } };
  assert.deepEqual(after(adopt), { total: "draft", time: "discarded", times: "approved" });
  assert.deepEqual(after(adopt, { action: "undo", body: { target: `${P}/times` } }), { total: "draft", time: "approved", times: "draft" });
  const drop = { action: "archive", body: { target: `${P}/time` } };
  assert.equal(after(drop).time, "discarded");
  assert.equal(after(drop, { action: "undo", body: { target: `${P}/time`, exact: true } }).time, "approved");
  assert.equal(after(drop, { action: "undo", body: { target: `${P}/time` } }).time, "draft");
});

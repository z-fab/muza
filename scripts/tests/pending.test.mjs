import assert from "node:assert/strict";
import test from "node:test";
import { line, renamed, unwritten, withPending, without } from "../../app/pending.mjs";

const at = "2026-12-29T12:00:00.000Z";
const difference = (title) => ({ title, expected: "red", found: "blue" });
const frame = (id, more) => ({ id, target: `home/${id}`, name: id, situation: "draft", ...more });
const truth = () => ({
  boards: [{ id: "home", name: "Home", frames: [frame("a", { audit: { at, differences: [difference("Color"), difference("Size")] } }), frame("b", { audit: { at, differences: [difference("Color")] } })] }],
  comments: [{ id: "c1", n: 1, board: "home", frame: "a", target: "home/a", text: "One", status: "open", replies: [], waitsFor: "user" }],
});
const comment = { key: 1, action: "comment", id: "new-1", board: "home", frame: "a", at, body: { target: "home/a", anchor: "", at: [0, 0], text: "Two", steps: [] } };
const reply = (on, text, key = 2) => ({ key, action: "change", on, at, body: { reply: text } });

test("what the user did shows at once, and the data of the server stays as it was", () => {
  const before = truth();
  const data = withPending(before, [comment, reply("c1", "Yes"), { key: 3, action: "change", on: "c1", at, body: { resolve: true } }, { key: 4, action: "approve", body: { target: "home/b" } }]);
  assert.deepEqual(before, truth());
  const [one, two] = data.comments;
  assert.deepEqual([one.status, one.waitsFor, one.replies[0].text, one.replies[0].saving], ["resolved", "agent", "Yes", true]);
  assert.deepEqual([two.n, two.boardName, two.frameName, two.text, two.saving], [2, "Home", "a", "Two", true]);
  assert.deepEqual(data.boards[0].frames.map((f) => f.situation), ["draft", "approved"]);
});
test("a decision holds for the other screens with the same difference, and can be taken back", () => {
  const decide = (decision) => ({ key: 5, action: "decide", body: { target: "home/a", at, index: 0, decision } });
  const decided = (list) => withPending(truth(), list).boards[0].frames.map((f) => f.audit.differences.map((d) => d.decision));
  assert.deepEqual(decided([decide("app")]), [["app", undefined], ["app"]]);
  assert.deepEqual(decided([decide("app"), decide(null)]), [[undefined, undefined], [undefined]]);
});
test("an answer to a comment that is not written yet follows it to its new name", () => {
  const list = renamed([comment, reply("new-1", "And more")], "new-1", "abc123");
  const made = withPending(truth(), list).comments.at(-1);
  assert.deepEqual([made.id, made.replies[0].text], ["abc123", "And more"]);
});
test("what is not written leaves alone, with its text; a comment takes its answers along", () => {
  const list = [comment, reply("new-1", "And more"), reply("c1", "Yes", 3)];
  assert.deepEqual(without(list, list[2]), { pending: list.slice(0, 2), text: "Yes" });
  assert.deepEqual(without(list, comment), { pending: [list[2]], text: "Two\n\nAnd more" });
});
test("what is about something that left the project changes nothing", () => {
  const gone = [reply("zzz", "x"), { key: 6, action: "approve", body: { target: "no/no" } }, { key: 7, action: "decide", body: { target: "home/a", at: "other", index: 0, decision: "app" } }];
  assert.deepEqual(withPending(truth(), gone), truth());
});
test("requests go one at a time, in order, and one that fails does not stop the others", async () => {
  const turn = line();
  const seen = [];
  const work = (name, ms, fails) => turn(async () => {
    seen.push(`${name} in`);
    await new Promise((r) => setTimeout(r, ms));
    seen.push(`${name} out`);
    if (fails) throw new Error(name);
    return name;
  });
  const all = await Promise.allSettled([work("a", 15), work("b", 5, true), work("c", 0)]);
  assert.deepEqual(seen, ["a in", "a out", "b in", "b out", "c in", "c out"]);
  assert.deepEqual(all.map((r) => r.status), ["fulfilled", "rejected", "fulfilled"]);
});
test("the page only asks before it closes while something is not written", () => {
  assert.equal(unwritten([]), false);
  assert.equal(unwritten([{ ...comment, saved: true }]), false);
  assert.equal(unwritten([{ ...comment, saved: true }, reply("c1", "Yes")]), true);
});

test("what the server wrote is no longer being saved, also before the page reads it again", () => {
  const { comments } = withPending(truth(), [{ ...comment, saved: true }, { ...reply("c1", "Yes"), saved: true }]);
  assert.deepEqual([comments[0].replies[0].saving, comments[1].saving], [false, false]);
});
test("what changed leaves when it is seen or its screen is approved, and an answer makes it a comment", () => {
  const told = () => ({ ...truth(), changes: [{ id: "t1", changed: true, by: "agent", board: "home", frame: "a", target: "home/a", text: "New", status: "open", replies: [] }] });
  const after = (...list) => withPending(told(), list);
  assert.equal(after({ key: 1, action: "change", on: "t1", at, body: { resolve: true } }).changes[0].status, "resolved");
  assert.equal(after({ key: 1, action: "approve", body: { target: "home/a" } }).changes[0].status, "resolved");
  assert.equal(after({ key: 1, action: "approve", body: { target: "home/b" } }).changes[0].status, "open");
  const data = after({ ...reply("t1", "No"), frame: "a@390", frameName: "a, 390" });
  const c = data.comments.at(-1);
  assert.deepEqual([data.changes.length, c.n, c.changed, c.status, c.frame, c.waitsFor], [0, 2, undefined, "open", "a@390", "agent"]);
});
test("what was corrected or deleted shows at once, and the Undo brings it back to its place", () => {
  const edit = (on, body, more = {}) => ({ key: 8, action: "edit", on, body, ...more });
  const base = { ...truth(), numbers: { home: 5 } };
  base.comments.push({ ...base.comments[0], id: "c3", n: 3, text: "Three", replies: [{ by: "user", at, text: "a" }], waitsFor: "agent" });
  const texts = (...list) => withPending(base, list).comments.map((c) => [c.id, c.text, c.n]);
  assert.deepEqual(texts(edit("c1", { edit: "Uno", message: 0 }))[0], ["c1", "Uno", 1]);
  assert.equal(withPending(base, [edit("c3", { edit: "b", message: 1 })]).comments[1].replies[0].text, "b");
  assert.deepEqual(withPending(base, [edit("c3", { drop: true, message: 1 })]).comments[1].replies, []);
  assert.deepEqual(texts(edit("c1", { drop: true })), [["c3", "Three", 3]]);
  const back = edit("c1", { restore: true }, { kept: base.comments[0] });
  assert.deepEqual(texts(edit("c1", { drop: true }), back), [["c1", "One", 1], ["c3", "Three", 3]]);
  assert.deepEqual(texts(back), [["c1", "One", 1], ["c3", "Three", 3]], "also when the server has done it");
  assert.deepEqual(texts(comment).at(-1), ["new-1", "Two", 6], "a deleted number is not used again");
  const list = [comment, reply("new-1", "More"), edit("new-1", { edit: "Dos", message: 0 }), edit("new-1", { drop: true, message: 1 })];
  assert.equal(without(list, comment).text, "Dos", "what comes back is the corrected text");
});

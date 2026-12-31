import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { audit, compose, filtered, hint, list, mark, dot, notes, requestOfDecisions, thread } from "../../app/views.mjs";
import { WORDS } from "../../app/words.mjs";

const bad = '<img src=x onerror="a()">';
const c = (over) => ({ id: "a1", n: 1, board: "home", frame: "desktop", frameName: "Desktop", boardName: "Home", anchor: "cta", at: [0, 0], text: "Bigger button", status: "open", created: "2027-01-01T10:00:00Z", replies: [], placed: true, waitsFor: "agent", steps: [], ...over });

test("both languages have the same words", () => {
  assert.deepEqual(Object.keys(WORDS.pt).sort(), Object.keys(WORDS.en).sort());
});
test("every word is used by the page", () => {
  const source = ["app.mjs", "views.mjs"].map((f) => fs.readFileSync(new URL(`../../app/${f}`, import.meta.url), "utf8")).join("\n");
  // The situations of an item are read by their name in the data.
  const unused = Object.keys(WORDS.en).filter((k) => !["draft", "approved", "changed"].includes(k) && !new RegExp(`T\\.${k}\\b`).test(source));
  assert.deepEqual(unused, []);
});
test("the list filters by situation and searches the conversation, the element and the board", () => {
  const all = [c(), c({ id: "b", status: "resolved", text: "Old" }), c({ id: "d", anchor: "menu", replies: [{ by: "agent", at: "2027-01-01T10:00:00Z", text: "Fechei à direita" }] })];
  const ids = (filter, search = "") => filtered(all, filter, search).map((x) => x.id);
  assert.deepEqual(ids("open"), ["a1", "d"]);
  assert.deepEqual(ids("resolved"), ["b"]);
  assert.deepEqual(ids("all"), ["a1", "b", "d"]);
  assert.deepEqual(ids("all", "MENU"), ["d"]);
  assert.deepEqual(ids("all", "a direita"), ["d"], "accents do not matter");
  assert.deepEqual(ids("all", "home"), ["a1", "b", "d"]);
});
test("what people and files write never becomes markup", () => {
  const T = WORDS.en;
  const talk = c({ text: bad, anchor: bad, frameName: bad, boardName: bad, replies: [{ by: "agent", at: "2027-01-01T10:00:00Z", text: bad }] });
  const report = { at: "2027-01-01T10:00:00Z", app: bad, differences: [{ title: bad, anchor: bad, expected: bad, found: bad }] };
  const note = { frame: "x", frameName: bad, title: bad, anchor: bad, trigger: bad, effect: bad, duration: bad, curve: bad };
  for (const html of [thread(talk, T), list([talk], T, "", ""), audit({ name: bad, audit: report }, bad, T, 0), notes([note], T, 0)]) assert.doesNotMatch(html, /<img/);
});
test("the conversation only adds a line when the place of the comment is gone or hidden", () => {
  const T = WORDS.en;
  assert.doesNotMatch(thread(c(), T), /class="turn/);
  assert.doesNotMatch(thread(c({ status: "resolved", placed: false }), T), /class="turn/);
  assert.ok(thread(c({ placed: false }), T).includes(T.lostPlace));
  assert.ok(thread(c(), T, true).includes(T.hiddenNow));
});
test("the request with the decisions says what to do with each decided difference", () => {
  const differences = [{ title: "Color", anchor: "cta", expected: "a", found: "b", decision: "app" }, { expected: "4px", found: "8px", decision: "design" }, { expected: "x", found: "y" }];
  const text = requestOfDecisions({ name: "Desktop", audit: { differences } }, "Home", WORDS.en);
  assert.match(text, /Color \(cta\): fix the app/);
  assert.match(text, /4px → 8px: change the design/);
  assert.doesNotMatch(text, /x → y/);
});
test("a screen that does not conform has its own mark, and keeps the situation in words", () => {
  const T = WORDS.en;
  assert.deepEqual(mark("draft", {}, T), { shape: "draft", title: "Draft" });
  assert.deepEqual(mark("approved", { differences: 0, problems: 0 }, T), { shape: "approved", title: "Approved" });
  for (const s of ["draft", "approved", "changed"]) assert.deepEqual(mark(s, { differences: 2 }, T), { shape: "differs", title: `${T[s]}, Does not conform: 2 differences` });
});
test("a screen with a problem has a mark of its own, before the audit and the situation", () => {
  const T = WORDS.en;
  assert.deepEqual(mark("approved", { problems: 1 }, T), { shape: "failed", title: "Approved, problem" });
  assert.deepEqual(mark("draft", { problems: 2, differences: 1 }, T), { shape: "failed", title: `Draft, 2 problems, Does not conform: ${T.differences(1)}` });
  assert.match(dot(mark("draft", { problems: 1 }, T)), /class="dot failed".*<svg/);
});
test("a difference that is in other screens says where, in the panel and in the request", () => {
  const T = WORDS.en;
  const differences = [{ title: "Color", expected: "a", found: "b", decision: "app", also: ["mobile", "gone"] }, { title: "Space", expected: "c", found: "d", also: [] }];
  const frame = { name: "Desktop", audit: { at: "2027-01-01T10:00:00Z", app: "", differences } };
  const html = audit(frame, "Home", T, -1, { mobile: bad });
  assert.equal(html.split(`<dt>${T.alsoIn}</dt>`).length, 2);
  assert.doesNotMatch(html, /<img/);
  assert.match(requestOfDecisions(frame, "Home", T, { mobile: "Mobile" }), /Color, also in Mobile: fix the app/);
});

test("a comment in use says the steps, and not that its place is gone", () => {
  const T = WORDS.pt;
  const used = c({ placed: false, steps: [{ kind: "click", name: "top.menu", label: "Menu", times: 1 }, { kind: "fill", name: "email", label: "", times: 1 }, { kind: "click", name: "", label: bad, times: 3 }] });
  const html = thread(used, T, true);
  assert.match(html, /Depois de clicar em <b>Menu<\/b>, preencher <b>email<\/b>, clicar em <b>[^<]*<\/b> 3 vezes/);
  assert.ok(!html.includes(T.lostPlace) && !html.includes(T.hiddenNow));
  assert.ok(hint(used, T).includes(T.inUse) && list([used], T, "", "").includes(T.inUse));
  assert.match(compose("Mobile", T, used.steps), /Depois de clicar em <b>Menu/);
  assert.doesNotMatch(compose("Mobile", T), /class="turn/);
});

test("in the archive a conversation and an audit have nothing to press, and keep what was decided", () => {
  const T = WORDS.en;
  const talk = thread(c(), T, false, true);
  assert.match(talk, /Bigger button/);
  assert.doesNotMatch(talk, /data-resolve|data-send|<textarea/);
  const report = audit({ name: "Desktop", audit: { at: "2027-01-01T10:00:00Z", app: "", differences: [{ expected: "a", found: "b", decision: "app" }] } }, "Home", T, -1, {}, true);
  assert.match(report, /Fix the app/);
  assert.doesNotMatch(report, /data-decision|data-request/);
});

test("the files of the page have no mistake of syntax, which would leave it blank", () => {
  for (const f of fs.readdirSync(new URL("../../app/", import.meta.url)).filter((n) => /\.m?js$/.test(n))) execFileSync(process.execPath, ["--check", fileURLToPath(new URL(`../../app/${f}`, import.meta.url))], { stdio: "pipe" });
});
test("who answers is Muza, with the logo; what changed is seen, and not resolved", () => {
  const T = WORDS.en;
  const talk = thread(c({ replies: [{ by: "agent", at: "2027-01-01T10:00:00Z", text: "Done" }] }), T);
  assert.equal(talk.split('class="muza"').length, 2, "only beside Muza");
  assert.match(talk, /class="you".*?<b>You<\/b>.*class="muza".*?<b>Muza<\/b>/s);
  assert.match(talk, /<b>Muza<\/b>/);
  const told = thread(c({ by: "agent", changed: true }), T);
  assert.match(told, /What changed<\/span><button class="btn" data-seen>/);
  assert.doesNotMatch(told, /data-resolve/);
  assert.match(hint(c({ by: "agent", changed: true }), T), /<small>What changed/);
});
test("the pencil is only beside what the user wrote and nobody answered; the bin of an answer, beside the last one", () => {
  const T = WORDS.en;
  const r = (by, text) => ({ by, at: "2027-01-01T10:00:00Z", text });
  const seen = (more, ...rest) => [...thread(c(more), T, ...rest).matchAll(/data-(edit|erase)="(\w+)"/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(seen({ replies: [] }), ["erase all", "edit 0"]);
  assert.deepEqual(seen({ replies: [r("agent", "Done"), r("user", "Hm"), r("user", "Ok")] }), ["erase all", "edit 2", "edit 3", "erase 3"]);
  assert.deepEqual(seen({ replies: [r("user", "Hm"), r("agent", "Done")] }), ["erase all"]);
  assert.deepEqual(seen({ replies: [], status: "resolved" }), ["erase all"]);
  assert.deepEqual(seen({ replies: [] }, false, true), [], "the archive is only for reading");
  assert.deepEqual(seen({ by: "agent", changed: true, replies: [] }), []);
  const field = thread(c({ replies: [] }), T, false, false, 0);
  assert.match(field, /<textarea aria-label="Edit">/);
  assert.doesNotMatch(field, /<footer>/);
});

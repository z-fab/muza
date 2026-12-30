import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { approve } from "../lib/actions.mjs";
import { load } from "../lib/project.mjs";
import { serve } from "../lib/server.mjs";
import { at, json, project, put, read, readJson } from "./helpers.mjs";

const root = (repo) => path.join(repo, ".muza");
const situation = (repo, target) => load(root(repo)).items.find((i) => i.target === target)?.situation;
const problems = async (repo) => { const { data } = await json(repo, "check"); return [...data.errors, ...data.warnings].filter((p) => p.code !== "one_width"); };
const link = (repo, file, tag) => put(repo, file, read(repo, file).replace("</head>", `${tag}</head>`));
const move = (repo, from, to) => fs.renameSync(at(repo, from), at(repo, to));
const ok = (repo, ...targets) => targets.forEach((t) => approve(root(repo), t, { said: "ok" }));
async function withShared(t) {
  const repo = await project(t);
  put(repo, "boards/shared/look.css", "h1 { margin: 0 }");
  link(repo, "boards/home/desktop.html", '<link rel="stylesheet" href="../shared/look.css">');
  return repo;
}

test("a folder of shared files is neither a board nor a component, and its files are served", async (t) => {
  const repo = await withShared(t);
  put(repo, "system/Fonts/ui.woff2", "font");
  put(repo, "system/button/style.css", `${read(repo, "system/button/style.css")}\n@font-face { font-family: UI; src: url("../Fonts/ui.woff2"); }`);
  assert.deepEqual(await problems(repo), []);
  const server = await serve(root(repo));
  t.after(() => server.close());
  const data = await (await fetch(`${server.url}project`)).json();
  assert.ok(!data.boards.some((b) => /shared|fonts/i.test(b.id)));
  assert.equal((await fetch(new URL(`${data.files}system/Fonts/ui.woff2`, server.url))).headers.get("content-type"), "font/woff2");
});
test("a shared file that nothing uses is pointed out", async (t) => {
  const repo = await withShared(t);
  put(repo, "boards/shared/old.js", "1");
  assert.deepEqual((await problems(repo)).map((p) => [p.code, /old\.js/.test(p.message)]), [["unused_file", true]]);
});
for (const [name, file, code] of [
  ["a board without board.json", "boards/lost/desktop.html", "bad_board"],
  ["a board with a page deep inside", "boards/lost/pages/a.html", "bad_board"],
  ["a board that only has comments", "boards/lost/comments.json", "bad_board"],
  ["a component without item.json", "system/lost/index.html", "bad_component"],
]) {
  test(`${name} is still an error`, async (t) => {
    const repo = await project(t);
    put(repo, file, file.endsWith("json") ? { comments: [] } : "<!doctype html><title>x</title><p data-mk=\"p\">x</p>");
    assert.ok((await problems(repo)).some((p) => p.code === code));
  });
}
test("a shared file that changes marks only the approved screens that use it", async (t) => {
  const repo = await withShared(t);
  ok(repo, "home/desktop", "home/mobile");
  assert.deepEqual(Object.keys(readJson(repo, "approvals.json")["home/desktop"].uses), ["boards/shared/look.css"]);
  put(repo, "boards/shared/look.css", "h1 { margin: 9px }");
  assert.deepEqual([situation(repo, "home/desktop"), situation(repo, "home/mobile")], ["changed", "approved"]);
  const [p] = (await problems(repo)).filter((x) => x.code === "changed_after_approval");
  assert.match(p.message, /it uses boards\/shared\/look\.css, which changed/);
  ok(repo, "home/desktop");
  assert.equal(situation(repo, "home/desktop"), "approved");
});
test("a loose file of boards/ counts too, and the components and tokens do not", async (t) => {
  const repo = await project(t);
  put(repo, "boards/look.css", "h1 { margin: 0 }");
  link(repo, "boards/home/desktop.html", '<link rel="stylesheet" href="../look.css">');
  ok(repo, "home/desktop");
  put(repo, "system/button/style.css", `${read(repo, "system/button/style.css")}\n.x { margin: 0 }`);
  put(repo, "system/tokens.css", `${read(repo, "system/tokens.css")}\n/* x */`);
  assert.equal(situation(repo, "home/desktop"), "approved");
  put(repo, "boards/look.css", "h1 { margin: 1px }");
  assert.equal(situation(repo, "home/desktop"), "changed");
});
test("an approval from before still holds, and is protected after the next one", async (t) => {
  const repo = await withShared(t);
  ok(repo, "home/desktop");
  const old = readJson(repo, "approvals.json");
  delete old["home/desktop"].uses;
  put(repo, "approvals.json", old);
  put(repo, "boards/shared/look.css", "h1 { margin: 9px }");
  assert.equal(situation(repo, "home/desktop"), "approved");
  ok(repo, "home/desktop");
  put(repo, "boards/shared/look.css", "h1 { margin: 0 }");
  assert.equal(situation(repo, "home/desktop"), "changed");
});
test("a board with another name keeps its approvals, and the next approval records it", async (t) => {
  const repo = await withShared(t);
  ok(repo, "home/desktop");
  move(repo, "boards/home", "boards/start");
  assert.equal(situation(repo, "start/desktop"), "approved");
  assert.equal(situation(repo, "start/mobile"), "draft");
  assert.deepEqual(await problems(repo), []);
  ok(repo, "start/mobile");
  assert.deepEqual(Object.keys(readJson(repo, "approvals.json")).sort(), ["start/desktop", "start/mobile"]);
});
test("a component with another name keeps its approval", async (t) => {
  const repo = await project(t);
  ok(repo, "system/button");
  move(repo, "system/button", "system/action");
  assert.equal(situation(repo, "system/action"), "approved");
});
test("a renamed board that also changed, or that has a twin, is a draft", async (t) => {
  const repo = await project(t);
  ok(repo, "home/desktop", "home/mobile");
  fs.cpSync(at(repo, "boards/home"), at(repo, "boards/twin"), { recursive: true });
  assert.equal(situation(repo, "twin/desktop"), "draft", "the approved one is still there");
  move(repo, "boards/home", "boards/start");
  assert.deepEqual([situation(repo, "twin/desktop"), situation(repo, "start/desktop")], ["draft", "draft"]);
  fs.rmSync(at(repo, "boards/twin"), { recursive: true });
  put(repo, "boards/start/desktop.html", `${read(repo, "boards/start/desktop.html")}<!-- new -->`);
  assert.deepEqual([situation(repo, "start/desktop"), situation(repo, "start/mobile")], ["draft", "approved"]);
  assert.ok((await problems(repo)).some((p) => p.code === "approval_of_nothing" && p.target === "home/desktop"));
});
test("a file of system/ that is of no component marks the screens and the components that use it", async (t) => {
  const repo = await project(t);
  put(repo, "system/fonts/ui.woff2", "one");
  put(repo, "system/base.css", "h1 { margin: 0 }");
  put(repo, "system/button/style.css", `${read(repo, "system/button/style.css")}\n@font-face { font-family: UI; src: url("../fonts/ui.woff2"); }`);
  link(repo, "boards/home/mobile.html", '<link rel="stylesheet" href="../../system/base.css">');
  ok(repo, "system/button", "home/mobile");
  put(repo, "system/fonts/ui.woff2", "two");
  assert.equal(situation(repo, "system/button"), "changed");
  put(repo, "system/fonts/ui.woff2", "one");
  assert.deepEqual([situation(repo, "system/button"), situation(repo, "home/mobile")], ["approved", "approved"]);
  put(repo, "system/base.css", "h1 { margin: 1px }");
  assert.equal(situation(repo, "home/mobile"), "changed");
  assert.ok((await problems(repo)).some((p) => p.target === "home/mobile" && /it uses system\/base\.css, which changed/.test(p.message)));
});
test("an approval of 0.8.0 still holds, and covers the files of boards/", async (t) => {
  const repo = await withShared(t);
  put(repo, "system/base.css", "h1 { margin: 0 }");
  link(repo, "boards/home/desktop.html", '<link rel="stylesheet" href="../../system/base.css">');
  ok(repo, "home/desktop");
  const old = readJson(repo, "approvals.json");
  const { uses, ...rest } = old["home/desktop"];
  put(repo, "approvals.json", { ...old, "home/desktop": { ...rest, shared: { "boards/shared/look.css": uses["boards/shared/look.css"] } } });
  put(repo, "system/base.css", "h1 { margin: 1px }");
  assert.equal(situation(repo, "home/desktop"), "approved");
  put(repo, "boards/shared/look.css", "h1 { margin: 1px }");
  assert.equal(situation(repo, "home/desktop"), "changed");
});
test("a screen approved with no shared file that starts to use one is changed", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/extra.js", 'fetch("../data/list.svg")');
  link(repo, "boards/home/desktop.html", '<script src="extra.js"></script>');
  ok(repo, "home/desktop");
  assert.deepEqual(readJson(repo, "approvals.json")["home/desktop"].uses, {});
  put(repo, "boards/data/list.svg", "<svg></svg>");
  assert.equal(situation(repo, "home/desktop"), "changed");
});

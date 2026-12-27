import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { at, project, readJson } from "./helpers.mjs";
import { locked, writeFile } from "../lib/store.mjs";

const actions = new URL("../lib/actions.mjs", import.meta.url).href;

test("comments written by many processes at once are all kept", async (t) => {
  const repo = await project(t);
  const code = `import { addComment } from ${JSON.stringify(actions)};
    for (let i = 0; i < 5; i++) addComment(${JSON.stringify(path.join(repo, ".muza"))}, { target: "home/desktop", anchor: "cta", at: [0, 0], text: process.argv[1] + i });`;
  await Promise.all(Array.from({ length: 8 }, (_, n) => promisify(execFile)(process.execPath, ["--input-type=module", "-e", code, `p${n}-`])));
  const { comments } = readJson(repo, "boards/home/comments.json");
  assert.equal(new Set(comments.map((c) => c.text)).size, 40);
  assert.equal(new Set(comments.map((c) => c.id)).size, 40);
});
test("a lock left by a dead process does not stop anyone", async (t) => {
  const repo = await project(t);
  const dead = spawnSync(process.execPath, ["-e", ""]).pid;
  fs.mkdirSync(at(repo, ".cache"), { recursive: true });
  fs.writeFileSync(at(repo, ".cache/write.lock"), JSON.stringify({ pid: dead, mark: "0123456789abcdef" }));
  assert.equal(locked(path.join(repo, ".muza"), () => 7), 7);
});
test("a lock in use is respected", async (t) => {
  const root = path.join(await project(t), ".muza");
  locked(root, () => assert.throws(() => locked(root, () => 0, { wait: 50 }), /busy/i));
});
test("the lock is released when the work fails", async (t) => {
  const root = path.join(await project(t), ".muza");
  assert.throws(() => locked(root, () => { throw new Error("x"); }), /x/);
  assert.equal(locked(root, () => 1, { wait: 50 }), 1);
});
test("nothing is written through a link that leaves .muza", async (t) => {
  const repo = await project(t);
  fs.mkdirSync(path.join(repo, "out"));
  fs.symlinkSync(path.join(repo, "out"), at(repo, "boards/link"));
  assert.throws(() => writeFile(path.join(repo, ".muza"), at(repo, "boards/link/a.json"), "{}"), /outside/i);
  assert.deepEqual(fs.readdirSync(path.join(repo, "out")), []);
});

test("comments are numbered inside what the canvas shows: a board, a proposal or one item of the Design System", async (t) => {
  const { addComment } = await import(actions);
  const { load } = await import(new URL("../lib/project.mjs", import.meta.url).href);
  const repo = await project(t);
  const root = path.join(repo, ".muza");
  for (const [id, more] of [["one", {}], ["two", {}], ["two-b", { alternativeOf: "two" }]]) {
    fs.mkdirSync(at(repo, `system/${id}`), { recursive: true });
    fs.writeFileSync(at(repo, `system/${id}/item.json`), JSON.stringify({ name: id, ...more }));
    fs.writeFileSync(at(repo, `system/${id}/index.html`), "<!doctype html><title>x</title><p>x</p>");
  }
  const say = (target) => addComment(root, { target, anchor: "", at: [0, 0], text: target });
  ["system/one", "system/two", "system/two-b", "home/desktop", "home/desktop"].forEach(say);
  const numbers = load(root).comments.map((c) => `${c.target} ${c.n}`).sort();
  assert.deepEqual(numbers, ["home/desktop 1", "home/desktop 2", "system/one 1", "system/two 1", "system/two-b 1"], "an alternative is in its proposal");
});

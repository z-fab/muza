// What a repository from a stranger, a damaged file or an interruption must not be able to do.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { addComment, approve } from "../lib/actions.mjs";
import { open } from "../lib/open.mjs";
import { load, seen } from "../lib/project.mjs";
import { serve } from "../lib/server.mjs";
import { locked } from "../lib/store.mjs";
import { at, json, page, project, put, read, readJson, run } from "./helpers.mjs";

const rootOf = (repo) => path.join(repo, ".makete");
const shown = (repo, target) => seen(load(rootOf(repo)).items.find((i) => i.target === target));
const codes = async (repo) => (await json(repo, "check")).data.errors.map((e) => e.code);
async function alternative(t) {
  const repo = await project(t);
  const board = readJson(repo, "boards/home/board.json");
  board.screens.push({ id: "desktop-b", name: "Other", width: 1280, alternativeOf: "desktop" });
  put(repo, "boards/home/board.json", board);
  put(repo, "boards/home/desktop-b.html", page('<h1 data-mk="title">Other</h1>'));
  return repo;
}

test("a .makete that is a link to another project is refused by every command", async (t) => {
  const victim = await project(t);
  const repo = await project(t);
  fs.rmSync(rootOf(repo), { recursive: true });
  fs.symlinkSync(rootOf(victim), rootOf(repo));
  for (const command of [["status"], ["check"], ["approve", "home/desktop", "--user-said", "ok"]]) assert.notEqual((await run(repo, ...command)).code, 0, command[0]);
  assert.equal(fs.existsSync(at(victim, "approvals.json")), false);
});
test("a screen cannot use the records of .makete", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title">Hi</h1><img src="../../config.json">'));
  assert.ok((await codes(repo)).includes("outside"));
});
test("a lock with a strange mark never becomes a path", async (t) => {
  const repo = await project(t);
  const dead = spawnSync(process.execPath, ["-e", ""]).pid;
  fs.mkdirSync(at(repo, ".cache/write.lock.dead-x"), { recursive: true });
  fs.writeFileSync(at(repo, ".cache/write.lock"), JSON.stringify({ pid: dead, mark: "x/../../../victim" }));
  fs.writeFileSync(path.join(repo, "other"), "");
  assert.throws(() => locked(rootOf(repo), () => 0, { wait: 50 }), /busy/i);
  assert.ok(fs.existsSync(at(repo, ".cache/write.lock")));
});
test("a component can only be the alternative of an official component", async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens/x.txt", "");
  put(repo, "system/evil/item.json", { name: "Evil", alternativeOf: "tokens" });
  put(repo, "system/evil/index.html", "<p data-mk='p'>x</p>");
  assert.throws(() => approve(rootOf(repo), "system/evil", { said: "ok" }), /cannot|problem|check/i);
  assert.ok(fs.existsSync(at(repo, "system/button/index.html")));
  fs.rmSync(at(repo, "system/tokens"), { recursive: true });
  put(repo, "system/button-b/item.json", { name: "B", alternativeOf: "button" });
  put(repo, "system/button-b/index.html", "<p data-mk='p'>x</p>");
  put(repo, "system/evil/item.json", { name: "Evil", alternativeOf: "button-b" });
  assert.ok((await json(repo, "check")).data.errors.some((e) => e.target === "system/evil"));
});
test("two names of one file are one file", async (t) => {
  const repo = await alternative(t);
  // The same physical file under another name, as Desktop.html and desktop.html are in many disks.
  fs.rmSync(at(repo, "boards/home/desktop-b.html"));
  fs.linkSync(at(repo, "boards/home/desktop.html"), at(repo, "boards/home/desktop-b.html"));
  const before = read(repo, "boards/home/desktop.html");
  await run(repo, "approve", "home/desktop-b", "--user-said", "ok");
  const screen = readJson(repo, "boards/home/board.json").screens.find((s) => s.id === "desktop");
  assert.equal(read(repo, `boards/home/${screen.file || "desktop.html"}`), before);
  assert.equal((await run(repo, "check")).code, 0);
});
test("an interruption after the comments moved loses no conversation", async (t) => {
  const repo = await alternative(t);
  addComment(rootOf(repo), { target: "home/desktop-b", anchor: "title", at: [0, 0], text: "keep me" });
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => { if (String(to).endsWith("board.json")) throw new Error("power cut"); return rename(from, to); };
  try {
    assert.throws(() => approve(rootOf(repo), "home/desktop-b", { said: "ok" }), /power cut/);
  } finally {
    fs.renameSync = rename;
  }
  const { items, comments } = load(rootOf(repo));
  assert.ok(items.some((i) => i.target === comments[0].target));
});
test("the official component is never missing, also when the change of place fails", async (t) => {
  const repo = await project(t);
  put(repo, "system/button-b/item.json", { name: "B", alternativeOf: "button" });
  put(repo, "system/button-b/index.html", "<p data-mk='p'>new</p>");
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => { if (String(from).endsWith("button-b")) throw new Error("no"); return rename(from, to); };
  try {
    assert.throws(() => approve(rootOf(repo), "system/button-b", { said: "ok" }), /no/);
  } finally {
    fs.renameSync = rename;
  }
  assert.ok(fs.existsSync(at(repo, "system/button/index.html")));
});
test("a damaged approvals.json stops the approval and stays as it is", async (t) => {
  const repo = await project(t);
  put(repo, "approvals.json", '{"home/mobile": {"hash"');
  assert.throws(() => approve(rootOf(repo), "home/desktop", { said: "ok" }), /approvals/);
  assert.equal(read(repo, "approvals.json"), '{"home/mobile": {"hash"');
});
test("an approval without who and when is not an approval", async (t) => {
  const repo = await project(t);
  put(repo, "approvals.json", { "home/desktop": { hash: load(rootOf(repo)).items.find((i) => i.target === "home/desktop").hash } });
  assert.ok((await codes(repo)).includes("bad_approval"));
  assert.equal(load(rootOf(repo)).items.find((i) => i.target === "home/desktop").situation, "draft");
});
test("what was seen of an alternative includes what it replaces", async (t) => {
  const repo = await alternative(t);
  const before = shown(repo, "home/desktop-b");
  const board = readJson(repo, "boards/home/board.json");
  board.screens[2].alternativeOf = "mobile";
  put(repo, "boards/home/board.json", board);
  assert.notEqual(shown(repo, "home/desktop-b"), before);
  board.screens[2].alternativeOf = "desktop";
  put(repo, "boards/home/board.json", board);
  assert.equal(shown(repo, "home/desktop-b"), before);
  put(repo, "boards/home/desktop.html", page("<h1 data-mk='title'>changed</h1>"));
  assert.notEqual(shown(repo, "home/desktop-b"), before);
});
test("modules and pictures named in a script belong to what was seen", async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/a.js", 'import { b } from "./b.js"; import("./c.mjs");\n// import "./gone.js"');
  put(repo, "boards/home/b.js", "export const b = 1;");
  put(repo, "boards/home/c.mjs", 'new Image().src = "pic.svg"; const no = "not-there.svg";');
  put(repo, "boards/home/pic.svg", "<svg/>");
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title">Hi</h1><script type="module" src="a.js"></script>'));
  assert.equal((await run(repo, "check")).code, 0);
  for (const file of ["b.js", "c.mjs", "pic.svg"]) {
    const before = shown(repo, "home/mobile");
    fs.appendFileSync(at(repo, `boards/home/${file}`), "\n");
    assert.notEqual(shown(repo, "home/mobile"), before, file);
  }
});
test("the address of the canvas in the cache is used only when it is of this project", async (t) => {
  const repo = await project(t);
  const stranger = http.createServer((_, res) => res.end("{}"));
  await new Promise((r) => stranger.listen(0, "127.0.0.1", r));
  t.after(() => stranger.close());
  const other = await serve(rootOf(await project(t)));
  t.after(() => other.close());
  const quit = [];
  for (const url of [`http://127.0.0.1:${stranger.address().port}/abc/`, other.url]) {
    put(repo, ".cache/server.json", { url });
    const { url: got, reused, close } = await open(rootOf(repo), { browser: false });
    quit.push(close);
    assert.equal(reused, false);
    assert.notEqual(got, url);
  }
  for (const close of quit) await close();
});
test("a request that is too long is cut", async (t) => {
  const server = await serve(rootOf(await project(t)));
  t.after(() => server.close());
  const { hostname, port, pathname, origin } = new URL(server.url);
  const sent = await new Promise((resolve) => {
    let n = 0;
    const req = http.request({ hostname, port, path: `${pathname}comment`, method: "POST", headers: { origin, "content-type": "application/json" } });
    const more = () => { if (n >= 3e7) return resolve(n); n += 65536; return req.write(Buffer.alloc(65536), () => setImmediate(more)); };
    req.on("error", () => resolve(n)).on("close", () => resolve(n));
    more();
  });
  assert.ok(sent < 2e7, `${sent} bytes accepted`);
});
test("a very large file is an error, not a wait", async (t) => {
  const repo = await project(t);
  fs.closeSync(fs.openSync(at(repo, "boards/home/big.png"), "w"));
  fs.truncateSync(at(repo, "boards/home/big.png"), 60 * 1024 * 1024);
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title">Hi</h1><img src="big.png">'));
  assert.ok((await codes(repo)).includes("too_big"));
});
for (const place of [".makete", "."]) test(`a git configuration hidden in ${place} runs nothing`, async (t) => {
  const outer = await alternative(t);
  // The project is a subfolder of the repository, so "." is not where the real .git is.
  const repo = path.join(outer, "app");
  fs.mkdirSync(repo);
  fs.renameSync(rootOf(outer), rootOf(repo));
  const ran = path.join(outer, "ran");
  const hook = path.join(outer, "hook.sh");
  fs.writeFileSync(hook, `#!/bin/sh\ntouch "${ran}"\n`, { mode: 0o755 });
  const bare = path.join(repo, place);
  for (const dir of ["objects", "refs"]) fs.mkdirSync(path.join(bare, dir));
  fs.writeFileSync(path.join(bare, "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(bare, "config"), `[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tworktree = ${bare}\n\tfsmonitor = ${hook}\n`);
  const { data } = await json(repo, "approve", "home/desktop-b", "--user-said", "ok");
  assert.equal(fs.existsSync(ran), false);
  assert.ok(data.kept);
});

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { serve } from "../lib/server.mjs";
import { emptyRepo, json } from "./helpers.mjs";

const PLUGIN = fileURLToPath(new URL("../../", import.meta.url));
const copy = (t) => {
  const repo = emptyRepo(t);
  fs.cpSync(path.join(PLUGIN, "example/.makete"), path.join(repo, ".makete"), { recursive: true, filter: (f) => path.basename(f) !== ".cache" });
  return repo;
};

test("the example passes check, with something in each situation", async (t) => {
  const repo = copy(t);
  const { data } = await json(repo, "check");
  assert.deepEqual([data.errors, data.warnings], [[], []]);
  const status = (await json(repo, "status")).data;
  const of = (target) => status.items.find((i) => i.target === target);
  assert.equal(of("home/desktop").situation, "approved");
  assert.equal(of("home/desktop").audit.conforms, false);
  assert.equal(of("home/desktop-b").alternativeOf, "desktop");
  assert.equal(of("system/seats").situation, "draft");
  assert.deepEqual([...new Set(status.comments.map((c) => c.waitsFor))].sort(), ["agent", "user"]);
});
test("every screen of the example is served with what it uses", async (t) => {
  const repo = copy(t);
  const server = await serve(path.join(repo, ".makete"));
  t.after(() => server.close());
  const data = await (await fetch(`${server.url}project`)).json();
  const { origin } = new URL(server.url);
  for (const f of data.boards.flatMap((b) => b.frames)) {
    const at = new URL(f.src, origin);
    const html = await (await fetch(at)).text();
    for (const [, link] of html.matchAll(/(?:<link[^>]*href|<script[^>]*src)="([^"]+)"/g)) assert.equal((await fetch(new URL(link, at))).status, 200, `${f.target}: ${link}`);
  }
});
test("the skill and the README only name commands and files that exist", async () => {
  const { COMMANDS } = await import("../lib/cli.mjs");
  for (const file of ["README.md", "skills/makete/SKILL.md", "references/format.md"]) {
    const text = fs.readFileSync(path.join(PLUGIN, file), "utf8");
    for (const [, name] of text.matchAll(/`makete ([a-z]+)/g)) assert.ok(COMMANDS[name], `${file}: ${name}`);
    for (const [, link] of text.matchAll(/(?:\]\(|src(?:set)?=")(?!https?:)([^)"#]+)/g)) assert.ok(fs.existsSync(path.resolve(PLUGIN, path.dirname(file), link)), `${file}: ${link}`);
  }
});

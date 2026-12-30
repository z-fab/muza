// A project that grows: what the canvas asks for has to grow with it, and not faster.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { check } from "../lib/check.mjs";
import { together } from "../lib/memo.mjs";
import { running } from "../lib/open.mjs";
import { load } from "../lib/project.mjs";
import { forPage, serve } from "../lib/server.mjs";
import { findRoot } from "../lib/store.mjs";
import { at, emptyRepo, page, project, put, run, TOKENS } from "./helpers.mjs";

// One board where every screen has notes and loads the same script, as the sizes of a screen do.
async function large(t, screens) {
  const repo = emptyRepo(t);
  await run(repo, "init");
  put(repo, "system/tokens.css", TOKENS);
  put(repo, "system/button/item.json", { name: "Button" });
  put(repo, "system/button/index.html", '<link rel="stylesheet" href="../tokens.css"><button data-mk="button">Go</button>');
  put(repo, "system/button/style.css", ".b { color: var(--action); }");
  put(repo, "boards/shared/app.js", `document.body.dataset.mk = "part";\n${"// a long script\nlet a = 1;\n".repeat(400)}`);
  put(repo, "boards/home/board.json", { name: "Home", screens: Array.from({ length: screens }, (_, n) => ({ id: `s${n}`, name: `S${n}`, width: 390, notes: [{ anchor: `made-${n}`, title: `Note ${n}`, trigger: "Click", effect: "Moves" }] })) });
  for (let n = 0; n < screens; n += 1) put(repo, `boards/home/s${n}.html`, page(`<h1 data-mk="title">${n}</h1>`, '<link rel="stylesheet" href="../../system/button/style.css"><script src="../shared/app.js"></script>'));
  const old = Date.now() / 1000 - 3600;
  for (const f of fs.readdirSync(at(repo, ""), { recursive: true })) fs.utimesSync(at(repo, f), old, old);
  await new Promise((resolve) => { setTimeout(resolve, 2600); }); // The time of the change of a file cannot be set: the memo has to trust them.
  return findRoot(repo);
}

test("twice the screens is about twice the work", async (t) => {
  const roots = await Promise.all([large(t, 40), large(t, 80)]);
  const read = (root) => together(() => forPage(load(root), "/v/x/"));
  const [few, many] = roots.map((root) => {
    read(root);
    let disk = 0;
    let searches = 0;
    const spies = ["statSync", "realpathSync", "readFileSync"].map((name) => {
      const real = fs[name];
      return t.mock.method(fs, name, Object.assign((...args) => { disk += 1; return real(...args); }, real));
    });
    const { includes } = String.prototype;
    spies.push(t.mock.method(String.prototype, "includes", function count(...args) {
      if (this.length > 5000) searches += 1;
      return includes.apply(this, args);
    }));
    const data = read(root);
    for (const s of spies) s.mock.restore();
    return { disk, searches, notes: data.notes.length };
  });
  assert.deepEqual([few.notes, many.notes], [40, 80]);
  assert.ok(many.disk <= few.disk * 2.2, `the disk: ${few.disk} and ${many.disk}`);
  assert.ok(many.disk <= 80 * 6, `each file is asked for a few times, and not once by each screen that loads it: ${many.disk}`);
  assert.ok(many.searches <= 4, `the names of a script that did not change are already known: ${many.searches}`);
  assert.deepEqual(check(roots[1]).errors, []);
});

const ask = (url, headers = {}) => new Promise((resolve, reject) => {
  http.get(url, { headers }, (res) => {
    let body = "";
    res.setEncoding("utf8").on("data", (d) => (body += d)).on("end", () => resolve({ status: res.statusCode, etag: res.headers.etag, body }));
  }).on("error", reject);
});
test("the same project is not sent twice, and a change in the disk always is", async (t) => {
  const repo = await project(t);
  const server = await serve(findRoot(repo));
  t.after(() => server.close());
  const first = await ask(`${server.url}project`);
  const again = await ask(`${server.url}project`, { "if-none-match": first.etag });
  assert.deepEqual([first.status, again.status, again.body], [200, 304, ""]);
  // The same size, right after: nothing is taken from memory.
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title" style="margin: var(--space)">Ho</h1>'));
  const changed = await ask(`${server.url}project`, { "if-none-match": first.etag });
  assert.equal(changed.status, 200);
  const seen = (r) => JSON.parse(r.body).boards.find((b) => b.id === "home").frames.map((f) => f.seen);
  assert.equal(seen(first)[0], seen(changed)[0]);
  assert.notEqual(seen(first)[1], seen(changed)[1]);
});

test("an open canvas is found even when its project takes long to read", async (t) => {
  const repo = await project(t);
  const root = findRoot(repo);
  const answers = (slow) => new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === "/who" && !slow) return res.end(JSON.stringify({ root: path.resolve(root), edition: "new" }));
      if (req.url === "/project") return setTimeout(() => res.end(JSON.stringify({ root: path.resolve(root), edition: "old" })), 1800);
      res.statusCode = 404;
      return res.end();
    }).listen(0, "127.0.0.1", () => resolve(server));
  });
  for (const [slow, edition] of [[false, "new"], [true, "old"]]) {
    const server = await answers(slow);
    const url = `http://127.0.0.1:${server.address().port}/`;
    put(repo, ".cache/server.json", { url, pid: 1 });
    assert.deepEqual(await running(root), { url, edition });
    await new Promise((resolve) => { server.close(resolve); });
  }
});

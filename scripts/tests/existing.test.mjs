import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { findBrowser } from "../lib/browser.mjs";
import { emptyRepo, json, project, read, run, TOKENS } from "./helpers.mjs";

let skip = false;
try {
  findBrowser();
} catch {
  skip = "there is no browser in this computer";
}
const write = (repo, file, text = "x") => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), text);
};

test("init says where the interface is, and leaves the tokens for the values of the app", async (t) => {
  const repo = emptyRepo(t);
  write(repo, "apps/web/package.json", JSON.stringify({ dependencies: { react: "19" }, devDependencies: { tailwindcss: "4" } }));
  for (const f of ["a.tsx", "b.tsx", "c.css"]) write(repo, `apps/web/src/${f}`);
  write(repo, "server/templates/mail.html");
  const { data } = await json(repo, "init");
  assert.deepEqual(data.interface, { libraries: ["react", "tailwindcss"], folders: ["apps/web/src", "server/templates"] });
  assert.equal(read(repo, "system/tokens.css"), ":root {\n}\n");
  const r = await json(repo, "check");
  assert.deepEqual([r.data.errors, r.data.warnings], [[], []]);
});
test("init says it in words, once", async (t) => {
  const repo = emptyRepo(t);
  write(repo, "index.html");
  assert.match((await run(repo, "init")).out, /already has an interface, in \.\. So system\/tokens\.css is empty.*existing-app\.md/);
  assert.doesNotMatch((await run(repo, "init")).out, /interface/);
});
test("what is installed, built or hidden is not an interface", async (t) => {
  const repo = emptyRepo(t);
  for (const f of ["node_modules/x/a.css", "web/dist/index.html", ".cache/a.html", "src/main.py"]) write(repo, f);
  write(repo, "package.json", "{ broken");
  fs.symlinkSync(repo, path.join(repo, "loop"));
  const { data } = await json(repo, "init");
  assert.equal(data.interface, null);
  assert.match(read(repo, "system/tokens.css"), /Typography/);
});
test("init in a project that has .muza/ changes nothing", async (t) => {
  const repo = await project(t);
  write(repo, "index.html");
  assert.equal((await json(repo, "init")).data.interface, null);
  assert.equal(read(repo, "system/tokens.css"), TOKENS);
});

async function app(t) {
  const server = http.createServer((req, res) => {
    const html = (body, code = 200) => res.writeHead(code, { "content-type": "text/html" }).end(`<!doctype html><body style="margin:0">${body}`);
    if (req.url === "/orders") return html('<div id="list"></div><script>setTimeout(() => fetch("/late").then((r) => r.text()).then((h) => { list.style.height = h; }), 200)</script>');
    if (req.url === "/late") return setTimeout(() => res.end("3000px"), 700);
    if (req.url === "/private") return res.writeHead(302, { location: "/login" }).end();
    if (req.url === "/login") return html("Login");
    return html("Nothing", 404);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}
test("a picture of the app, in the width of the screen, with what arrives later", { skip }, async (t) => {
  const [repo, out, url] = [await project(t), emptyRepo(t), await app(t)];
  const take = async (...argv) => (await json(repo, "shot", ...argv, "--out", out)).data.shots[0];
  const [wide, narrow, closed, lost] = await Promise.all([take(`${url}/orders`), take(`${url}/orders`, "--width", "390"), take(`${url}/private`), take(`${url}/gone`)]);
  assert.deepEqual([wide.width, wide.height, wide.problems], [1280, 3000, []]);
  assert.deepEqual([narrow.width, narrow.height], [390, 3000]);
  assert.notEqual(wide.file, narrow.file);
  for (const s of [wide, narrow]) assert.equal(fs.readFileSync(s.file).readUInt32BE(16), s.width);
  assert.match(closed.problems.join(), /The app went to \/login/);
  assert.match(lost.problems.join(), /error 404/);
});
test("an address that does not answer has no picture, and says why", { skip }, async (t) => {
  const r = await json(await project(t), "shot", "http://127.0.0.1:1/");
  assert.equal(r.code, 1);
  assert.deepEqual([r.data.shots[0].file, /did not answer.*Is the app open/.test(r.data.shots[0].problems.join())], [null, true]);
});
test("refuses names of a screen in the app, and a wrong width", async (t) => {
  const repo = await project(t);
  assert.match((await run(repo, "shot", "http://localhost/", "--click", "menu")).err, /use a browser/);
  assert.match((await run(repo, "shot", "http://localhost/", "--width", "wide")).err, /number of pixels/);
  assert.match((await run(repo, "shot", "home", "--width", "5")).err, /number of pixels/);
  assert.match((await run(repo, "shot", "http://localhost/", "--scroll", "menu")).err, /use a browser/);
});

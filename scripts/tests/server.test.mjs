import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { findRoot } from "../lib/store.mjs";
import { portOf } from "../lib/open.mjs";
import { serve } from "../lib/server.mjs";
import { at, page, project, put, readJson, run, TOKENS } from "./helpers.mjs";

// http.request sends the path as it is; fetch would clean the "..".
const ask = (base, where, { method = "GET", headers = {}, body: sent } = {}) => new Promise((resolve, reject) => {
  const { hostname, port } = new URL(base);
  http.request({ hostname, port, path: where, method, headers }, (res) => {
    let body = "";
    res.setEncoding("utf8").on("data", (d) => (body += d)).on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
  }).on("error", reject).end(sent);
});
async function start(t) {
  const repo = await project(t);
  const server = await serve(findRoot(repo));
  t.after(() => server.close());
  const canvas = new URL(server.url).pathname;
  const state = async () => JSON.parse((await ask(server.url, `${canvas}project`)).body);
  const { files } = await state();
  const { origin } = new URL(server.url);
  const post = async (action, data, headers = {}) => {
    const res = await ask(server.url, canvas + action, { method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: typeof data === "string" ? data : JSON.stringify(data) });
    return { status: res.status, data: /json/.test(res.headers["content-type"]) ? JSON.parse(res.body) : res.body };
  };
  return { repo, server, canvas, files, state, post, origin, get: (where, options) => ask(server.url, where, options) };
}

test("listens only on 127.0.0.1 and gives the page at the root", async (t) => {
  const { server, canvas, get } = await start(t);
  assert.equal(new URL(server.url).hostname, "127.0.0.1");
  assert.equal(server.address, "127.0.0.1");
  const res = await get(canvas);
  assert.equal(res.status, 200);
  assert.match(res.headers["content-type"], /text\/html/);
  assert.match(res.headers["content-security-policy"], /default-src 'none'/);
  assert.match(res.headers["content-security-policy"], /frame-ancestors 'none'/);
});

test("the address has no key, the files of the screens have one, and another site gets nothing", async (t) => {
  const { canvas, files, get } = await start(t);
  assert.equal(canvas, "/");
  const wrong = "0".repeat(files.split("/")[2].length);
  for (const where of [`/v/${wrong}/system/tokens.css`, "/v/", "/v/x", `/${wrong}/`, "/boards/home/desktop.html", "/system/tokens.css", `${files}project`]) assert.equal((await get(where)).status, 404, where);
  for (const where of ["/", "/project"]) {
    const { status, headers } = await get(where);
    assert.equal(status, 200, where);
    assert.equal(headers["cross-origin-resource-policy"], "same-origin", where);
    assert.equal(headers["access-control-allow-origin"], undefined, where);
  }
});

test("a page that was open can show the screens after the canvas opens again", async (t) => {
  const { origin, get, files } = await start(t);
  const allowed = (await get("/")).headers["content-security-policy"].match(/frame-src (\S+);/)[1];
  assert.equal(allowed, `${origin}/v/`);
  assert.ok(!allowed.includes(files.split("/")[2]));
});

test("refuses another Host, a strange Origin and a method it does not know", async (t) => {
  const { canvas, files, origin, get } = await start(t);
  assert.equal((await get(canvas, { headers: { host: "evil.example" } })).status, 403);
  assert.equal((await get(`${canvas}project`, { headers: { host: `localhost:${new URL(origin).port}` } })).status, 403);
  assert.equal((await get(`${canvas}project`, { headers: { origin: "https://evil.example" } })).status, 403);
  assert.equal((await get(`${canvas}project`, { headers: { origin: "null" } })).status, 403, "a screen is a null origin");
  assert.equal((await get(`${files}system/tokens.css`, { headers: { origin: "https://evil.example" } })).status, 403);
  assert.equal((await get(`${files}system/tokens.css`, { headers: { origin: "null" } })).status, 200, "a screen loads its fonts and modules");
  assert.equal((await get(`${canvas}project`, { headers: { origin } })).status, 200);
  assert.equal((await get(`${canvas}project`, { method: "POST", headers: { origin } })).status, 405);
});

test("never leaves the boards and the Design System", async (t) => {
  const { repo, files, get } = await start(t);
  fs.writeFileSync(path.join(repo, "secret.html"), "secret");
  const away = fs.mkdtempSync(path.join(os.tmpdir(), "muza-away-"));
  t.after(() => fs.rmSync(away, { recursive: true, force: true }));
  fs.writeFileSync(path.join(away, "secret.html"), "secret");
  fs.symlinkSync(path.join(away, "secret.html"), at(repo, "boards/home/link.html"));
  fs.symlinkSync(away, at(repo, "boards/away"));
  put(repo, ".cache/old.html", "secret");
  put(repo, "boards/home/.hidden.html", "secret");
  put(repo, "boards/home/comments.json", { comments: [] });
  // A link that stays inside, but reaches what is not served.
  fs.symlinkSync(at(repo, ".cache/old.html"), at(repo, "boards/home/cached.html"));
  for (const where of ["../secret.html", "boards/../../secret.html", "%2e%2e/secret.html", "boards/%2e%2e/%2e%2e/secret.html", "boards%2f..%2f..%2fsecret.html", "..%5csecret.html", "boards/home/link.html", "boards/away/secret.html", "boards/home/cached.html",
    ".cache/old.html", "boards/home/.hidden.html", "boards/home/comments.json", "boards/home/board.json", "config.json", "approvals.json", "boards/home", "boards/home/", "boards/%00", "boards/%", "/etc/passwd", ""]) {
    const res = await get(files + where);
    assert.equal(res.status, 404, where);
    assert.doesNotMatch(res.body, /secret/);
  }
});

test("a screen comes isolated: sandbox, no network and the support script before its own", async (t) => {
  const { repo, files, origin, get } = await start(t);
  const res = await get(`${files}boards/home/desktop.html?h=800`);
  assert.equal(res.status, 200);
  const csp = res.headers["content-security-policy"];
  assert.match(csp, /(^|; )sandbox allow-scripts allow-forms(;|$)/);
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /form-action 'none'/);
  assert.ok(csp.includes(`frame-ancestors ${origin}`));
  assert.ok(!/https:|\*|allow-same-origin/.test(csp), csp);
  assert.equal(res.headers["referrer-policy"], "no-referrer");
  assert.equal(res.headers["cache-control"], "no-store");
  assert.ok(res.body.startsWith("<!doctype html><html><head><style>"), res.body.slice(0, 80));
  assert.ok(res.body.indexOf(".frame.js") < res.body.indexOf("tokens.css"));
  assert.equal((await get(`${files}.frame.js`)).status, 200);

  // Files that are not a full document, or that only look like one.
  put(repo, "boards/home/mobile.html", "<!-- <head> --><header>Hi</header>");
  const loose = (await get(`${files}boards/home/mobile.html`)).body;
  assert.ok(loose.startsWith("<!-- <head> --><style>") && loose.endsWith("<header>Hi</header>"), loose);
});

test("the height of the window stays the one of the screen while the frame grows", async (t) => {
  const { repo, files, get } = await start(t);
  put(repo, "boards/home/desktop.html", page('<style>.hero{min-height:100vh}@media (min-height:50vh){.x{height:calc(50dvh - 8px)}}</style><p style="height:10svh">100vh</p>'));
  const { body } = await get(`${files}boards/home/desktop.html?h=800`);
  assert.match(body, /:root\{--mk-vh:8px\}/);
  assert.match(body, /min-height:calc\(100 \* var\(--mk-vh, 1vh\)\)/);
  assert.match(body, /@media \(min-height:50vh\)\{\.x\{height:calc\(calc\(50 \* var\(--mk-vh, 1vh\)\) - 8px\)/);
  assert.match(body, /style="height:calc\(10 \* var\(--mk-vh, 1vh\)\)">100vh</);
  put(repo, "system/button/style.css", ".b{height:2.5vh;background:url(a-100vh.png)}");
  assert.equal((await get(`${files}system/button/style.css`)).body, ".b{height:calc(2.5 * var(--mk-vh, 1vh));background:url(a-100vh.png)}");
  // What comes in the address does not reach the page as it is.
  assert.doesNotMatch((await get(`${files}boards/home/desktop.html?h=1}</style><b>`)).body, /<b>/);
});

test("the data has the boards, the components and what is wrong with each one", async (t) => {
  const { repo, files, state, get } = await start(t);
  await run(repo, "approve", "home/desktop", "--user-said", "ok");
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop", width: 1280 }, { id: "mobile", name: "Mobile", width: 390, height: 844 }, { id: "desktop-b", name: "B", width: 1280, alternativeOf: "desktop" }] });
  put(repo, "boards/empty/board.json", { name: "Empty", screens: [] });
  put(repo, "boards/bad/board.json", "{");
  const data = await state();
  assert.equal(data.name, path.basename(repo));
  assert.equal(data.lang, "en");
  assert.deepEqual(data.boards.map((b) => [b.id, b.name, b.group, b.frames.length]), [["bad", "bad", "screens", 0], ["empty", "Empty", "screens", 0], ["home", "Home", "screens", 2], ["system/tokens", "Tokens", "foundations", 2], ["system/button", "Button", "components", 2], ["~home/desktop", "Home, Desktop", "proposals", 2]]);
  assert.equal(data.boards[0].problems.length, 1);
  const [desktop, mobile] = data.boards[2].frames;
  const b = frameOf(data, "~home/desktop", "home/desktop-b");
  assert.deepEqual([desktop.proposals, mobile.proposals], [["~home/desktop"], []]);
  assert.deepEqual([desktop.id, desktop.width, desktop.view, desktop.fixed, desktop.situation, desktop.problems], ["desktop", 1280, 800, false, "approved", []]);
  assert.deepEqual([mobile.view, mobile.fixed, mobile.situation], [844, true, "draft"]);
  assert.equal(b.alternativeOf, "desktop");
  assert.match(b.problems[0], /does not exist/, "the file of the alternative was not written yet");
  assert.equal(b.src, null);
  assert.ok(desktop.src.startsWith(files));
  assert.equal((await get(desktop.src)).status, 200);
});

test("only the screens that use a file get a new version when it changes", async (t) => {
  const { repo, state } = await start(t);
  const versions = async () => Object.fromEntries((await state()).boards.flatMap((b) => b.frames.map((f) => [`${b.id}/${f.id}`, f.version])));
  const before = await versions();
  put(repo, "system/button/style.css", ".b { color: var(--action); }");
  const after = await versions();
  assert.notEqual(after["home/desktop"], before["home/desktop"]);
  assert.equal(after["home/mobile"], before["home/mobile"]);
  put(repo, "system/tokens.css", TOKENS.replace("8px", "9px"));
  assert.notEqual((await versions())["home/mobile"], before["home/mobile"]);
});

test("tells the page when a file changes, and not when only the cache does", async (t) => {
  const { repo, server, canvas } = await start(t);
  let heard = "";
  const req = http.get(new URL(`${canvas}events`, server.url), (res) => res.setEncoding("utf8").on("data", (d) => (heard += d)));
  t.after(() => req.destroy());
  const until = async (done) => { for (let i = 0; i < 100 && !done(); i += 1) await new Promise((r) => setTimeout(r, 30)); };
  const count = () => heard.split("event: change").length - 1;
  await until(() => heard);
  await new Promise((r) => setTimeout(r, 300));
  const start0 = count();
  put(repo, ".cache/x", "x");
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(count(), start0);
  put(repo, "boards/home/mobile.html", page("<p>new</p>"));
  await until(() => count() > start0);
  assert.ok(count() > start0);
});

test("a broken .muza/ does not take the server down", async (t) => {
  const { repo, canvas, state, get } = await start(t);
  put(repo, "config.json", "{");
  assert.equal((await state()).lang, "en");
  fs.rmSync(at(repo, "system"), { recursive: true });
  fs.rmSync(at(repo, "boards"), { recursive: true });
  const { boards } = await state();
  assert.deepEqual(boards.map((b) => b.id), ["system/tokens"]);
  assert.match(boards[0].frames[0].problems[0], /does not exist/);
  assert.equal((await get(canvas)).status, 200);
});

test("open starts the server, and a second open finds the same one", async (t) => {
  const repo = await project(t);
  const cli = new URL("../muza.mjs", import.meta.url).pathname;
  const child = spawn(process.execPath, [cli, "open", "--no-browser", "--repo", repo]);
  t.after(() => child.kill());
  const line = await new Promise((resolve, reject) => {
    let out = "";
    child.stdout.setEncoding("utf8").on("data", (d) => { out += d; if (out.includes("\n")) resolve(out); });
    child.on("exit", () => reject(new Error("ended")));
  });
  const url = line.match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  assert.equal((await ask(url, new URL(url).pathname)).status, 200);
  assert.ok((await run(repo, "open", "--no-browser")).out.includes(url));
  assert.equal(fs.statSync(at(repo, ".cache/server.json")).mode & 0o077, 0, "the note is only for the user");
  child.kill();
  await new Promise((r) => child.on("exit", r));
  assert.equal(fs.existsSync(at(repo, ".cache/server.json")), false);
});

/* ---------- what the page writes ---------- */
const note = { target: "home/desktop", anchor: "cta", at: [0.25, 0.5], text: "Bigger" };
const frameOf = (data, board, id) => data.boards.find((b) => b.id === board).frames.find((f) => f.id === id);

test("a write needs the page itself: its origin, JSON and a small body", async (t) => {
  const { repo, canvas, files, origin, get, post } = await start(t);
  const json = { "content-type": "application/json" };
  const body = JSON.stringify(note);
  assert.equal((await get(`${canvas}comment`, { method: "POST", headers: json, body })).status, 403, "no origin");
  assert.equal((await post("comment", note, { origin: "null" })).status, 403, "a screen");
  assert.equal((await post("comment", note, { origin: "https://evil.example" })).status, 403);
  assert.equal((await post("comment", note, { "content-type": "text/plain" })).status, 415);
  assert.equal((await post("comment", { ...note, text: "x".repeat(200000) })).status, 413);
  assert.equal((await post("comment", "{")).status, 400);
  assert.equal((await post("comment", "null")).status, 400);
  assert.equal((await post("project", note)).status, 405);
  assert.equal((await post("constructor", note)).status, 405);
  assert.equal((await get(`${canvas}comment`, { headers: { origin } })).status, 404);
  assert.equal((await get(`${files}comment`, { method: "POST", headers: { ...json, origin }, body })).status, 405);
  assert.equal(fs.existsSync(at(repo, "boards/home/comments.json")), false);
});

test("the page comments, answers, resolves and reopens, and the data brings the conversation", async (t) => {
  const { state, post } = await start(t);
  const made = await post("comment", note);
  assert.equal(made.status, 200);
  const { id } = made.data.comment;
  await post("comment", { ...note, target: "system/button", anchor: "button" });
  assert.equal((await post("change", { id, reply: "Please", by: "agent" })).status, 200);
  const [first, second] = (await state()).comments;
  assert.deepEqual([first.id, first.n, first.board, first.frame, first.anchor, first.at, first.text, first.status, first.placed, first.waitsFor], [id, 1, "home", "desktop", "cta", [0.25, 0.5], "Bigger", "open", true, "agent"]);
  assert.equal(first.replies[0].by, "user", "what comes from the page is always the user");
  assert.deepEqual([second.board, second.frame], ["system/button", "button"]);
  await post("change", { id, resolve: true });
  assert.equal((await state()).comments[0].status, "resolved");
  await post("change", { id, reopen: true, reply: "Not yet" });
  assert.equal((await state()).comments[0].status, "open");
});

test("a wrong comment is refused with the reason, and nothing is written", async (t) => {
  const { repo, post } = await start(t);
  for (const bad of [{ text: " " }, { text: 3 }, { at: [1] }, { at: [2, 0] }, { anchor: {} }, { target: "home/nothing" }]) {
    const res = await post("comment", { ...note, ...bad });
    assert.equal(res.status, 400, JSON.stringify(bad));
    assert.ok(res.data.error);
  }
  assert.equal((await post("change", { id: "zzz", resolve: true })).status, 400);
  assert.equal((await post("change", { id: "zzz", reply: 4 })).status, 400);
  assert.equal(fs.existsSync(at(repo, "boards/home/comments.json")), false);
});

test("the page and the command write at the same time and no comment is lost", async (t) => {
  const { repo, state, post } = await start(t);
  const { id } = (await post("comment", note)).data.comment;
  const cli = new URL("../muza.mjs", import.meta.url).pathname;
  const answer = (n) => new Promise((resolve) => spawn(process.execPath, [cli, "comment", id, "--reply", `answer ${n}`, "--repo", repo]).on("exit", resolve));
  const all = await Promise.all([...Array(8).keys()].flatMap((n) => [answer(n), post("comment", { ...note, text: `note ${n}` }).then((r) => r.status)]));
  assert.deepEqual([...new Set(all)].sort(), [0, 200]);
  const { comments } = await state();
  assert.equal(comments.length, 9);
  assert.equal(comments[0].replies.length, 8);
  assert.deepEqual(comments.map((c) => c.n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("the page approves only what it showed", async (t) => {
  const { repo, state, post } = await start(t);
  const { seen } = frameOf(await state(), "home", "desktop");
  put(repo, "boards/home/desktop.html", page('<h1 data-mk="title">Other</h1>'));
  const late = await post("approve", { target: "home/desktop", seen });
  assert.equal(late.status, 409);
  assert.equal(frameOf(await state(), "home", "desktop").situation, "draft");
  assert.equal((await post("approve", { target: "home/desktop" })).status, 409, "what was seen is not optional");
  const now = frameOf(await state(), "home", "desktop");
  assert.equal((await post("approve", { target: "home/desktop", seen: now.seen })).status, 200);
  assert.equal(frameOf(await state(), "home", "desktop").situation, "approved");
  const record = JSON.parse(fs.readFileSync(at(repo, "approvals.json"), "utf8"))["home/desktop"];
  assert.equal(record.by, "page");
  assert.equal(record.said, undefined, "no words were said");
});

test("the page approves an alternative, which takes the place of the official screen", async (t) => {
  const { repo, state, post } = await start(t);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop", width: 1280 }, { id: "desktop-b", name: "B", width: 1280, alternativeOf: "desktop" }] });
  put(repo, "boards/home/desktop-b.html", page('<h1 data-mk="title">B</h1>'));
  const { seen } = frameOf(await state(), "~home/desktop", "home/desktop-b");
  const wish = { proposal: "~home/desktop", round: 0, option: 0 };
  assert.equal((await post("choose", { ...wish, seen: {} })).data.code, "stale");
  const res = await post("choose", { ...wish, seen: { "home/desktop-b": seen } });
  assert.deepEqual([res.status, res.data.approved[0].target, res.data.approved[0].replaced], [200, "home/desktop", "home/desktop-b"]);
  const { boards } = await state();
  assert.ok(!boards.some((b) => b.rounds), "nothing is left to decide");
  const { frames } = boards.find((b) => b.id === "home");
  assert.deepEqual(frames.map((f) => [f.id, f.situation]), [["desktop", "approved"]]);
});

test("the data tells what a screen uses, what an item reaches and where it was implemented", async (t) => {
  const { repo, state } = await start(t);
  put(repo, "system/button/item.json", { name: "Button", implemented: { path: "src/button.js", class: "btn" }, notes: [{ anchor: "button", title: "Hover", trigger: "Pointer over", effect: "Darker", duration: "120ms", curve: "ease-out" }] });
  let data = await state();
  assert.deepEqual(frameOf(data, "home", "desktop").uses, ["system/button"]);
  assert.deepEqual(frameOf(data, "home", "mobile").uses, []);
  const button = frameOf(data, "system/button", "button");
  assert.deepEqual(button.affects, ["home/desktop"]);
  assert.deepEqual(button.implemented, { path: "src/button.js", class: "btn" });
  assert.equal(data.notes[button.notes[0]].title, "Hover");
  assert.deepEqual(frameOf(data, "system/tokens", "tokens").affects, ["home/desktop", "home/mobile"]);
  put(repo, "system/tokens-b.css", TOKENS.replace("8px", "9px"));
  data = await state();
  assert.deepEqual(frameOf(data, "~system/tokens", "system/tokens-b").affects, ["home/mobile"]);
});

test("the user decides each difference of the audit they are looking at", async (t) => {
  const { repo, state, post } = await start(t);
  const audit = { screen: "desktop", at: "2027-01-01T10:00:00Z", app: "localhost:3000", differences: [{ anchor: "cta", title: "Color", expected: "blue", found: "green" }, { expected: "a", found: "b" }] };
  put(repo, "boards/home/audit.json", { audits: [audit] });
  const ask1 = { target: "home/desktop", at: audit.at, index: 1 };
  assert.equal((await post("decide", { ...ask1, decision: "app" })).status, 200);
  assert.deepEqual(frameOf(await state(), "home", "desktop").audit.differences.map((d) => d.decision), [undefined, "app"]);
  assert.equal((await post("decide", { ...ask1, decision: null })).status, 200);
  assert.equal(frameOf(await state(), "home", "desktop").audit.differences[1].decision, undefined);
  for (const bad of [{ decision: "maybe" }, { index: 2 }, { index: "0" }, { at: "2026-01-01T10:00:00Z" }, { target: "home/mobile" }]) assert.equal((await post("decide", { ...ask1, decision: "app", ...bad })).status, 400, JSON.stringify(bad));
});

test("the tokens become a page, in the groups of the file, and nothing in them becomes markup", async (t) => {
  const { repo, state, get } = await start(t);
  put(repo, "system/tokens.css", '/* All of it */\n:root {\n  /* Color */\n  --blue: #00f;\n  /* Text <b> */\n  --mark: "<script>bad()</script>";\n}\n@media (prefers-color-scheme: dark) { :root { --blue: #88f; } }');
  const frame = frameOf(await state(), "system/tokens", "tokens");
  const res = await get(frame.src);
  assert.equal(res.status, 200);
  assert.match(res.headers["content-security-policy"], /sandbox allow-scripts/);
  assert.match(res.body, /<h2>Color<\/h2>/);
  assert.doesNotMatch(res.body, /All of it|Text <b>|<script>bad/);
  assert.match(res.body, /data-mk="--blue"/);
  assert.match(res.body, /#88f/, "the value of the dark theme too");
  put(repo, "system/tokens-b.css", ":root { --blue: #00c; }");
  const b = await get(frameOf(await state(), "~system/tokens", "system/tokens-b").src);
  assert.match(b.body, /#00f/, "the value it had");
  assert.match(b.body, /--mark/, "the one that goes away");
  assert.equal((await get(frame.src.replace("of=tokens", "of=../config"))).status, 404);
});
test("a comment on a token has a place while the token exists", async (t) => {
  const { repo, state, post } = await start(t);
  assert.equal((await post("comment", { ...note, target: "system/tokens", anchor: "--blue" })).status, 200);
  assert.equal((await state()).comments[0].placed, true);
  put(repo, "system/tokens.css", ":root { --space: 8px; --action: red; }");
  assert.equal((await state()).comments[0].placed, false);
});

test("a decision about a difference that is in several screens holds for all of them", async (t) => {
  const { repo, post, state } = await start(t);
  const at = "2027-01-01T10:00:00Z";
  const color = { title: "Color", expected: "blue", found: "green" };
  put(repo, "boards/home/audit.json", { audits: [{ screen: "desktop", at, differences: [color, { title: "Space", expected: "8px", found: "4px" }] }, { screen: "mobile", at, differences: [{ title: "Space", expected: "16px", found: "4px" }, color] }] });
  const decisions = async () => { const s = await state(); return ["desktop", "mobile"].map((id) => frameOf(s, "home", id).audit.differences.map((d) => d.decision || null)); };
  assert.equal((await post("decide", { target: "home/mobile", at, index: 1, decision: "design" })).status, 200);
  assert.deepEqual(await decisions(), [["design", null], [null, "design"]]);
  assert.equal((await post("decide", { target: "home/desktop", at, index: 0, decision: null })).status, 200);
  assert.deepEqual(await decisions(), [[null, null], [null, null]]);
  assert.deepEqual(Object.keys(readJson(repo, "boards/home/audit.json").audits[0].differences[0]), ["title", "expected", "found"]); // What was worked out is not written.
});

test("a note of one size holds for the other sizes that have its element", async (t) => {
  const { repo, state } = await start(t);
  const note = (anchor, title) => ({ ...(anchor ? { anchor } : {}), title, trigger: "Click", effect: "It moves" });
  put(repo, "boards/home/board.json", { name: "Home", screens: [
    { id: "desktop", name: "Desktop", width: 1280, notes: [note("title", "Title"), note("cta", "Button"), note("", "Page")] },
    { id: "mobile", name: "Mobile", width: 390, notes: [note("title", "Title")] },
    { id: "tablet", name: "Tablet", width: 800, file: "desktop.html" },
    { id: "mobile-b", name: "Mobile B", width: 390, file: "mobile.html", alternativeOf: "mobile", notes: [note("title", "Only here")] },
  ] });
  const { boards, notes } = await state();
  assert.equal(notes.length, 5, "each note goes once");
  const frames = [...boards.find((b) => b.id === "home").frames, ...boards.find((b) => b.id === "~home/mobile").frames.filter((f) => !f.current)];
  const titles = Object.fromEntries(frames.map((f) => [f.id, f.notes.map((n) => notes[n].title)]));
  assert.deepEqual(titles, { desktop: ["Title", "Button", "Page"], mobile: ["Title"], tablet: ["Title", "Button", "Page"], "home/mobile-b": ["Only here", "Title"] });
});
test("a comment of the prototype takes its steps, and an old one without them is read", async (t) => {
  const { post, state } = await start(t);
  const steps = [{ kind: "click", name: "cta", label: "Go", times: 1 }];
  const body = { target: "home/desktop", anchor: "cta", at: [0, 0], text: "Here" };
  assert.equal((await post("comment", { ...body, steps })).status, 200);
  assert.equal((await post("comment", body)).status, 200);
  assert.notEqual((await post("comment", { ...body, steps: [{ kind: "click" }] })).status, 200);
  assert.deepEqual((await state()).comments.map((c) => c.steps), [steps, []]);
});

test("the boards come in the order of the sidebar: without a group, each group, the archive", async (t) => {
  const { repo, state } = await start(t);
  for (const id of ["a", "b", "c", "d"]) put(repo, `boards/${id}/board.json`, { name: id, screens: [] });
  const order = async () => (await state()).boards.filter((b) => b.group === "screens").map((b) => b.id + (b.archived ? " archived" : "")).join(", ");
  assert.equal(await order(), "a, b, c, d, home");
  put(repo, "config.json", { format: 1, groups: [{ name: "Two", boards: ["d", "a"] }, { name: "One", boards: ["b"] }], archive: ["home", "a"] });
  assert.equal(await order(), "c, d, b, home archived, a archived");
  assert.deepEqual((await state()).groups, [{ name: "Two", boards: ["d", "a"] }, { name: "One", boards: ["b"] }]);
});

test("the page writes nothing in a board of the archive", async (t) => {
  const { repo, state, post } = await start(t);
  const at = "2027-01-01T10:00:00Z";
  put(repo, "boards/home/audit.json", { audits: [{ screen: "desktop", at, differences: [{ expected: "a", found: "b" }] }] });
  const comment = { target: "home/desktop", anchor: "cta", at: [0.5, 0.5], text: "Bigger" };
  const { id } = (await post("comment", comment)).data.comment;
  const { seen } = (await state()).boards.find((b) => b.id === "home").frames[0];
  put(repo, "config.json", { format: 1, archive: ["home"] });
  for (const [action, body] of [["comment", comment], ["change", { id, reply: "x" }], ["change", { id, resolve: true }], ["approve", { target: "home/desktop", seen }], ["decide", { target: "home/desktop", at, index: 0, decision: "app" }]]) {
    const r = await post(action, body);
    assert.notEqual(r.status, 200, action);
    assert.match(r.data.error, /in the archive/, action);
  }
  assert.equal((await state()).comments[0].replies.length, 0);
});

// A copy of the plugin, to change its files while a canvas is open.
function copyOfMuza(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "muza-copy-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const part of ["app", "scripts/lib", "scripts/muza.mjs", ".claude-plugin"]) fs.cpSync(new URL(`../../${part}`, import.meta.url), path.join(dir, part), { recursive: true });
  return dir;
}
function openWith(t, dir, repo) {
  const child = spawn(process.execPath, [path.join(dir, "scripts/muza.mjs"), "open", "--no-browser", "--repo", repo]);
  const ended = new Promise((r) => child.on("exit", (code) => r(code)));
  t.after(() => child.kill());
  return new Promise((resolve, reject) => {
    let out = "";
    child.stdout.setEncoding("utf8").on("data", (d) => { out += d; if (out.split("\n").length > 2) resolve({ child, ended, out, url: out.split("\n")[0] }); });
    ended.then(() => reject(new Error(`ended: ${out}`)));
  });
}
const quit = (canvas) => (canvas.child.kill(), canvas.ended);
test("an update of the plugin does not reach a canvas that is open, and the next open takes its address", async (t) => {
  const repo = await project(t);
  const dir = copyOfMuza(t);
  const old = await openWith(t, dir, repo);
  const page = (url, file) => ask(url, new URL(file, url).pathname);
  const before = (await page(old.url, "app.mjs")).body;
  fs.writeFileSync(path.join(dir, "app/app.mjs"), "throw new Error('another edition');");
  assert.equal((await page(old.url, "app.mjs")).body, before);
  http.get(`${old.url}events`, (res) => res.resume().on("error", () => {})).on("error", () => {});
  const next = await openWith(t, dir, repo);
  assert.equal(next.url, old.url);
  assert.match(next.out, /took the place of the one of another version/);
  assert.equal(await old.ended, 0);
  assert.notEqual((await page(next.url, "app.mjs")).body, before);
  assert.equal(readJson(repo, ".cache/server.json").url, next.url, "the old one does not take the note of the new one away");
});
test("the address is the same each time, and each project has its own", async (t) => {
  const dir = copyOfMuza(t);
  const [repo, other] = [await project(t), await project(t)];
  const [first, theirs] = await Promise.all([openWith(t, dir, repo), openWith(t, dir, other)]);
  assert.notEqual(first.url, theirs.url);
  assert.equal(first.url, `http://127.0.0.1:${portOf(findRoot(repo))}/`);
  assert.match((await run(repo, "status")).out, new RegExp(`^Canvas: ${first.url}`));
  await quit(first);
  assert.match((await run(repo, "status")).out, /^The canvas is closed\. To open it: muza open/);
  assert.equal(JSON.parse((await run(repo, "status", "--json")).out).canvas, null);
  assert.equal((await openWith(t, dir, repo)).url, first.url);
});
test("with the port in use by another program, the canvas opens in another one, only that time", async (t) => {
  const dir = copyOfMuza(t);
  const repo = await project(t);
  const port = portOf(findRoot(repo));
  const program = http.createServer((_, res) => res.end("{}"));
  await new Promise((r) => { program.listen(port, "127.0.0.1", r); });
  t.after(() => program.close());
  const canvas = await openWith(t, dir, repo);
  assert.notEqual(new URL(canvas.url).port, String(port));
  assert.match(canvas.out, new RegExp(`Another program uses the port ${port}`));
  assert.ok((await run(repo, "open", "--no-browser")).out.startsWith(canvas.url), "it is found again");
  assert.match((await run(repo, "status")).out, new RegExp(`^Canvas: ${canvas.url}`));
  await quit(canvas);
  program.closeAllConnections();
  await new Promise((r) => { program.close(r); });
  assert.equal(new URL((await openWith(t, dir, repo)).url).port, String(port));
});
test("only the next canvas of the same project can ask this one to end", async (t) => {
  const dir = copyOfMuza(t);
  const repo = await project(t);
  const { url } = await openWith(t, dir, repo);
  const root = findRoot(repo);
  const { origin } = new URL(url);
  const send = async (headers, data) => (await ask(url, "/leave", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data) })).status;
  assert.equal(await send({}, { root }), 403);
  assert.equal(await send({ origin: "null" }, { root }), 403, "a screen");
  assert.equal(await send({ origin: "https://evil.example" }, { root }), 403);
  assert.equal(await send({ origin }, { root: "/another" }), 409);
  for (const other of ["http://127.0.0.1:1/", "http://example.com/"]) put(repo, ".cache/server.json", { url: other });
  assert.equal((await ask(url, "/")).status, 200);
});
test("an element that a script makes keeps the comment on the canvas", async (t) => {
  const { repo, state, post } = await start(t);
  put(repo, "boards/home/desktop.html", page('<script>document.body.innerHTML = [1, 2].map((n) => `<p data-mk="part.${n}">x</p>`).join("")</script>'));
  await post("comment", { ...note, anchor: "part.1" });
  assert.equal((await state()).comments[0].placed, true);
});

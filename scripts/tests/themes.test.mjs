// The themes of the project: a screen and a component in light and in dark, with one approval.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { findBrowser } from "../lib/browser.mjs";
import { serve } from "../lib/server.mjs";
import { inTheme, inThemeHtml, wrongThemes } from "../lib/themes.mjs";
import { at, json, page, project, put, read, readJson, run, TOKENS } from "./helpers.mjs";

const BOTH = ["light", "dark"];
const DARK = `${TOKENS}[data-theme="dark"] {\n  --blue: #88f;\n}\n`;
const themes = (repo, list) => {
  const { themes: _, ...rest } = readJson(repo, "config.json");
  put(repo, "config.json", list === undefined ? rest : { ...rest, themes: list });
};
async function inBoth(t) {
  const repo = await project(t);
  put(repo, "system/tokens.css", DARK);
  themes(repo, BOTH);
  return repo;
}
const raw = (base, where) => new Promise((resolve, reject) => {
  const { hostname, port } = new URL(base);
  http.get({ hostname, port, path: where }, (res) => {
    let body = "";
    res.setEncoding("utf8").on("data", (d) => (body += d)).on("end", () => resolve({ status: res.statusCode, body }));
  }).on("error", reject);
});
async function start(t, repo) {
  const server = await serve(at(repo, "."));
  t.after(() => server.close());
  const { origin } = new URL(server.url);
  const state = async () => (await fetch(`${server.url}project`)).json();
  const post = async (action, data) => {
    const res = await fetch(server.url + action, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(data) });
    return { status: res.status, data: await res.json() };
  };
  return { state, post, get: (where) => raw(server.url, where) };
}
const frame = (data, target) => data.boards.flatMap((b) => b.frames).find((f) => f.target === target);
const words = ["--user-said", "It is good"];
const situation = async (repo, target) => (await json(repo, "status")).data.items.find((i) => i.target === target).situation;

test("a project that does not say its themes stays as it was", async (t) => {
  const repo = await project(t);
  const { state } = await start(t, repo);
  const data = await state();
  assert.equal("themes" in data, false);
  for (const f of data.boards.flatMap((b) => b.frames)) {
    assert.equal("theme" in f || "dark" in f, false, f.id);
    assert.doesNotMatch(f.src, /\/(light|dark)\//);
  }
  await run(repo, "approve", "home/desktop", ...words);
  assert.equal("themes" in readJson(repo, "approvals.json")["home/desktop"], false);
  assert.doesNotMatch((await run(repo, "status")).out + (await run(repo, "check")).out, /light and dark|theme/);
});

test("a wrong list is an error of check, and the canvas opens as if there were none", async (t) => {
  const repo = await project(t);
  for (const bad of [[], ["light", "light"], ["blue"], "dark", ["dark", 1], {}, null]) {
    assert.ok(wrongThemes(bad), JSON.stringify(bad));
    themes(repo, bad);
    const { data } = await json(repo, "check");
    assert.ok(data.errors.some((e) => e.code === "bad_config" && /themes/.test(e.message)), JSON.stringify(bad));
  }
  const { state } = await start(t, repo);
  const data = await state();
  assert.equal("themes" in data, false);
  assert.equal("dark" in frame(data, "home/desktop"), false);
  assert.equal(wrongThemes(["dark", "light"]), "");
});

const [YES, NO] = ["(min-width:0px)", "(max-width:0px)"];
test("what the CSS asks about the theme is answered with the theme of the screen", () => {
  for (const [css, light, dark] of [
    ["@media (prefers-color-scheme: dark){a{}}", `@media ${NO}{a{}}`, `@media ${YES}{a{}}`],
    ["@media (PREFERS-color-scheme:Light){}", `@media ${YES}{}`, `@media ${NO}{}`],
    ["@media (prefers-color-scheme){}", `@media ${YES}{}`, `@media ${YES}{}`],
    ["@media screen and ( prefers-color-scheme : dark ) and (min-width:700px){}", `@media screen and ${NO} and (min-width:700px){}`, `@media screen and ${YES} and (min-width:700px){}`],
    ["@media not (prefers-color-scheme:dark), print{}", `@media not ${NO}, print{}`, `@media not ${YES}, print{}`],
    ['@import "a.css" (prefers-color-scheme:dark);', `@import "a.css" ${NO};`, `@import "a.css" ${YES};`],
  ]) {
    assert.equal(inTheme(css, "light"), light, css);
    assert.equal(inTheme(css, "dark"), dark, css);
  }
  for (const same of ["/* (prefers-color-scheme: dark) */", 'a::before{content:"(prefers-color-scheme: dark)"}', "a{content:'it\\'s (prefers-color-scheme: dark)'}", "a{background:url(x(prefers-color-scheme:dark).png)}", "a{color:red}"]) assert.equal(inTheme(same, "dark"), same);
});
test("in the page, only its styles and the media of its tags change", () => {
  const q = "(prefers-color-scheme: dark)";
  assert.equal(inThemeHtml(`<style>@media ${q}{}</style>`, "dark"), `<style>@media ${YES}{}</style>`);
  assert.equal(inThemeHtml(`<link rel="stylesheet" media="${q}" href="a.css"><source media='${q}'><style media="${q}"></style>`, "light"), `<link rel="stylesheet" media="${NO}" href="a.css"><source media='${NO}'><style media="${NO}"></style>`);
  for (const same of [`<p>${q}</p>`, `<script>matchMedia("${q}")</script>`, `<!-- <style>@media ${q}{}</style> -->`]) assert.equal(inThemeHtml(same, "dark"), same);
});

test("a screen comes in each theme, with all it loads, and nothing outside its folders", async (t) => {
  const repo = await inBoth(t);
  put(repo, "boards/home/desktop.html", page("<h1>Hi</h1>", '<link rel="stylesheet" href="own.css"><style>@media (prefers-color-scheme: dark){h1{color:red}}</style>').replace("<html>", '<html data-theme="light">'));
  put(repo, "boards/home/own.css", "@media (prefers-color-scheme: light){h1{color:blue}}");
  const { state, get } = await start(t, repo);
  const data = await state();
  assert.deepEqual(data.themes, BOTH);
  const f = frame(data, "home/desktop");
  assert.equal(f.theme, "light");
  assert.match(f.src, /\/light\/boards\/home\/desktop\.html/);
  assert.match(f.dark.src, /\/dark\/boards\/home\/desktop\.html/);
  for (const [src, theme] of [[f.src, "light"], [f.dark.src, "dark"]]) {
    const { body } = await get(src);
    assert.match(body, new RegExp(`<script src="[^"]*frame\\.js" data-theme="${theme}">`));
    assert.ok(body.includes(`@media ${theme === "dark" ? YES : NO}{h1{color:red}}`), theme);
    assert.equal((await get(new URL("own.css", `http://x${src}`).pathname)).body, `@media ${theme === "dark" ? NO : YES}{h1{color:blue}}`);
  }
  for (const theme of BOTH) for (const where of ["config.json", "approvals.json", "../package.json", "%2e%2e/%2e%2e/config.json", "boards/../config.json", `${theme}/system/tokens.css`, ""]) assert.equal((await get(`${data.files}${theme}/${where}`)).status, 404, `${theme}/${where}`);
  assert.equal((await get(`${data.files}blue/system/tokens.css`)).status, 404);
});

test("a component has a frame for each theme, and the foundations have one", async (t) => {
  const repo = await inBoth(t);
  put(repo, "system/button/style.css", ".b { background: var(--action); } @media (max-width: 600px) { .b { width: 100%; } }");
  const { state } = await start(t, repo);
  const system = (await state()).boards.filter((b) => b.id.startsWith("system/")).flatMap((b) => b.frames);
  const own = system.filter((f) => f.target === "system/button");
  assert.deepEqual(own.map((f) => f.theme), own.length === 4 ? ["light", "dark", "light", "dark"] : BOTH);
  assert.equal(new Set(own.map((f) => f.id)).size, own.length);
  assert.ok(own.every((f) => f.id.endsWith("~dark") === (f.theme === "dark")));
  const tokens = system.filter((f) => f.target === "system/tokens");
  assert.ok(tokens.length && tokens.every((f) => !f.theme && !f.dark));
});

test("one approval is for both themes; a new theme asks for another, and one that leaves does not", async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens.css", DARK);
  await run(repo, "approve", "home/desktop", ...words);
  themes(repo, ["light"]);
  assert.equal(await situation(repo, "home/desktop"), "approved", "only light is what it was");
  themes(repo, BOTH);
  assert.equal(await situation(repo, "home/desktop"), "changed");
  const { data } = await json(repo, "check");
  assert.match(data.errors.find((e) => e.target === "home/desktop").message, /without the dark theme/);
  await run(repo, "approve", "home/desktop", ...words);
  assert.deepEqual(readJson(repo, "approvals.json")["home/desktop"].themes, BOTH);
  assert.equal(await situation(repo, "home/desktop"), "approved");
  for (const now of [["dark"], ["light"], undefined, BOTH]) {
    themes(repo, now);
    assert.equal(await situation(repo, "home/desktop"), "approved", JSON.stringify(now));
  }
});
test("the foundations have no theme to approve", async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens.css", DARK);
  await run(repo, "approve", "system/tokens", ...words);
  themes(repo, BOTH);
  assert.equal(await situation(repo, "system/tokens"), "approved");
});
test("check says in one line that many approvals have no dark", async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens.css", DARK);
  for (const target of ["system/button", "home/desktop", "home/mobile"]) await run(repo, "approve", target, ...words);
  themes(repo, BOTH);
  const { out } = await run(repo, "check");
  assert.match(out, /3 items were approved without the dark theme.*: system\/button, home\/desktop, home\/mobile\./);
  assert.equal(out.match(/dark theme/g).length, 1);
  assert.equal((await json(repo, "check")).data.errors.length, 3);
});

test("an alternative is approved in both themes", async (t) => {
  const repo = await inBoth(t);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop" }, { id: "desktop-b", name: "Other", alternativeOf: "desktop" }] });
  put(repo, "boards/home/desktop-b.html", page('<h1 data-mk="title">Other</h1>'));
  const { state } = await start(t, repo);
  const f = frame(await state(), "home/desktop-b");
  assert.ok(f.theme === "light" && f.dark.src);
  assert.equal((await run(repo, "approve", "home/desktop-b", ...words)).code, 0);
  assert.deepEqual(readJson(repo, "approvals.json")["home/desktop"].themes, BOTH);
  assert.equal(await situation(repo, "home/desktop"), "approved");
});

test("a comment keeps the theme where it was made, also when it is corrected or resolved", async (t) => {
  const repo = await inBoth(t);
  const { state, post } = await start(t, repo);
  const note = { target: "home/desktop", anchor: "title", at: [0.5, 0.5], text: "Too dark" };
  const { comment } = (await post("comment", { ...note, theme: "dark" })).data;
  const plain = (await post("comment", { ...note, text: "In light", theme: "light" })).data.comment;
  assert.notEqual((await post("comment", { ...note, theme: "blue" })).status, 200);
  const themeOf = async (id) => (await state()).comments.find((c) => c.id === id).theme;
  assert.equal(await themeOf(comment.id), "dark");
  assert.equal(await themeOf(plain.id), "light");
  await post("change", { id: comment.id, resolve: true });
  await post("change", { id: comment.id, reopen: true });
  await post("change", { id: comment.id, reply: "More" });
  assert.equal(await themeOf(comment.id), "dark");
  const old = readJson(repo, "boards/home/comments.json");
  const list = Array.isArray(old) ? old : old.comments;
  delete list.find((c) => c.id === plain.id).theme;
  put(repo, "boards/home/comments.json", old);
  assert.equal(await themeOf(plain.id), "light", "one with no theme is of the first");
  assert.match((await run(repo, "status")).out + (await run(repo, "comments")).out, /dark/);
});

test("init asks for the themes and writes the colors of each", async (t) => {
  for (const [asked, has, not] of [["light,dark", /\[data-theme="dark"\]/, null], ["light", /:root/, /data-theme="dark"/], ["dark", /:root/, /data-theme="dark"/]]) {
    const repo = await project(t);
    fs.rmSync(at(repo, "."), { recursive: true });
    assert.equal((await run(repo, "init", "--themes", asked)).code, 0);
    assert.deepEqual(readJson(repo, "config.json").themes, asked.split(","));
    const css = read(repo, "system/tokens.css");
    assert.match(css, has);
    if (not) assert.doesNotMatch(css, not);
    assert.deepEqual((await json(repo, "check")).data.warnings, []);
  }
  const repo = await project(t);
  fs.rmSync(at(repo, "."), { recursive: true });
  assert.notEqual((await run(repo, "init", "--themes", "blue")).code, 0);
});

test("check warns of a dark theme without colors, and of a color that only the dark has", async (t) => {
  const repo = await project(t);
  themes(repo, BOTH);
  const codes = async () => (await json(repo, "check")).data.warnings.map((w) => w.code);
  assert.ok((await codes()).includes("no_dark"));
  put(repo, "system/tokens.css", `${DARK}[data-theme="dark"] { --glow: #fff; }\n`);
  const { data } = await json(repo, "check");
  assert.match(data.warnings.find((w) => w.code === "one_theme").message, /^--glow has/);
  put(repo, "system/tokens.css", `${TOKENS}@media (prefers-color-scheme: dark) { :root { --blue: #88f; } }\n`);
  assert.deepEqual((await codes()).filter((c) => /dark|theme/.test(c)), []);
  themes(repo, ["light"]);
  put(repo, "system/tokens.css", TOKENS);
  assert.deepEqual((await codes()).filter((c) => /dark|theme/.test(c)), []);
});

let browser;
try { browser = findBrowser(); } catch { /* The next one is left out. */ }
test("muza shot gives one picture for each width and theme", { skip: !browser && "no browser" }, async (t) => {
  const repo = await inBoth(t);
  const colors = page('<style>#k{color:rgb(1,1,1)}@media(prefers-color-scheme:dark){#k{color:rgb(2,2,2)}}[data-theme=dark] #k{background:rgb(3,3,3)}</style><p id="k" data-mk="k">Hi</p><script>if(matchMedia("(prefers-color-scheme: dark)").matches)k.style.width="77px"</script>');
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop" }] });
  put(repo, "boards/home/desktop.html", colors.replace("<html>", '<html data-theme="light">'));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "muza-test-themes-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const take = async (...more) => (await json(repo, "shot", "home/desktop", "--out", out, ...more)).data.shots;
  const [all, dark, part] = await Promise.all([take(), take("--dark"), take("--dark", "--width", "390", "--element", "k")]);
  assert.deepEqual(all.map((s) => s.theme), ["light", "dark", "light", "dark"]);
  assert.equal(new Set(all.map((s) => s.file)).size, 4);
  assert.deepEqual(all.map((s) => /--dark/.test(path.basename(s.file))), [false, true, false, true]);
  assert.deepEqual(dark.map((s) => s.theme), ["dark", "dark"]);
  assert.equal(part.length, 1);
  assert.equal(part[0].measures.color, "rgb(2, 2, 2)");
  assert.equal(part[0].measures.width, 77, "matchMedia says the theme of the screen");
  themes(repo, ["light"]);
  assert.match((await run(repo, "shot", "home/desktop", "--dark")).err, /only the light theme/);
});

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { findBrowser } from "../lib/browser.mjs";
import { serve } from "../lib/server.mjs";
import { findRoot } from "../lib/store.mjs";
import { at, page, project, put } from "./helpers.mjs";

const skip = (() => {
  try {
    return findBrowser() ? false : "";
  } catch {
    return "there is no browser in this computer";
  }
})();
async function start(t) {
  const repo = await project(t);
  const server = await serve(findRoot(repo));
  t.after(() => server.close());
  const { origin } = new URL(server.url);
  const heard = [];
  let wake = () => {};
  const events = http.get(`${server.url}events`, (res) => res.setEncoding("utf8").on("data", (d) => {
    for (const [, text] of d.matchAll(/event: photo\ndata: (.*)\n/g)) heard.push(JSON.parse(text));
    wake();
  }).on("error", () => {})).on("error", () => {});
  t.after(() => events.destroy());
  const frames = async () => (await (await fetch(`${server.url}project`)).json()).boards.find((b) => b.id === "home").frames;
  const want = async (names) => (await fetch(`${server.url}photos`, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ names }) })).json();
  const until = async (n) => {
    const end = Date.now() + 25000;
    while (heard.length < n && Date.now() < end) await new Promise((resolve) => { wake = resolve; setTimeout(resolve, 300); });
    assert.ok(heard.length >= n, `${heard.length} of ${n} photos`);
  };
  return { repo, server, heard, frames, want, until, folder: () => fs.readdirSync(at(repo, ".cache/photos"), { recursive: true }).filter((f) => f.endsWith(".webp")).map((f) => path.basename(f, ".webp")) };
}

test("a photo is of one version: a change gives another name, and going back gives the same one", async (t) => {
  const { repo, frames, server } = await start(t);
  const [desktop, mobile] = await frames();
  assert.match(desktop.photo, /^[0-9a-f]{20}$/);
  assert.deepEqual([desktop.tall, mobile.tall], [0, 0]);
  assert.equal((await fetch(`${server.url}photo/${desktop.photo}.webp`)).status, 404, "nobody asked for it");
  const css = fs.readFileSync(at(repo, "system/button/style.css"), "utf8");
  put(repo, "system/button/style.css", `${css}/**/`);
  const now = await frames();
  assert.notEqual(now[0].photo, desktop.photo);
  assert.equal(now[1].photo, mobile.photo, "it does not use the button");
  put(repo, "system/button/style.css", css);
  assert.equal((await frames())[0].photo, desktop.photo);
});
test("takes the photos that the page wants, keeps them, and throws away the ones of versions that are gone", { skip }, async (t) => {
  const { repo, frames, want, until, heard, server, folder } = await start(t);
  const before = await frames();
  assert.deepEqual(await want([...before.map((f) => f.photo), "0".repeat(20)]), { off: false });
  await until(2);
  assert.deepEqual(heard.map((p) => p.name).sort(), before.map((f) => f.photo).sort());
  const after = await frames();
  assert.deepEqual(after.map((f) => f.tall), [800, 844]);
  const image = await fetch(`${server.url}photo/${before[0].photo}.webp`);
  assert.equal(image.headers.get("content-type"), "image/webp");
  assert.equal(Buffer.from(await image.arrayBuffer()).subarray(8, 12).toString(), "WEBP");
  const about = await (await fetch(`${server.url}photo/${before[0].photo}.json`)).json();
  assert.deepEqual(about.places.map((p) => p[0]), ["title", "cta"]);
  assert.equal(about.tall, 800);
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title">Other</h1><script>boom()</script>'));
  const [, mobile] = await frames();
  assert.equal(mobile.tall, 0, "the photo of before is not the one of now");
  await want([mobile.photo]);
  await until(3);
  assert.match((await (await fetch(`${server.url}photo/${mobile.photo}.json`)).json()).error, /boom/);
  for (let i = 0; i < 20 && folder().length > 2; i += 1) await new Promise((resolve) => { setTimeout(resolve, 100); });
  assert.deepEqual(folder().sort(), [before[0].photo, mobile.photo].sort());
});
test("a file that changes while its photo is taken gives no photo", { skip }, async (t) => {
  const { repo, frames, want, heard, until } = await start(t);
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title">One</h1><p id="p"></p><script>document.getElementById("p").animate([{ opacity: 0 }, { opacity: 1 }], 1500)</script>'));
  const [desktop, mobile] = await frames();
  await want([mobile.photo]);
  await new Promise((resolve) => { setTimeout(resolve, 900); });
  put(repo, "boards/home/mobile.html", page('<h1 data-mk="title">Two</h1>'));
  await want([mobile.photo, desktop.photo]);
  await until(1);
  await new Promise((resolve) => { setTimeout(resolve, 1500); });
  assert.ok(!heard.some((p) => p.name === mobile.photo));
});
test("with no browser the page is told, and nothing breaks", async (t) => {
  const { MUZA_BROWSER } = process.env;
  process.env.MUZA_BROWSER = "/nowhere/chrome";
  t.after(() => (MUZA_BROWSER === undefined ? delete process.env.MUZA_BROWSER : (process.env.MUZA_BROWSER = MUZA_BROWSER)));
  const { frames, want } = await start(t);
  const names = (await frames()).map((f) => f.photo);
  await want(names);
  assert.deepEqual(await want(names), { off: true });
});

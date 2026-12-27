import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { findBrowser } from "../lib/browser.mjs";
import { sweep } from "../lib/shot.mjs";
import { json, page, project, put, run } from "./helpers.mjs";

const browser = (() => {
  try {
    return findBrowser();
  } catch {
    return null;
  }
})();
const skip = browser ? false : "there is no browser in this computer";
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "muza-test-shots-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const bytes = (s) => fs.readFileSync(s.file);
const sizeOf = (s) => [bytes(s).readUInt32BE(16), bytes(s).readUInt32BE(20)];

test("with no browser, it asks to ask the user, and never installs one", () => {
  assert.throws(() => findBrowser({}, ["/nowhere/chrome"]), /Ask the user if you can install one/);
  assert.throws(() => findBrowser({ MUZA_BROWSER: "/nowhere/chrome" }), /does not exist/);
  assert.equal(findBrowser({}, ["/nowhere", process.execPath]), process.execPath);
});

test("takes away only its own pictures, and only the old ones", (t) => {
  const dir = folder(t);
  const make = (name, hours) => {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "x");
    const then = Date.now() / 1000 - hours * 3600;
    fs.utimesSync(file, then, then);
    return file;
  };
  const [old, fresh, other] = [make("a/old.png", 2), make("a/new.png", 0.5), make("a/old.txt", 2)];
  const profiles = [make("muza-browser-old/x", 2), make("muza-browser-new/x", 0)].map((f) => path.dirname(f));
  fs.utimesSync(profiles[0], 1, 1);
  sweep(dir, Date.now(), dir);
  assert.deepEqual(profiles.map((f) => fs.existsSync(f)), [false, true]);
  assert.deepEqual([old, fresh, other].map((f) => fs.existsSync(f)), [false, true, true]);
  sweep(path.join(dir, "missing"), Date.now(), dir);
});

test("refuses what does not exist, and a folder inside .muza/", async (t) => {
  const repo = await project(t);
  assert.match((await run(repo, "shot", "nothing")).err, /There is no "nothing".*home\/desktop.*system\/button/);
  assert.match((await run(repo, "shot", "home", "--out", path.join(repo, ".muza/pictures"))).err, /out of \.muza/);
});

test("a board, a screen, an element and the Design System, in real size", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/mobile.html", page('<div data-mk="tall" style="height:2000px">x</div><i data-mk="box" style="position:absolute;left:10px;top:1500px;width:50px;height:20px"></i>'));
  const out = folder(t);
  const [board, system, element] = await Promise.all([json(repo, "shot", "home", "--out", out), json(repo, "shot", "system", "--out", out), json(repo, "shot", "home/mobile", "--element", "box", "--out", out)]);
  assert.deepEqual(board.data.shots.map((s) => [s.target, s.width, s.problems]), [["home/desktop", 1280, []], ["home/mobile", 390, []]]);
  assert.ok(board.data.shots[1].height >= 2000);
  for (const s of [...board.data.shots, ...system.data.shots, ...element.data.shots]) assert.deepEqual(sizeOf(s), [s.width, s.height], s.target);
  assert.deepEqual(system.data.shots.map((s) => [s.target, s.width]), [["system/tokens", 1080], ["system/button", 1080]]);
  assert.deepEqual([element.data.shots[0].width, element.data.shots[0].height], [50, 20]);
});

test("the pointer, the focus and the clicks change the picture", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/desktop.html", page(`<style>#b:hover{background:red}#b:focus-visible{outline:9px solid blue}#m{height:300px;background:green}</style>
    <button id="b" data-mk="b" style="margin:20px" onclick="m.hidden=false">Go</button><div id="m" data-mk="menu" hidden>Menu</div>`));
  const out = folder(t);
  const take = async (...argv) => (await json(repo, "shot", "home/desktop", "--out", out, ...argv)).data.shots[0];
  const [plain, hover, focus, click, hidden] = await Promise.all([take(), take("--hover", "b"), take("--focus", "b"), take("--click", "b", "--element", "menu"), take("--element", "menu")]);
  const all = [plain, hover, focus].map((s) => bytes(s).toString("base64"));
  assert.equal(new Set(all).size, 3);
  assert.equal(click.height, 300);
  assert.equal(hidden.file, null);
  assert.match(hidden.problems[0], /"menu" is not visible in this state/);
});

test("says what went wrong in the screen", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/desktop.html", page('<img src="gone.png"><div data-mk="wide" style="width:1500px">x</div><script>console.error("careful"); null.x;</script>'));
  const { code, data } = await json(repo, "shot", "home", "--out", folder(t));
  const [bad, good] = data.shots;
  assert.equal(code, 0, "there is a picture");
  const said = bad.problems.join("\n");
  assert.match(said, /Error in a script: TypeError/);
  assert.match(said, /Error in the console: careful/);
  assert.match(said, /Did not load: boards\/home\/gone\.png$/m);
  assert.match(said, /past the width of 1280, in wide\./);
  assert.equal(bad.problems.length, 4, said);
  assert.deepEqual(good.problems, []);
});

test("modules and WebGL are drawn, and nothing is left behind", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/draw.js", 'export const size = 120;');
  put(repo, "boards/home/desktop.html", page(`<div id="d"></div><script type="module">import { size } from "./draw.js";
    const c = document.createElement("canvas"); c.width = c.height = size; const gl = c.getContext("webgl", { preserveDrawingBuffer: true });
    if (!gl) throw new Error("no webgl"); gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); c.dataset.mk = "gl"; d.append(c);</script>`));
  // A temporary folder of its own, so that other browsers do not count.
  const temporary = folder(t);
  const said = await new Promise((resolve, reject) => {
    execFile(process.execPath, [fileURLToPath(new URL("../muza.mjs", import.meta.url)), "shot", "home/desktop", "--element", "gl", "--repo", repo, "--json"], { env: { ...process.env, TMPDIR: temporary, TEMP: temporary, TMP: temporary } }, (error, out) => (error ? reject(error) : resolve(out)));
  });
  const [s] = JSON.parse(said).shots;
  assert.deepEqual(s.problems, []);
  assert.deepEqual([s.width, s.height], [120, 120]);
  assert.ok(s.file.startsWith(temporary));
  assert.deepEqual(fs.readdirSync(temporary).filter((n) => n.startsWith("muza-browser-")), []);
  if (process.platform === "win32") return;
  const alive = () => execFileSync("ps", ["-Ao", "command"], { encoding: "utf8", maxBuffer: 1e8 }).includes(path.join(temporary, "muza-browser-"));
  for (let i = 0; i < 40 && alive(); i += 1) await new Promise((r) => { setTimeout(r, 50); });
  assert.equal(alive(), false, "no helper of the browser stays");
});

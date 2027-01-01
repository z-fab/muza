import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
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
  assert.deepEqual(board.data.shots.map((s) => [s.target, s.width, s.problems]), [["home/desktop", 1280, ['Contrast of 2.44:1, and the least is 4.5:1: "Go", in cta.']], ["home/mobile", 390, []]]);
  assert.ok(board.data.shots[1].height >= 2000);
  for (const s of [...board.data.shots, ...system.data.shots, ...element.data.shots]) assert.deepEqual(sizeOf(s), [s.width, s.height], s.target);
  assert.deepEqual(system.data.shots.map((s) => [s.target, s.width]), [["system/tokens", 1080], ["system/tokens", 390], ["system/button", 1080], ["system/button", 390]]);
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

// The left edge of what is red in a row of a PNG of the browser.
function redAt(file, row) {
  const b = fs.readFileSync(file);
  const [width, bpp] = [b.readUInt32BE(16), b[25] === 6 ? 4 : 3];
  const parts = [];
  for (let i = 8; i < b.length; i += 12 + b.readUInt32BE(i)) if (b.toString("latin1", i + 4, i + 8) === "IDAT") parts.push(b.subarray(i + 8, i + 8 + b.readUInt32BE(i)));
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const size = width * bpp;
  let before = Buffer.alloc(size);
  for (let y = 0; ; y += 1) {
    const [type, line] = [raw[y * (size + 1)], Buffer.from(raw.subarray(y * (size + 1) + 1, (y + 1) * (size + 1)))];
    for (let x = 0; x < size; x += 1) {
      const [left, up, corner] = [x >= bpp ? line[x - bpp] : 0, before[x], x >= bpp ? before[x - bpp] : 0];
      const [a, c, d] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
      line[x] += [0, left, up, (left + up) >> 1, a <= c && a <= d ? left : c <= d ? up : corner][type];
    }
    if (y === row) return Array.from({ length: width }, (_, x) => x).find((x) => line[x * bpp] > 200 && line[x * bpp + 1] < 60) ?? -1;
    before = line;
  }
}
const MOVING = `<style>body{margin:0}#c,#r{width:20px;height:20px;background:red}@keyframes a{to{transform:translateX(400px)}}.go #c{animation:a 1s linear both}@media(prefers-reduced-motion:reduce){#c{display:none}}</style>
  <div id="c"></div><div id="r"></div><button data-mk="b" onclick="go()">Go</button><script>function go(){document.body.className="go";const s=performance.now();const f=()=>{const p=Math.min(1,(performance.now()-s)/1000);r.style.transform="translateX("+400*p+"px)";if(p<1)requestAnimationFrame(f)};f()}`;

test("the instants of an animation, from the opening and from a click", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/desktop.html", page(`${MOVING}</script>`));
  put(repo, "boards/home/mobile.html", page(`${MOVING};go()</script>`));
  for (const [target, ...more] of [["home/mobile"], ["home/desktop", "--click", "b"]]) {
    const { data } = await json(repo, "shot", target, ...more, "--at", "100,600", "--out", folder(t));
    assert.equal(data.shots.length, 2);
    for (const [i, wanted] of [100, 600].entries()) {
      const s = data.shots[i];
      assert.ok(s.at >= wanted && s.at < wanted + 150, `${s.at}`);
      // Four pixels in ten milliseconds.
      for (const row of [10, 30]) assert.ok(Math.abs(redAt(s.file, row) - s.at * 0.4) < 45, `${target} at ${s.at}, row ${row}: ${redAt(s.file, row)}`);
    }
  }
  // Nothing changes with these: the time counts all the same. What a timer draws stops too.
  put(repo, "boards/home/desktop.html", page(`<style>body{margin:0;height:2000px}#r{width:20px;height:20px;background:red}</style><button data-mk="${"b".repeat(120)}" autofocus style="position:absolute;top:60px">Go</button><div id="r"></div>
    <script>addEventListener("focusin",()=>{});let n=0;setInterval(()=>{n+=10;r.style.marginLeft=n+"px"},100)</script>`));
  for (const ask of [["--scroll", "0"], ["--focus", "b".repeat(120)]]) {
    const { data } = await json(repo, "shot", "home/desktop", ...ask, "--at", "50,350", "--out", folder(t));
    assert.deepEqual(data.shots.map((s) => s.problems), [[], []]);
    assert.equal(new Set(data.shots.map((s) => s.file)).size, 2);
    assert.ok(data.shots.every((s) => s.at < 600), JSON.stringify(data.shots.map((s) => s.at)));
  }
  for (const bad of ["a", "1,,2", "20000", "1,2,3,4,5,6,7,8,9", "-5"]) assert.match((await run(repo, "shot", "home", `--at=${bad}`)).err, /--at is up to 8 instants/);
});

test("another width, the scroll, the preferences of the system and the looks of an element", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/desktop.html", page(`<style>body{margin:0;height:3000px;background:#fff}header{position:sticky;top:0;height:40px;background:red}#k{position:absolute;top:1500px;left:20px;width:80px;height:50px;padding:4px;font:600 16px/24px Inter,sans-serif;color:#123456}#late{height:20px}
    @media(max-width:700px){#k{width:60px}}@media(prefers-color-scheme:dark){#k{color:#fff}}@media(prefers-reduced-motion:reduce){#k{height:10px}}</style><header></header><div id="k" data-mk="k">Hi</div>
    <script>new IntersectionObserver((e)=>{if(e[0].isIntersecting)k.style.paddingLeft="30px"},{threshold:1}).observe(k)</script>`));
  const out = folder(t);
  const take = async (...argv) => (await json(repo, "shot", "home/desktop", "--out", out, ...argv)).data.shots[0];
  const [narrow, down, far, dark, still] = await Promise.all([take("--width", "500", "--element", "k"), take("--scroll", "k"), take("--scroll", "700"), take("--dark", "--element", "k"), take("--reduced-motion", "--element", "k")]);
  assert.deepEqual([narrow.measures.x, narrow.measures.y, narrow.measures.height], [20, 1500, 58]);
  assert.equal(narrow.width, 94);
  assert.equal(narrow.measures.font, "16px/24px 600 Inter");
  assert.equal(narrow.measures.color, "rgb(18, 52, 86)");
  assert.equal(dark.measures.color, "rgb(255, 255, 255)");
  assert.equal(still.measures.height, 18);
  for (const s of [down, far]) {
    assert.deepEqual(sizeOf(s), [1280, 800]);
    assert.equal(redAt(s.file, 20) >= 0, true, "what is fixed is at the top");
  }
  assert.notDeepEqual(bytes(down), bytes(far));
  assert.equal(new Set([narrow, down, far, dark, still].map((s) => s.file)).size, 5);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "desktop", name: "Desktop", width: 390, height: 844 }] });
  assert.deepEqual(sizeOf(await take("--width", "1280")), [1280, 844], "a height that the screen asks for stays");
  assert.match((await json(repo, "shot", "home/desktop", "--scroll", "nothing", "--out", out)).data.shots[0].problems[0], /"nothing" is not visible/);
});

test("says when a screen moves slowly, and does not measure one that is still", { skip }, async (t) => {
  const repo = await project(t);
  const scene = (move) => page(`<div id="s" style="height:600px"></div><script>let o="";for(let i=0;i<30;i++)o+="<i></i>";s.innerHTML=o;const f=(t)=>{${move};requestAnimationFrame(f)};requestAnimationFrame(f)</script>`);
  put(repo, "boards/home/desktop.html", scene("const e=performance.now()+45;while(performance.now()<e);"));
  put(repo, "boards/home/mobile.html", scene('s.style.transform="translateX("+Math.sin(t/300)*9+"px)"'));
  const { out, data } = await json(repo, "shot", "home", "--out", folder(t));
  const [slow, light] = data.shots;
  assert.equal(slow.motion.slow, true, out);
  assert.match(slow.problems.join(), /It moves slowly: .*Movement that stays light/);
  assert.ok(light.motion.busy < slow.motion.busy, out);
  // A loop of timers counts, a script of an SVG that follows the pointer works, and a page that goes away does not break the command.
  put(repo, "boards/home/desktop.html", page('<script>const f=()=>{const e=performance.now()+45;while(performance.now()<e);setTimeout(f,1)};f()</script>'));
  put(repo, "boards/home/mobile.html", page('<svg><script>addEventListener("pointermove",()=>location.reload())</script></svg>'));
  const again = await json(repo, "shot", "home", "--out", folder(t));
  assert.equal(again.data.shots[0].motion.slow, true, again.out);
  assert.deepEqual([Boolean(again.data.shots[1].file), again.data.shots[1].problems], [true, []]);
  put(repo, "boards/home/mobile.html", page("<h1>Still</h1>"));
  assert.equal((await json(repo, "shot", "home/mobile", "--out", folder(t))).data.shots[0].motion, undefined);
});

test("ends with the way to the last look, and the way exists", { skip }, async (t) => {
  const repo = await project(t);
  const { out } = await run(repo, "shot", "home/mobile", "--out", folder(t));
  const file = out.match(/"Before you show it" in (.*design\.md)/)[1];
  assert.match(fs.readFileSync(file, "utf8"), /^## Before you show it$/m);
  assert.match(fs.readFileSync(file, "utf8"), /^## Movement that stays light$/m);
});

test("a screen in all the widths gives a picture of each, and --width of only one", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "home", name: "Home" }] });
  for (const f of ["desktop", "mobile"]) fs.rmSync(path.join(repo, `.muza/boards/home/${f}.html`));
  put(repo, "boards/home/home.html", page('<h1 data-mk="title">Hi</h1><p data-mk="wide" style="width:600px">Too wide for a phone</p><style>@media (min-width: 700px) { [data-mk=small] { display: none } }</style><i data-mk="small">x</i>'));
  const all = await json(repo, "shot", "home/home");
  assert.deepEqual(all.data.shots.map((s) => [s.port, s.width]), [["Desktop", 1440], ["Mobile", 390]]);
  assert.equal(new Set(all.data.shots.map((s) => s.file)).size, 2);
  assert.deepEqual(all.data.shots.map((s) => s.problems.length > 0), [false, true], "only the phone says that it does not fit");
  const one = await json(repo, "shot", "home/home", "--width", "390");
  assert.deepEqual(one.data.shots.map((s) => s.width), [390]);
  const part = await json(repo, "shot", "home/home", "--element", "small");
  assert.equal(part.code, 0, "an element that only exists on the phone is not an error");
});

test("what a proposal approved gives one picture for each width, and the window has the height of its width", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "boards/home/board.json", { name: "Home", screens: [{ id: "home", name: "Home", height: "window" }, { id: "home-b", name: "B", alternativeOf: "home" }] });
  for (const f of ["desktop", "mobile"]) fs.rmSync(path.join(repo, `.muza/boards/home/${f}.html`));
  for (const f of ["home", "home-b"]) put(repo, `boards/home/${f}.html`, page('<h1 data-mk="title">Hi</h1>'));
  put(repo, "boards/new/board.json", { name: "New", rounds: [{ options: [{ name: "B", screens: ["home/home-b"] }] }] });
  assert.equal((await run(repo, "approve", "new/A", "--user-said", "ok")).code, 0);
  assert.deepEqual((await json(repo, "shot", "home/home")).data.shots.map((s) => s.width), [1440, 390]);
  const one = (await json(repo, "shot", "home/home", "--width", "820")).data.shots;
  assert.equal(one.length, 1);
  assert.equal(sizeOf(one[0])[1], 1024);
});

test("the loop of a ResizeObserver is told, on opening, after a click and when the width changes", { skip }, async (t) => {
  const repo = await project(t);
  const body = (script) => page(`<div id="k" data-mk="k" style="width:50%;height:40px"></div><button data-mk="go">Go</button><script>const go = document.querySelector("button");${script}</script>`);
  const grows = 'let n = 40; const watch = () => new ResizeObserver(() => { if (n < 60) k.style.height = (n += 5) + "px"; }).observe(k);';
  const screens = {
    open: `${grows} watch();`,
    click: `${grows} go.onclick = watch;`,
    width: 'let w = 0; new ResizeObserver(([e]) => { const x = e.contentRect.width; if (w && w !== x) k.style.height = x / 7 + "px"; w = x; }).observe(k);',
    fails: 'addEventListener("resize", () => null.x);',
    right: 'new ResizeObserver(() => requestAnimationFrame(() => { k.style.height = k.offsetWidth / 7 + "px"; })).observe(k);',
  };
  put(repo, "boards/home/board.json", { name: "Home", screens: Object.keys(screens).map((id) => ({ id, name: id })) });
  for (const [id, script] of Object.entries(screens)) put(repo, `boards/home/${id}.html`, body(script));
  const out = folder(t);
  const [all, clicked] = await Promise.all([json(repo, "shot", "home", "--out", out), json(repo, "shot", "home/click", "--click", "go", "--out", out)]);
  const told = (id) => all.data.shots.filter((s) => s.target === `home/${id}`).map((s) => s.problems);
  for (const problems of told("open")) {
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^Error in a script: ResizeObserver loop .*Watch another element/);
    assert.doesNotMatch(problems[0], /width of the window/);
  }
  for (const problems of told("width")) assert.match(problems.join(), /ResizeObserver loop .*when the width of the window changes/);
  for (const problems of told("fails")) assert.match(problems.join(), /TypeError.*when the width of the window changes/);
  assert.deepEqual([...told("click"), ...told("right")], [[], [], [], []]);
  for (const s of clicked.data.shots) assert.match(s.problems.join(), /ResizeObserver loop/);
});

test("a text that is cut and one that is hard to read are told, with the element and the measure", { skip }, async (t) => {
  const repo = await project(t);
  const LONG = "A very long name that does not fit";
  const box = "width:80px;white-space:nowrap;overflow:hidden";
  const screens = {
    cut: `<p data-mk="wide" style="${box}">${LONG}</p><div data-mk="tall" style="width:200px;height:30px;overflow:hidden">${"Many words in a low box. ".repeat(6)}</div>
      <div data-mk="outer" style="width:80px;overflow:hidden"><b data-mk="inner" style="white-space:nowrap">${LONG}</b></div><input data-mk="field" style="width:60px" value="${LONG}">`,
    whole: `<p style="${box};text-overflow:ellipsis">${LONG}</p><p style="display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;width:90px">${LONG}</p>
      <div style="width:80px;overflow-x:auto;white-space:nowrap">${LONG}</div><div style="width:120px;overflow:hidden"><div style="overflow-x:auto;white-space:nowrap">${LONG}</div></div>
      <span style="position:absolute;width:1px;height:1px;overflow:hidden;white-space:nowrap">${LONG}</span><span style="position:absolute;clip:rect(0 0 0 0)">${LONG}</span><div style="height:0;overflow:hidden">${LONG}</div>
      <div style="width:200px;overflow:hidden"><p style="animation:come 900ms both">Comes in</p></div><div style="width:60px;overflow:hidden"><span style="position:absolute;white-space:nowrap">${LONG}</span></div>
      <p style="line-height:1;overflow:hidden;font-size:40px">Big gy</p><style>@keyframes come{from{transform:translateX(160px)}}</style>`,
    faint: `<p data-mk="gray" style="color:#999">Gray text</p><p data-mk="half" style="opacity:.4">Half there</p><h1 data-mk="large" style="color:#aaa;font-size:32px">Large</h1>
      <p data-mk="large.ok" style="color:#888;font-size:32px">Large and right</p><p data-mk="glass" style="background:#000;color:rgb(255 255 255/.3)">On black</p><input data-mk="typed" style="color:#bbb;background:#fff" value="Typed">`,
    clear: `<p>Black</p><button style="color:transparent">Busy</button><button disabled style="color:#ccc">Off</button><label style="color:#ccc"><input type="checkbox" disabled>Off too</label><input style="color:#ccc" placeholder="Empty">
      <p style="color:#fff;background:linear-gradient(#000,#333)">On a gradient</p><div style="position:relative"><svg viewBox="0 0 9 9" style="position:absolute;inset:0;width:100%;height:100%"><rect width="9" height="9"/></svg><p style="position:relative;color:#fff">On a drawing</p></div>`,
    many: Array.from({ length: 8 }, (_, i) => `<p data-mk="m${i}" style="color:rgb(${150 + i * 5} ${150 + i * 5} ${150 + i * 5})">Text ${i}</p>`).join("") + `<div data-mk="list">${'<p style="color:#ddd">Row</p>'.repeat(3)}</div>`,
    click: '<button data-mk="go">Go</button><p data-mk="late" hidden style="color:#bbb">Later</p><script>document.querySelector("button").onclick = () => { document.querySelector("p").hidden = false; };</script>',
  };
  put(repo, "boards/home/board.json", { name: "Home", screens: Object.keys(screens).map((id) => ({ id, name: id })) });
  for (const [id, body] of Object.entries(screens)) put(repo, `boards/home/${id}.html`, page(`<style>body{background:#fff;color:#000}</style>${body}`));
  const out = folder(t);
  const [all, clicked, one] = await Promise.all([json(repo, "shot", "home", "--out", out), json(repo, "shot", "home/click", "--click", "go", "--out", out), json(repo, "shot", "home/faint", "--element", "gray", "--out", out)]);
  const told = (id) => all.data.shots.filter((s) => s.target === `home/${id}`).map((s) => s.problems);
  for (const problems of told("cut")) {
    assert.equal(problems.length, 4, problems.join("\n"));
    for (const at of [/^Text cut by \d+ px: "A very long .*", in wide\.$/, /^Text cut by \d+ px of its height: .* in tall\.$/, /, in inner\.$/, /, in field\.$/]) assert.ok(problems.some((p) => at.test(p)), `${at}\n${problems.join("\n")}`);
  }
  for (const problems of told("faint")) {
    assert.deepEqual(problems.map((p) => p.match(/in ([\w.]+)\.$/)[1]).sort(), ["glass", "gray", "half", "large", "typed"]);
    assert.ok(problems.includes('Contrast of 2.84:1, and the least is 4.5:1: "Gray text", in gray.'), problems.join("\n"));
    assert.ok(problems.some((p) => /least is 3:1: "Large", in large/.test(p)));
  }
  assert.deepEqual([...told("whole"), ...told("clear"), ...told("click")], [[], [], [], [], [], []]);
  for (const problems of told("many")) {
    assert.equal(problems.length, 6);
    assert.match(problems[0], /in list\. The same in 2 more there\.$/);
    assert.equal(problems[5], "And 4 more texts with low contrast.");
  }
  for (const s of clicked.data.shots) assert.match(s.problems.join(), /"Later", in late/);
  for (const s of one.data.shots) assert.deepEqual(s.problems.map((p) => p.slice(-8)), ["in gray."]);
});

test("the page of the tokens has no low contrast of its own", { skip }, async (t) => {
  const repo = await project(t);
  put(repo, "system/tokens.css", ":root{--color-ink:#111;--space-1:4px;--size-text:16px}@media (min-width:600px){:root{--space-1:8px;--size-text:18px}}");
  const { data } = await json(repo, "shot", "system/tokens", "--out", folder(t));
  assert.ok(data.shots.length);
  for (const s of data.shots) assert.deepEqual(s.problems, []);
});

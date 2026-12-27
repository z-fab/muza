// "muza shot": pictures of screens and of the Design System in real size, for the agent to look at.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findBrowser, launch, PROFILE } from "./browser.mjs";
import { firstHeight, serve } from "./server.mjs";
import { fail, inside } from "./store.mjs";

const TALLEST = 16000; // The browser does not draw a picture much taller than this.
const AT_ONCE = 3;
const PATIENCE = 30000;
const HOUR = 3600000;
const QUIET = 500; // An app is ready when it asks for nothing during this time,
const BUSY = 10000; // or after this one, if it never stops asking.

export const shotsFolder = () => path.join(os.tmpdir(), `muza-shots${process.getuid ? `-${process.getuid()}` : ""}`);
// The agent deletes each picture after looking at it. This takes away the ones it forgot.
export function sweep(folder = shotsFolder(), now = Date.now(), temporary = os.tmpdir()) {
  for (const e of fs.existsSync(folder) ? fs.readdirSync(folder, { withFileTypes: true, recursive: true }) : []) {
    const file = path.join(e.parentPath || e.path, e.name);
    try {
      if (e.isFile() && e.name.endsWith(".png") && now - fs.statSync(file).mtimeMs > HOUR) fs.rmSync(file);
    } catch { /* another command took it first */ }
  }
  // The profile of a command that was interrupted.
  for (const name of fs.readdirSync(temporary).filter((n) => n.startsWith(PROFILE))) {
    const dir = path.join(temporary, name);
    try {
      if (now - fs.statSync(dir).mtimeMs > HOUR) fs.rmSync(dir, { recursive: true, force: true });
    } catch { /* it is of another user, or it is gone */ }
  }
}

function wanted(data, target) {
  const all = data.boards.flatMap((b) => b.frames.filter((f) => !f.current).map((f) => ({ ...f, group: b.group })));
  const found = target === "system" ? all.filter((f) => f.kind !== "screen") : all.filter((f) => f.target === target);
  if (found.length) return found;
  const board = data.boards.find((b) => ["screens", "proposals"].includes(b.group) && b.id === target);
  if (board) return board.frames.length ? board.frames.filter((f) => !f.current) : fail(`The board "${target}" has no screens.`);
  return fail(`There is no "${target}". Give a board, a board/screen, "system" or a system/item. There are: ${[...data.boards.filter((b) => ["screens", "proposals"].includes(b.group) && !b.id.startsWith("~")).map((b) => b.id), ...all.map((f) => f.target)].join(", ")}.`);
}

/* ---------- what runs inside the screen ---------- */
const HEIGHT = `(() => { const h = document.documentElement, b = document.body; return Math.ceil(h.scrollHeight > innerHeight ? h.scrollHeight : Math.max(h.offsetHeight, b ? b.scrollHeight : 0)); })()`;
const SETTLED = `(async () => {
  const late = new Promise((r) => setTimeout(r, 3000));
  const still = async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {})));
  };
  await Promise.race([new Promise((r) => setTimeout(r, 100)).then(still).then(still), late]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
})()`;
const boxOf = (name) => `(() => {
  const all = [...document.querySelectorAll("[data-mk]")].filter((e) => e.dataset.mk === ${JSON.stringify(name)});
  if (!all.length) return { missing: "is not in this screen" };
  const e = all.find((x) => x.getClientRects().length && getComputedStyle(x).visibility !== "hidden");
  if (!e) return { missing: "is not visible in this state" };
  e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const r = e.getBoundingClientRect();
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  const hit = document.elementFromPoint(x, y);
  return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, at: { x, y }, covered: !!hit && !e.contains(hit) && !hit.contains(e) };
})()`;
const focusOn = (name) => `(() => {
  const e = [...document.querySelectorAll("[data-mk]")].find((x) => x.dataset.mk === ${JSON.stringify(name)});
  const field = e.matches("a[href],button,input,select,textarea,summary,[tabindex]") ? e : e.querySelector("a[href],button,input,select,textarea,summary,[tabindex]");
  field?.focus({ focusVisible: true });
  return !!field && document.activeElement === field;
})()`;
// What goes past the width, without counting what is inside something that scrolls or cuts.
const WIDE = `(() => {
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide < 2) return null;
  const out = [...document.querySelectorAll("body *")].filter((e) => {
    if (e.getBoundingClientRect().right <= innerWidth + 1) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return false;
    return true;
  });
  const e = out.find((x) => ![...x.children].some((c) => out.includes(c)));
  const name = e?.closest("[data-mk]")?.dataset.mk;
  return { wide, where: name || (e ? e.tagName.toLowerCase() + (e.classList[0] ? "." + e.classList[0] : "") : "") };
})()`;

async function take(browser, frame, { url, files, asks, name }) {
  const problems = [];
  const add = (text) => { if (!problems.includes(text)) problems.push(text); };
  const clean = (text) => String(text).replaceAll(`${new URL(url).origin}${files}`, "").replaceAll(/[?&](?:of|h|v)=[\w-]*/g, "").split("\n")[0].slice(0, 300);
  if (!frame.src) return { target: frame.target, file: null, problems: [frame.problems[0] || "Its file does not exist."] };
  let opened;
  const loaded = new Promise((resolve) => { opened = resolve; });
  // What an app asks for after it opens, and what its address answered.
  const asked = new Set();
  let last = Date.now();
  let answer = null;
  const page = await browser.page((method, p) => {
    if (method === "Network.requestWillBeSent" && p.type !== "EventSource") asked.add(p.requestId);
    else if (["Network.loadingFinished", "Network.loadingFailed"].includes(method)) asked.delete(p.requestId);
    if (method.startsWith("Network.")) last = Date.now();
    if (method === "Network.responseReceived" && p.type === "Document" && !answer) answer = p.response.status;
    if (method === "Page.loadEventFired") opened();
    else if (method === "Runtime.exceptionThrown") add(`Error in a script: ${clean(p.exceptionDetails.exception?.description || p.exceptionDetails.text)}`);
    else if (method === "Runtime.consoleAPICalled" && p.type === "error") add(`Error in the console: ${clean(p.args.map((a) => a.value ?? a.description ?? "").join(" "))}`);
    else if (method === "Log.entryAdded" && p.entry.level === "error" && !/favicon\.ico/.test(p.entry.url || "")) add(p.entry.source === "network" ? `Did not load: ${clean(p.entry.url)}` : clean(p.entry.text));
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(clean(exceptionDetails.exception?.description || exceptionDetails.text));
    return result.value;
  };
  let height = frame.view;
  const size = (h) => page.send("Emulation.setDeviceMetricsOverride", { width: frame.width, height: h, deviceScaleFactor: 1, mobile: false });
  // As on the canvas: the window grows until the whole screen is in it.
  const grow = async () => {
    for (let i = 0; i < 3 && !frame.fixed; i += 1) {
      const h = Math.min(TALLEST, Math.max(frame.kind === "screen" ? frame.view : 1, await run(HEIGHT)));
      if (h === height) return;
      height = h;
      await size(h);
    }
  };
  const find = async (mk, act) => {
    const box = await run(boxOf(mk));
    if (box.missing) throw Object.assign(new Error(`"${mk}" ${box.missing}.`), { known: true });
    if (act && box.covered) add(`"${mk}" is covered by something else in the middle, so it does not get the pointer.`);
    return box;
  };
  const pointer = (type, at, more) => page.send("Input.dispatchMouseEvent", { type, ...at, ...more });
  try {
    for (const domain of ["Page", "Runtime", "Log"]) await page.send(`${domain}.enable`);
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await size(height);
    if (frame.app) await page.send("Network.enable");
    const { errorText } = await page.send("Page.navigate", { url: new URL(frame.src, url).href });
    if (frame.app && errorText) throw Object.assign(new Error(`The address did not answer (${errorText}). Is the app open?`), { known: true });
    await loaded;
    if (frame.app) {
      const until = Date.now() + BUSY;
      while (Date.now() < until && (asked.size || Date.now() - last < QUIET)) await new Promise((r) => setTimeout(r, 100));
      if (answer >= 400) add(`The address answered with the error ${answer}.`);
      const [from, to] = [new URL(frame.src), new URL(await run("location.href"))];
      if (from.origin + from.pathname.replace(/\/$/, "") !== to.origin + to.pathname.replace(/\/$/, "")) add(`The app went to ${to.origin === from.origin ? to.pathname : to.origin + to.pathname}: this is the picture of that page. If it is a login, use a browser where the user is in.`);
    }
    await run(SETTLED);
    await grow();
    for (const mk of asks.click) {
      const { at } = await find(mk, true);
      await pointer("mouseMoved", at);
      await pointer("mousePressed", at, { button: "left", clickCount: 1 });
      await pointer("mouseReleased", at, { button: "left", clickCount: 1 });
      await run(SETTLED);
      await grow();
    }
    // The pointer that clicked does not stay over the button.
    if (asks.click.length) await pointer("mouseMoved", { x: -1, y: -1 });
    if (asks.hover) await pointer("mouseMoved", (await find(asks.hover, true)).at);
    if (asks.focus) {
      await find(asks.focus);
      if (!await run(focusOn(asks.focus))) add(`"${asks.focus}" cannot have the focus.`);
    }
    await run(SETTLED);
    await grow();
    if (height === TALLEST) add(`The screen is taller than ${TALLEST} pixels: the picture stops there.`);
    const wide = await run(WIDE);
    if (wide) add(`The content goes ${wide.wide} px past the width of ${frame.width}${wide.where ? `, in ${wide.where}` : ""}.`);
    const box = asks.element ? await find(asks.element) : { x: 0, y: 0, width: frame.width, height };
    const clip = { x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.x + box.width) - Math.floor(box.x), height: Math.ceil(box.y + box.height) - Math.floor(box.y), scale: 1 };
    if (!clip.width || !clip.height) throw Object.assign(new Error(`"${asks.element}" has no size.`), { known: true });
    // One at a time: with two together the browser may repeat a corner of the screen over the whole picture.
    const taken = browser.taking = (browser.taking || Promise.resolve()).catch(() => {}).then(() => page.send("Page.bringToFront")).then(() => page.send("Page.captureScreenshot", { format: "png", clip }));
    const { data } = await taken;
    fs.writeFileSync(name, Buffer.from(data, "base64"));
    return { target: frame.target, file: name, width: clip.width, height: clip.height, problems };
  } catch (error) {
    return { target: frame.target, file: null, problems: [...problems, error.known ? error.message : `No picture: ${clean(error.message)}`] };
  } finally {
    await page.close();
  }
}

// The page of the app, in the window that a screen of the same width has on the canvas.
function appFrame(target, width = "1280", states) {
  if (states) fail("--click, --hover, --focus and --element use the names of a screen (data-mk), which the app does not have. To see a state of the app, use a browser.");
  if (!URL.canParse(target)) fail(`${target} is not an address.`);
  if (!/^[1-9]\d{1,3}$/.test(width)) fail("--width is a number of pixels, from 10 to 9999.");
  return { target, src: new URL(target).href, kind: "screen", app: true, width: Number(width), view: firstHeight(Number(width)) };
}

export async function shot(root, target, { click = [], hover, focus, element, out, width } = {}) {
  sweep();
  const app = /^https?:\/\//i.test(target) ? appFrame(target, width, click.length || hover || focus || element) : null;
  if (!app && width !== undefined) fail("--width is for the address of an app: a screen has its own width.");
  const folder = out ? path.resolve(out) : path.join(shotsFolder(), crypto.createHash("sha256").update(path.resolve(root)).digest("hex").slice(0, 12));
  if (out && inside(root, folder)) fail("Keep the pictures out of .muza/: choose another folder.");
  const server = app ? null : await serve(root);
  let browser;
  try {
    const data = app ? { files: "" } : await (await fetch(`${server.url}project`)).json();
    const frames = app ? [app] : wanted(data, target);
    browser = await launch(findBrowser());
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    const state = [...click.map((n) => `click-${n}`), hover && `hover-${hover}`, focus && `focus-${focus}`, element].filter(Boolean);
    const slug = (text) => text.replace(/[^\w.-]+/g, "-").slice(0, 120);
    const shots = [];
    const queue = frames.entries();
    const work = async () => {
      for (const [i, frame] of queue) {
        const name = path.join(folder, `${slug([frame.target, ...(app ? [frame.width] : []), ...state].join("--"))}.png`);
        const late = new Promise((resolve) => { setTimeout(resolve, PATIENCE, { target: frame.target, file: null, problems: [`No picture: it took more than ${PATIENCE / 1000} seconds.`] }).unref(); });
        shots[i] = await Promise.race([take(browser, frame, { url: server?.url || app.src, files: data.files, asks: { click, hover, focus, element }, name }), late]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, frames.length) }, work));
    return { folder, kept: Boolean(out), shots };
  } finally {
    await browser?.close();
    await server?.close();
  }
}

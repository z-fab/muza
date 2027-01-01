// "muza shot": pictures of screens and of the Design System in real size, for the agent to look at.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findBrowser, launch, PROFILE } from "./browser.mjs";
import { take } from "./picture.mjs";
import { firstHeight, serve } from "./server.mjs";
import { fail, inside } from "./store.mjs";

const AT_ONCE = 3;
const PATIENCE = 30000;
const LOOKING = 10000;
const HOUR = 3600000;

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
  // What was approved in a proposal is there and in its own board: one picture is enough.
  const inThemes = (list) => list.flatMap(({ dark, ...f }) => (dark ? [f, { ...f, ...dark, theme: "dark" }] : [f]));
  const all = [...new Map(data.boards.flatMap((b) => inThemes(b.frames.filter((f) => !f.current)).map((f) => ({ ...f, group: b.group }))).toReversed().map((f) => [`${f.key} ${f.theme}`, f])).values()].toReversed();
  const found = target === "system" ? all.filter((f) => f.kind !== "screen") : all.filter((f) => f.target === target);
  if (found.length) return found;
  const board = data.boards.find((b) => ["screens", "proposals"].includes(b.group) && b.id === target);
  if (board) return board.frames.length ? inThemes(board.frames.filter((f) => !f.current)) : fail(`The board "${target}" has no screens.`);
  return fail(`There is no "${target}". Give a board, a board/screen, "system" or a system/item. There are: ${[...data.boards.filter((b) => ["screens", "proposals"].includes(b.group) && !b.id.startsWith("~")).map((b) => b.id), ...all.map((f) => f.target)].join(", ")}.`);
}

// The page of the app, in the window that a screen of the same width has on the canvas.
function appFrame(target, width = "1280", states) {
  if (states) fail("--click, --hover, --focus, --element and --scroll with a name use the names of a screen (data-mk), which the app does not have. To see a state of the app, use a browser.");
  if (!URL.canParse(target)) fail(`${target} is not an address.`);
  return { target, src: new URL(target).href, kind: "screen", app: true, width: Number(width), view: firstHeight(Number(width)) };
}

// A screen in another width: its first height is the one of a window of that width.
const atWidth = (frame, width) => {
  const view = (!frame.fixed || frame.window) && frame.view === firstHeight(frame.width) ? firstHeight(width) : frame.view;
  return { ...frame, width, view, src: frame.src?.replace(/([?&]h=)\d+/, `$1${view}`) };
};

export async function shot(root, target, { click = [], hover, focus, element, out, width, scroll, at, dark = false, "reduced-motion": still = false } = {}) {
  sweep();
  if (width !== undefined && !/^[1-9]\d{1,3}$/.test(width)) fail("--width is a number of pixels, from 10 to 9999.");
  const instants = at === undefined ? [undefined] : [...new Set(at.split(",").map((n) => n.trim()))];
  if (at !== undefined && (instants.length > 8 || instants.some((n) => !/^\d{1,5}$/.test(n) || Number(n) > 10000))) fail("--at is up to 8 instants in milliseconds, from 0 to 10000, as in --at 0,150,300.");
  const app = /^https?:\/\//i.test(target) ? appFrame(target, width, click.length || hover || focus || element || (scroll !== undefined && !/^\d+$/.test(scroll))) : null;
  const folder = out ? path.resolve(out) : path.join(shotsFolder(), crypto.createHash("sha256").update(path.resolve(root)).digest("hex").slice(0, 12));
  if (out && inside(root, folder)) fail("Keep the pictures out of .muza/: choose another folder.");
  const server = app ? null : await serve(root);
  let browser;
  try {
    const data = app ? { files: "" } : await (await fetch(`${server.url}project`)).json();
    // In one width each screen gives one picture: the page is the same in all of them.
    const both = data.themes?.length > 1;
    if (dark && data.themes && !data.themes.includes("dark")) fail('This project has only the light theme ("themes" in config.json).');
    // With both themes each screen gives two pictures, and --dark only the dark one.
    const all = app ? [app] : wanted(data, target).filter((f) => !both || !dark || !f.theme || f.theme === "dark");
    const alike = (a, b) => a.set === b.set && a.theme === b.theme;
    const found = app || !width ? all : all.filter((f, n) => all.findIndex((o) => alike(o, f)) === n).map((f) => ({ ...atWidth(all.find((o) => alike(o, f) && o.width === Number(width)) || f, Number(width)), port: "" }));
    const frames = found.flatMap((frame) => instants.map((ms) => ({ frame, ms: ms === undefined ? undefined : Number(ms) })));
    browser = await launch(findBrowser());
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    const othersOf = (frame) => {
      const others = all.filter((f) => alike(f, frame) && f.width !== frame.width).map((f) => f.width);
      return others.length ? others : [frame.width - 40];
    };
    const isDark = (frame) => dark || (both && frame.theme === "dark");
    const state = [...click.map((n) => `click-${n}`), hover && `hover-${hover}`, focus && `focus-${focus}`, scroll !== undefined && `scroll-${scroll}`, still && "reduced-motion", element].filter(Boolean);
    const slug = (text) => text.replace(/[^\w.-]+/g, "-").slice(0, 120);
    const shots = [];
    const after = [];
    const queue = frames.entries();
    const work = async () => {
      for (const [i, { frame, ms }] of queue) {
        const name = path.join(folder, `${slug([frame.target, ...(width || app || frame.ports > 1 ? [frame.width] : []), ...(isDark(frame) ? ["dark"] : []), ...state].join("--"))}${ms === undefined ? "" : `--at-${ms}`}.png`);
        const late = new Promise((resolve) => { setTimeout(resolve, PATIENCE, { target: frame.target, file: null, problems: [`No picture: it took more than ${PATIENCE / 1000} seconds.`] }).unref(); });
        const taken = await Promise.race([take(browser, frame, { url: server?.url || app.src, files: data.files, asks: { click, hover, focus, element, scroll, at: ms, dark: frame.theme ? frame.theme === "dark" : dark, still }, after: app ? null : after, widths: app || element ? [] : othersOf(frame), keep: (data) => { fs.writeFileSync(name, data); return name; } }), late]);
        shots[i] = Object.assign(taken, frame.port && frame.ports > 1 ? { port: frame.port } : {}, both && frame.theme ? { theme: frame.theme } : {}); // The same object: how it moves is said later.
      }
    };
    await Promise.all(Array.from({ length: at === undefined ? Math.min(AT_ONCE, frames.length) : 1 }, work));
    // Alone, each one: the others would take its time.
    for (const see of after) await Promise.race([see().catch(() => {}), new Promise((resolve) => { setTimeout(resolve, LOOKING).unref(); })]);
    return { folder, kept: Boolean(out), design: !app && shots.some((s) => s.file), shots };
  } finally {
    await browser?.close();
    await server?.close();
  }
}

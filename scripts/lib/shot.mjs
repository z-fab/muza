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
  const all = data.boards.flatMap((b) => b.frames.filter((f) => !f.current).map((f) => ({ ...f, group: b.group })));
  const found = target === "system" ? all.filter((f) => f.kind !== "screen") : all.filter((f) => f.target === target);
  if (found.length) return found;
  const board = data.boards.find((b) => ["screens", "proposals"].includes(b.group) && b.id === target);
  if (board) return board.frames.length ? board.frames.filter((f) => !f.current) : fail(`The board "${target}" has no screens.`);
  return fail(`There is no "${target}". Give a board, a board/screen, "system" or a system/item. There are: ${[...data.boards.filter((b) => ["screens", "proposals"].includes(b.group) && !b.id.startsWith("~")).map((b) => b.id), ...all.map((f) => f.target)].join(", ")}.`);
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
        shots[i] = await Promise.race([take(browser, frame, { url: server?.url || app.src, files: data.files, asks: { click, hover, focus, element }, keep: (data) => { fs.writeFileSync(name, data); return name; } }), late]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, frames.length) }, work));
    return { folder, kept: Boolean(out), shots };
  } finally {
    await browser?.close();
    await server?.close();
  }
}

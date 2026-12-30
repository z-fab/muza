// The photos that the canvas shows when the screens are far. Each one is of an exact version of the files of its screen:
// its name comes from what is in them, so the photo of a version never passes for another one.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { findBrowser, launch } from "./browser.mjs";
import { take } from "./picture.mjs";
import { inside, writeFile } from "./store.mjs";

const AT_ONCE = 2;
const PATIENCE = 30000;
const REST = 20000; // The browser closes after this time with nothing to do.
export const PHOTO = /^[0-9a-f]{20}$/;
export const nameOf = (parts) => crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 20);

// "address" is where the canvas is, and "tell" says to the open pages that a photo is ready.
export function album(root, { edition, address, files, tell }) {
  const all = path.join(root, ".cache", "photos");
  const dir = path.join(all, edition); // Another edition may draw the screens in another way.
  const ready = new Map(); // By name: how tall the screen is.
  const failed = new Set();
  let known = new Map(); // The screens as they are now: { frame, again }.
  let queue = [];
  let busy = 0;
  let browser = null; // A promise, while there is one.
  let resting;
  let closed = false;
  let off = false; // There is no browser in this computer.

  if (inside(root, dir) && fs.existsSync(all)) {
    for (const name of fs.readdirSync(all)) if (name !== edition) fs.rmSync(path.join(all, name), { recursive: true, force: true });
    for (const name of fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".json")) : []) {
      try {
        const { tall } = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
        if (tall > 0 && fs.existsSync(path.join(dir, name.replace(".json", ".webp")))) ready.set(name.slice(0, -5), tall);
      } catch { /* it is taken again */ }
    }
  }
  const stop = async () => {
    const last = browser;
    browser = null;
    await last?.then((b) => b.close(), () => {});
  };
  async function develop(name) {
    const { frame, again } = known.get(name);
    let late;
    try {
      const b = await (browser ||= launch(findBrowser()));
      let image;
      const shot = await Promise.race([
        take(b, frame, { url: address(), files, half: true, keep: (data) => { image = data; } }),
        new Promise((resolve) => { late = setTimeout(resolve, PATIENCE, null); }),
      ]);
      if (closed) return;
      if (!image || !shot?.whole) {
        failed.add(name);
        if (!shot) await stop(); // It does not answer: the next one has a new browser.
        return;
      }
      // The files changed while it was taken: this is the photo of something else.
      if (again() !== name) return;
      const error = shot.problems.find((p) => p.startsWith("Error in a script: "))?.slice(19) || "";
      writeFile(root, path.join(dir, `${name}.webp`), image);
      writeFile(root, path.join(dir, `${name}.json`), JSON.stringify({ target: frame.target, tall: shot.height, places: shot.places, error }));
      ready.set(name, shot.height);
      tell({ name, tall: shot.height });
    } catch {
      failed.add(name);
      if (!browser || await browser.then(() => false, () => true)) [off, browser, queue] = [true, null, []];
    } finally {
      clearTimeout(late);
    }
  }
  // The photos of versions that are not there any more.
  function sweep() {
    if (!inside(root, dir) || !fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir)) {
      const name = file.split(".")[0];
      if (known.has(name)) continue;
      ready.delete(name);
      fs.rmSync(path.join(dir, file), { force: true });
    }
  }
  function work() {
    clearTimeout(resting);
    while (busy < AT_ONCE && queue.length && !closed) {
      const name = queue.shift();
      if (!known.has(name) || ready.has(name)) continue;
      busy += 1;
      develop(name).catch(() => {}).then(() => {
        busy -= 1;
        work();
      });
    }
    if (busy || queue.length || closed || !browser) return;
    sweep();
    resting = setTimeout(stop, REST);
    resting.unref();
  }
  return {
    tall: (name) => ready.get(name) || 0,
    now(screens) { known = screens; },
    // The last list is what the user is looking at: it takes the place of the one before.
    want(names) {
      queue = off ? [] : [...new Set(names)].filter((n) => known.has(n) && !ready.has(n) && !failed.has(n));
      work();
      return { off };
    },
    file(name, ext) {
      const file = path.join(dir, `${name}.${ext}`);
      return PHOTO.test(name) && ready.has(name) && inside(root, file) && fs.existsSync(file) ? fs.readFileSync(file) : null;
    },
    async close() {
      closed = true;
      queue = [];
      clearTimeout(resting);
      await stop();
    },
  };
}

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
  let known = new Map(); // The screens as they are now: { frame, again, stamp }.
  let queue = []; // What a page is waiting for, and then
  let rest = []; // what nobody is looking at.
  const taking = new Set();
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
    const { frame, again, stamp } = known.get(name);
    let late;
    let mine = null;
    try {
      // Written and put back while the photo was taken, the files would be the same: the stamp tells that they were touched.
      const before = stamp();
      if (again() !== name) return;
      let b;
      try {
        mine = browser ||= launch(findBrowser());
        b = await mine;
      } catch {
        [off, browser, queue, rest] = [true, null, [], []];
        return;
      }
      let image;
      const shot = await Promise.race([
        take(b, frame, { url: address(), files, half: true, keep: (data) => { image = data; } }),
        new Promise((resolve) => { (late = setTimeout(resolve, PATIENCE, null)).unref(); }),
      ]);
      if (closed) return;
      if (!image || !shot?.whole) {
        failed.add(name);
        if (!shot) await stop(); // It does not answer: the next one has a new browser.
        return;
      }
      // The files changed while it was taken: this is the photo of something else.
      if (again() !== name) return;
      if (stamp() !== before) return void rest.push(name); // Of this one, but touched in the middle: once more.
      const error = shot.problems.find((p) => p.startsWith("Error in a script: "))?.slice(19) || "";
      writeFile(root, path.join(dir, `${name}.webp`), image);
      writeFile(root, path.join(dir, `${name}.json`), JSON.stringify({ target: frame.target, tall: shot.height, places: shot.places, error }));
      ready.set(name, shot.height);
      tell({ name, tall: shot.height });
    } catch {
      if (!mine) return; // A file is not there: the change that brings it back asks again.
      if (browser !== mine) return void rest.push(name); // Another photo closed the browser of this one.
      failed.add(name);
      await stop(); // It may be gone: the next one has a new browser.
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
  const missing = (name) => known.has(name) && !ready.has(name) && !failed.has(name) && !taking.has(name);
  function work() {
    // Nobody waits for the rest: it goes one at a time, to leave the computer to who is using it.
    while (!closed && (queue.length ? taking.size < AT_ONCE : rest.length && !taking.size)) {
      const name = (queue.length ? queue : rest).shift();
      if (!missing(name)) continue;
      taking.add(name);
      clearTimeout(resting);
      resting = null;
      develop(name).catch(() => {}).then(() => {
        taking.delete(name);
        work();
      });
    }
    if (taking.size || closed || !browser) return;
    sweep();
    resting ||= setTimeout(() => {
      resting = null;
      stop();
    }, REST).unref();
  }
  return {
    tall: (name) => ready.get(name) || 0,
    now(screens) { known = screens; },
    // The last list is what the user is looking at: it goes first. Another page may still wait for the ones before.
    want(names) {
      queue = off ? [] : [...new Set([...names, ...queue])].filter(missing);
      work();
      return { off };
    },
    // Every screen that has no photo, out of the archive.
    fill() {
      rest = off ? [] : [...known].filter(([name, s]) => !s.archived && missing(name)).map(([name]) => name);
      work();
    },
    file(name, ext) {
      const file = path.join(dir, `${name}.${ext}`);
      return PHOTO.test(name) && ready.has(name) && inside(root, file) && fs.existsSync(file) ? fs.readFileSync(file) : null;
    },
    async close() {
      closed = true;
      [queue, rest] = [[], []];
      clearTimeout(resting);
      await stop();
    },
  };
}

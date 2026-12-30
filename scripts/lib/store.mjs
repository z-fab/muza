// Reading and writing inside .muza/: one lock, whole files, never outside the folder.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { once } from "./memo.mjs";

export class MuzaError extends Error {
  constructor(message, data = {}) {
    super(message);
    this.data = data;
  }
}
export const fail = (message, data) => { throw new MuzaError(message, data); };

export function findRoot(start) {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    const root = path.join(dir, ".muza");
    if (fs.existsSync(path.join(root, "config.json"))) return fs.lstatSync(root).isSymbolicLink() ? fail(`${root} is a link to another place. Muza only works with a real folder.`) : root;
    if (dir === path.dirname(dir)) return null;
  }
}

const within = (base, file) => {
  const rel = path.relative(base, file);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};
// The real place of a path, also when its last parts do not exist yet.
function realPlace(file) {
  const missing = [];
  for (let dir = path.resolve(file); ; ) {
    try {
      return path.join(fs.realpathSync(dir), ...missing);
    } catch (error) {
      if (error.code !== "ENOENT") return null;
      const now = fs.lstatSync(dir, { throwIfNoEntry: false });
      // A link to nowhere still points somewhere: it is not a missing file.
      if (now?.isSymbolicLink()) return null;
      if (now) continue; // Another process created it in the meantime: look again.
      missing.unshift(path.basename(dir));
      dir = path.dirname(dir);
    }
  }
}
export const inside = (root, file) => once(inside, `${root}\0${file}`, () => {
  if (!within(path.resolve(root), path.resolve(file))) return false;
  const real = realPlace(file);
  return real !== null && within(once(realPlace, root, () => fs.realpathSync(root)), real);
});
const guard = (root, file) => inside(root, file) || fail(`Refusing to touch ${file}: it is outside .muza/.`);

// What each path had before the first change of the work under the lock. If the work stops, everything goes back.
let journal = null;
function note(file) {
  if (!journal || journal.has(file)) return;
  const now = fs.lstatSync(file, { throwIfNoEntry: false });
  journal.set(file, !now ? null : now.isDirectory() ? { dir: true } : now.isSymbolicLink() ? { link: fs.readlinkSync(file) } : { content: fs.readFileSync(file), mode: now.mode });
  if (now?.isDirectory()) for (const name of fs.readdirSync(file)) note(path.join(file, name));
  // The folders that will only exist for it.
  if (!now && path.dirname(file) !== file) for (let dir = path.dirname(file); !fs.existsSync(dir); dir = path.dirname(dir)) if (!journal.has(dir)) journal.set(dir, null);
}
// First everything that there was comes back, each file whole, and only then what is new leaves. One that fails does not
// stop the others: what it had is kept aside.
function goBack(root, before) {
  const failed = [];
  const attempt = (file, was, work) => {
    try {
      work();
    } catch (error) {
      failed.push({ file, was, error });
    }
  };
  for (const [file, was] of before) {
    if (!was) continue;
    attempt(file, was, () => {
      const now = fs.lstatSync(file, { throwIfNoEntry: false });
      if (was.dir) {
        if (now && !now.isDirectory()) fs.rmSync(file, { force: true });
        return fs.mkdirSync(file, { recursive: true });
      }
      if (was.link ? now?.isSymbolicLink() && fs.readlinkSync(file) === was.link : now?.isFile() && fs.readFileSync(file).equals(was.content)) return null;
      if (now?.isDirectory()) fs.rmSync(file, { recursive: true, force: true });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}-${crypto.randomBytes(4).toString("hex")}.tmp`;
      try {
        if (was.link) fs.symlinkSync(was.link, tmp);
        else fs.writeFileSync(tmp, was.content, { mode: was.mode });
        return fs.renameSync(tmp, file);
      } finally {
        fs.rmSync(tmp, { force: true });
      }
    });
  }
  const had = new Set(before.filter(([, was]) => was).map(([file]) => file));
  const leave = (file) => {
    const now = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!now || had.has(file)) return;
    if (!now.isDirectory()) return void fs.rmSync(file, { force: true });
    for (const name of fs.readdirSync(file)) leave(path.join(file, name));
    if (!fs.readdirSync(file).length) fs.rmdirSync(file);
  };
  for (const [file, was] of before) if (!was) attempt(file, was, () => leave(file));
  const lost = failed.filter((f) => f.was?.content);
  if (!failed.length) return "";
  const aside = path.join(root, ".cache", "recover", crypto.randomBytes(4).toString("hex"));
  for (const { file, was } of lost) attempt(file, null, () => {
    const to = path.join(aside, path.relative(root, file));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, was.content);
  });
  return ` Not everything could go back: ${[...new Set(failed.map((f) => `${path.relative(root, f.file)} (${f.error.message})`))].join(", ")}.${lost.length ? ` What these files had is in ${path.relative(path.dirname(root), aside)}.` : ""}`;
}
function whole(root, work) {
  journal = new Map();
  try {
    return work();
  } catch (error) {
    const left = goBack(root, [...journal]);
    if (left) error.message += left;
    throw error;
  } finally {
    journal = null;
  }
}

export function writeFile(root, file, content, options = {}) {
  guard(root, file);
  note(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}-${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tmp, content, options);
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
export const writeJson = (root, file, data) => writeFile(root, file, `${JSON.stringify(data, null, 2)}\n`);
export function remove(root, file) {
  guard(root, file);
  note(file);
  fs.rmSync(file, { recursive: true, force: true });
}
// Puts a link back, or takes out what is in that place, without ever following it. Only its folder has to be inside.
export function relink(root, file, target = null) {
  guard(root, path.dirname(file));
  note(file);
  fs.rmSync(file, { force: true });
  if (target === null) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.symlinkSync(target, file);
}
export function copy(root, from, to) {
  guard(root, to);
  note(to);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
}
export function move(root, from, to) {
  guard(root, from);
  guard(root, to);
  note(from);
  note(to);
  // Each file has its own place on the other side: the ones that are new there have to leave if the work stops.
  for (const file of [...journal?.keys() || []]) if (file.startsWith(from + path.sep)) note(path.join(to, path.relative(from, file)));
  fs.renameSync(from, to);
}

// A file that is not there gives the fallback; one that cannot be read is an error, never an empty record.
export function readJson(file, fallback) {
  let text;
  try {
    if (!fs.statSync(file).isFile()) fail(`${file} is not a file.`);
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT" && fallback !== undefined) return fallback;
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    return fail(`${file} is not valid JSON: ${error.message}`);
  }
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
};
const holder = (lock) => {
  try {
    const { pid, mark } = JSON.parse(fs.readFileSync(lock, "utf8"));
    // The mark becomes part of a path: only one that Muza wrote is good.
    return Number.isInteger(pid) && pid > 0 && /^[0-9a-f]{16}$/.test(mark) ? { pid, mark } : null;
  } catch {
    return null;
  }
};
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const create = (make) => {
  try {
    make();
    return true;
  } catch (error) {
    if (error.code === "EEXIST") return false;
    throw error;
  }
};

// The lock appears complete (a link to a finished file). One left by a dead process is removed only by
// whoever creates the claim for its mark, so a late process can never remove the lock of another.
export function locked(root, work, { wait = 5000 } = {}) {
  const lock = path.join(root, ".cache", "write.lock");
  guard(root, lock);
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const mark = crypto.randomBytes(8).toString("hex");
  const mine = `${lock}.${mark}`;
  fs.writeFileSync(mine, JSON.stringify({ pid: process.pid, mark }));
  try {
    for (const end = Date.now() + wait; !create(() => fs.linkSync(mine, lock)); pause(10)) {
      const held = holder(lock);
      if (held && !alive(held.pid)) {
        const claim = `${lock}.dead-${held.mark}`;
        if (create(() => fs.writeFileSync(claim, "", { flag: "wx" }))) {
          if (holder(lock)?.mark === held.mark) fs.rmSync(lock, { force: true });
          fs.rmSync(claim, { force: true });
          continue;
        }
      }
      if (Date.now() > end) fail(`.muza/ is busy with another command. If nothing is running, delete ${lock} and the files next to it that start with write.lock.`);
    }
  } finally {
    fs.rmSync(mine, { force: true });
  }
  try {
    return whole(root, work);
  } finally {
    if (holder(lock)?.mark === mark) fs.rmSync(lock, { force: true });
  }
}

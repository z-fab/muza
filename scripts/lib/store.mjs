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

export function writeFile(root, file, content, options = {}) {
  guard(root, file);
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
  fs.rmSync(file, { recursive: true, force: true });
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
    return work();
  } finally {
    if (holder(lock)?.mark === mark) fs.rmSync(lock, { force: true });
  }
}

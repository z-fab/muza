// What was already worked out from a file, kept while the file is the same. The canvas asks for the whole project
// after each change, and reading every file again took most of that time.
import fs from "node:fs";

const FRESH = 2500; // Some disks only write the time in seconds: a file that has just changed may change again with the same one.
const MOST = 5000;

// One look at the disk: inside "together", what was asked once about a file is not asked again. The work cannot wait
// for anything, so nothing that is known here is older than the request that needs it.
let look = null;
export function together(work) {
  if (look) return work();
  look = new Map();
  try {
    return work();
  } finally {
    look = null;
  }
}
// The same answer for the same key during one look. "about" tells one question from another.
export function once(about, key, work) {
  if (!look) return work();
  let known = look.get(about);
  if (!known) look.set(about, known = new Map());
  if (!known.has(key)) known.set(key, work());
  return known.get(key);
}
export const statOf = (file) => once(statOf, file, () => fs.statSync(file, { bigint: true, throwIfNoEntry: false }));

// What tells a file from the same one before a change, or "" when it cannot be trusted yet.
export function sign(file) {
  const s = statOf(file) || fs.statSync(file, { bigint: true }); // A file that is not there is an error here.
  const last = Number((s.mtimeNs > s.ctimeNs ? s.mtimeNs : s.ctimeNs) / 1000000n);
  return Date.now() - last < FRESH ? "" : `${s.dev} ${s.ino} ${s.size} ${s.mtimeNs} ${s.ctimeNs}`;
}
// "work" depends only on the key and on the content of the files.
export function memo(work) {
  const known = new Map();
  const get = (key, files, ...more) => {
    const signs = files.map(sign);
    if (signs.includes("")) {
      known.delete(key);
      return work(...more);
    }
    const now = signs.join("\n");
    const before = known.get(key);
    if (before?.now === now) return before.value;
    const value = work(...more);
    if (known.size >= MOST) known.clear();
    known.set(key, { now, value });
    return value;
  };
  return (key, files, ...more) => once(get, key, () => get(key, files, ...more));
}

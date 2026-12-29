// What was already worked out from a file, kept while the file is the same. The canvas asks for the whole project
// after each change, and reading every file again took most of that time.
import fs from "node:fs";

const FRESH = 2500; // Some disks only write the time in seconds: a file that has just changed may change again with the same one.
const MOST = 5000;

// What tells a file from the same one before a change, or "" when it cannot be trusted yet.
export function sign(file) {
  const s = fs.statSync(file, { bigint: true });
  const last = Number((s.mtimeNs > s.ctimeNs ? s.mtimeNs : s.ctimeNs) / 1000000n);
  return Date.now() - last < FRESH ? "" : `${s.dev} ${s.ino} ${s.size} ${s.mtimeNs} ${s.ctimeNs}`;
}
// "work" depends only on the key and on the content of the files.
export function memo(work) {
  const known = new Map();
  return (key, files, ...more) => {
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
}

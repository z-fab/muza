import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { memo } from "../../scripts/lib/memo.mjs";

const old = (file, seconds) => fs.utimesSync(file, seconds, seconds);
test("a file is read again only when it changed, also with the same size and the same time", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "muza-memo-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, "a.css");
  let times = 0;
  const read = memo((f) => { times += 1; return fs.readFileSync(f, "utf8"); });
  const get = () => read(file, [file], file);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  fs.writeFileSync(file, "one");
  assert.deepEqual([get(), get(), times], ["one", "one", 2], "a file that has just changed is not trusted");
  t.mock.timers.tick(5000);
  assert.deepEqual([get(), get(), times], ["one", "one", 3]);
  const { mtimeMs } = fs.statSync(file);
  fs.writeFileSync(file, "two");
  old(file, mtimeMs / 1000);
  t.mock.timers.tick(5000);
  assert.equal(get(), "two");
  fs.rmSync(file);
  assert.throws(get, /ENOENT/);
});

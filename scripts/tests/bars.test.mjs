// The bars stay whole, in the room that the panel leaves.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { findBrowser } from "../lib/browser.mjs";

const browser = (() => {
  try {
    return findBrowser();
  } catch {
    return null;
  }
})();
const read = (file) => fs.readFileSync(new URL(`../../app/${file}`, import.meta.url), "utf8");

test("the bars do not leave the room beside the panel", { skip: !browser && "no browser" }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "muza-bars-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const foot = read("index.html").match(/<div class="foot">[\s\S]*?(?=\s*<section id="panel")/)[0];
  const measure = () => {
    const icon = "<svg width=16 height=16></svg>";
    const words = { where: "Send money to a new person", port: "Desktop" };
    for (const b of document.querySelectorAll("button")) {
      b.hidden = false;
      b.innerHTML = b.className === "icon" ? icon : `${icon}<span>${words[b.id] || "Comment"}</span>${words[b.id] ? icon : "<kbd>C</kbd>"}`;
    }
    const stage = document.querySelector(".stage");
    const out = [];
    for (const id of ["bar", "proto"]) for (const back of [true, false]) for (const [width, covered] of [[1440, 0], [1440, 344], [800, 344], [700, 344], [390, 0]]) {
      for (const bar of document.querySelectorAll(".bar")) bar.hidden = bar.id !== id;
      document.querySelector("#back").disabled = back;
      stage.style.cssText = `width:${width}px;height:600px;--covered:${covered}px`;
      const box = document.getElementById(id);
      const at = box.getBoundingClientRect();
      const from = stage.getBoundingClientRect().left;
      const last = [...box.querySelectorAll("button")].at(-1).getBoundingClientRect().right;
      out.push({ id, back, width, covered, left: at.left - from, right: at.right - from, last: last - from });
    }
    document.body.innerHTML = `<pre>${JSON.stringify(out)}</pre>`;
  };
  const file = path.join(dir, "bars.html");
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>${read("app.css")}\nbody{display:block}</style><body><main class="stage">${foot}</main><script>(${measure})()</script>`);
  const html = execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${path.join(dir, "profile")}`, "--window-size=1600,900", "--dump-dom", `file://${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000 });
  const all = JSON.parse(html.match(/<pre>(.*?)<\/pre>/)[1]);
  assert.equal(all.length, 20);
  for (const m of all) assert.ok(m.left >= 0 && m.right <= m.width - m.covered && m.last <= m.right, JSON.stringify(m));
});

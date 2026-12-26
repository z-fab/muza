import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

// The script that runs inside a screen, with only what it needs of a browser.
function open() {
  const on = {};
  const said = [];
  const timers = [];
  const screen = { animations: [], elements: [] };
  const listen = (type, run) => (on[type] ||= []).push(run);
  const root = { scrollHeight: 100, offsetHeight: 100 };
  const window = {
    name: "", innerHeight: 100, parent: { postMessage: (m) => said.push(JSON.parse(JSON.stringify(m))) },
    addEventListener: listen, setTimeout: (run) => timers.push(run), requestAnimationFrame() {}, getComputedStyle: () => ({}),
    ResizeObserver: class { observe() {} }, MutationObserver: class { observe() {} }, Element: class {},
    document: { documentElement: root, body: { scrollHeight: 100 }, getAnimations: () => screen.animations, querySelectorAll: () => screen.elements },
  };
  window.window = window;
  vm.runInNewContext(fs.readFileSync(new URL("../../app/frame.js", import.meta.url), "utf8"), window);
  return {
    window,
    screen,
    fire: (type) => on[type].forEach((run) => run({})),
    wait: () => timers.splice(0).forEach((run) => run()),
    last: () => said.findLast((m) => m.muza === "places"),
  };
}
const element = (name) => ({ dataset: { mk: name }, parentElement: null, checkVisibility: () => true, getBoundingClientRect: () => ({ left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }) });
const animation = (endTime, playState = "running") => ({ playState, effect: { getComputedTiming: () => ({ endTime }) } });

test("a screen says that it is entering until it loads and its short animations end", () => {
  const page = open();
  page.fire("DOMContentLoaded");
  assert.equal(page.last().entering, true, "before the load");
  page.window.innerHeight = 0;
  page.fire("load");
  assert.equal(page.last().entering, true, "before the browser gives it a size, when no animation started yet");
  page.window.innerHeight = 100;
  page.screen.animations = [animation(640)];
  page.wait();
  assert.equal(page.last().entering, true, "while something enters");
  page.screen.animations = [animation(640, "finished")];
  page.wait();
  assert.equal(page.last().entering, false, "found without any event of the page");
});
test("what never ends, takes long or is paused is not an entrance", () => {
  const page = open();
  page.screen.animations = [animation(Infinity), animation(60000), animation(640, "paused")];
  page.fire("DOMContentLoaded");
  page.fire("load");
  assert.equal(page.last().entering, false);
});
test("after the entrance, a new animation does not make the screen enter again", () => {
  const page = open();
  page.fire("DOMContentLoaded");
  page.fire("load");
  page.screen.animations = [animation(200)];
  page.screen.elements = [element("menu")];
  page.fire("transitionend");
  page.wait();
  assert.deepEqual(page.last().list.map((o) => o[0]), ["menu"]);
  assert.equal(page.last().entering, false);
});

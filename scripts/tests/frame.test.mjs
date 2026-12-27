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
    said,
    fire: (type, e = {}) => on[type].forEach((run) => run(e)),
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

// An element of a screen: "is" are the parts of the selectors it answers to.
function part(page, { is = [], up = null, text = "", mk, go, href, value, aria, label, type }) {
  const e = Object.create(page.window.Element.prototype);
  const matches = (selector) => selector.split(/,(?![^(]*\))/).some((s) => is.includes(s.replace(/:not\(.*$/, "")));
  return Object.assign(e, {
    dataset: { ...(mk ? { mk } : {}), ...(go !== undefined ? { go } : {}) }, textContent: text, value, type, matches,
    labels: label ? [{ textContent: label }] : undefined, getAttribute: (n) => ({ href, "aria-label": aria })[n] ?? null,
    closest: (s) => (matches(s) ? e : up?.closest(s) ?? null),
  });
}
const click = (target) => ({ target, isTrusted: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
const prototype = () => {
  const page = open();
  page.fire("message", { source: page.window.parent, data: { muza: "state", live: true, slow: false } });
  page.told = (type) => page.said.filter((m) => m.muza === type).map(({ muza, ...m }) => m);
  return page;
};

test("in the prototype a screen tells what was clicked and filled, and never what was typed", () => {
  const page = prototype();
  const name = part(page, { is: ["input", "[data-mk]"], mk: "field.name", label: "Name", value: "Rita Moreira" });
  const send = part(page, { is: ["button", "[data-mk]"], mk: "send", text: "  Book for\n nobody " });
  const menu = part(page, { is: ["button", "[data-mk]"], mk: "menu", aria: "Menu" });
  page.screen.elements = [name, send, menu];
  page.fire("beforeinput", { target: name });
  page.fire("input", { target: name, isTrusted: true });
  send.textContent = "Book for Rita";
  page.fire("click", click(send));
  page.fire("click", click(menu));
  assert.deepEqual(page.told("step"), [
    { kind: "fill", name: "field.name", label: "Name" },
    { kind: "click", name: "send", label: "" },
    { kind: "click", name: "menu", label: "Menu" },
  ]);
  assert.doesNotMatch(JSON.stringify(page.said), /rita|moreira/i);
});
test("what was typed is not told after the field is empty, in another format, or when it is short", () => {
  const page = prototype();
  const field = part(page, { is: ["input", "[data-mk]"], mk: "new", label: "Phone", value: "" });
  const add = part(page, { is: ["button"], text: "Add" });
  page.screen.elements = [field, add];
  for (const value of ["11987654321", "Al", ""]) page.fire("input", { target: Object.assign(field, { value }), isTrusted: true });
  for (const text of ["(11) 98765-4321", "Al"]) page.fire("click", click(part(page, { is: ["button"], text })));
  page.fire("click", click(part(page, { is: ["button"], aria: "Remove Al" })));
  page.fire("click", click(add));
  assert.deepEqual(page.told("step").filter((s) => s.kind === "click").map((s) => s.label), ["", "", "", "Add"]);
});
test("a click of a script and a click that does nothing are not steps, and a long text is cut", () => {
  const page = prototype();
  const button = part(page, { is: ["button"], text: "x".repeat(200) });
  page.fire("click", { ...click(button), isTrusted: false });
  page.fire("click", click(part(page, { is: ["[data-mk]"], mk: "title", text: "Hello" })));
  assert.deepEqual(page.told("step"), []);
  page.fire("click", click(button));
  assert.equal(page.told("step")[0].label.length, 60);
});
test("a link with data-go leads to a screen, and one without it says that it leads nowhere", () => {
  const page = prototype();
  const link = part(page, { is: ["a[href]", "a", "[data-go]"], href: "booking", go: "done", text: "Book" });
  const went = click(link);
  page.fire("click", went);
  assert.equal(went.defaultPrevented, true);
  assert.deepEqual(page.told("go"), [{ to: "done" }]);
  const dead = click(part(page, { is: ["a[href]", "a"], href: "booking" }));
  page.fire("click", dead);
  page.wait();
  assert.equal(dead.defaultPrevented, true);
  assert.equal(page.told("deadlink").length, 1);
  const own = click(part(page, { is: ["a[href]", "a"], href: "cart" }));
  page.fire("click", own);
  own.preventDefault(); // The script of the screen uses this link for itself.
  page.wait();
  page.fire("click", click(part(page, { is: ["a[href]", "a"], href: "#today" })));
  page.wait();
  assert.equal(page.told("deadlink").length, 1);
  page.fire("muza:go", { detail: "mobile" });
  assert.deepEqual(page.told("go").at(-1), { to: "mobile" });
});
test("on the canvas a screen says nothing about clicks, and its links still open no page", () => {
  const page = open();
  page.told = (type) => page.said.filter((m) => m.muza === type);
  const link = click(part(page, { is: ["a[href]", "a"], href: "booking" }));
  page.fire("click", link);
  page.fire("muza:go", { detail: "mobile" });
  page.wait();
  assert.equal(link.defaultPrevented, true);
  for (const type of ["step", "go", "deadlink"]) assert.deepEqual(page.told(type), []);
});

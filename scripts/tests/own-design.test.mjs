// The Design System of the canvas is in .muza/system, and the canvas has its own code in app/. Here they are compared:
// when only one of them changes, this fails.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as app from "../../app/views.mjs";
import { WORDS } from "../../app/words.mjs";
import * as icons from "../../.muza/system/icon/part.mjs";
import * as status from "../../.muza/system/status/part.mjs";
import * as talk from "../../.muza/system/conversation/part.mjs";
import * as panel from "../../.muza/system/panel/part.mjs";
import * as rules from "../../.muza/system/rules/part.mjs";
import * as bars from "../../.muza/system/toolbar/part.mjs";
import { shortcuts } from "../../.muza/system/shortcuts/part.mjs";

const read = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const T = { ...WORDS.pt, command: "⌘" };
const css = read("app/app.css");
const part = (name) => css.split(/\n(?=\/\* == )/).find((p) => new RegExp(`^/\\* == ${name}[ :]`).test(p))?.replace(/^.*\n/, "").trim();

test("each component has the style that the canvas has", () => {
  const files = { base: "base.css", shell: "canvas/style.css", prototype: "canvas/prototype.css", principles: "rules/style.css" };
  const names = [...css.matchAll(/^\/\* == (\w+)/gm)].map((m) => m[1]);
  assert.ok(names.length > 10);
  for (const name of names) assert.equal(read(`.muza/system/${files[name] || `${name}/style.css`}`).replace('@import "tokens.css";\n', "").trim(), part(name), name);
  assert.equal(read(".muza/system/canvas/geometry.mjs"), read("app/geometry.mjs"));
});

test("the tokens have the values that the canvas has", () => {
  const values = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").split(":root[data-theme=dark]").map((s) => Object.fromEntries([...s.matchAll(/(--[\w-]+):\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()])));
  const own = values(read(".muza/system/tokens.css"));
  values(css.split("/* Text has")[0]).forEach((theme, n) => {
    assert.ok(Object.keys(theme).length > 10);
    for (const [name, value] of Object.entries(theme)) assert.equal(own[n][name], value, name);
  });
});

test("the logo and the icons are the ones of the canvas", () => {
  for (const name of Object.keys(icons.ICONS)) assert.equal(icons.icon(name), app.icon(name), name);
  const inApp = read("app/views.mjs").split("const ICONS = {")[1].split("\n};")[0];
  assert.deepEqual(Object.keys(icons.ICONS).sort(), [...inApp.matchAll(/(?:^|[ ,])(\w+): '</g)].map((m) => m[1]).sort());
  assert.ok(read("app/index.html").includes(icons.LOGO));
  assert.equal(icons.EYE, app.EYE);
});

// The words of the examples change, the pieces do not: here both draw the same data.
const at = "2026-12-28T13:00:00.000Z";
const when = app.moment(at, T);
const said = [{ by: "user", at, text: "a" }, { by: "agent", at, text: "b" }, { by: "user", at, text: "c" }];
const comment = (more = {}) => ({ id: "x1", n: 1, text: "a", created: at, status: "open", placed: true, anchor: "hero", board: "home", boardName: "Home", frameName: "Início", replies: said.slice(1), ...more });
const mine = (more = {}) => ({ where: "Início", anchor: "hero", said: said.map((m) => ({ ...m, at: when })), ...more });
const plain = (html) => html.replace(/\s+/g, " ").replace(/> </g, "><").trim();
const same = (a, b, name) => assert.equal(plain(a), plain(b), name);

test("a conversation is drawn as on the canvas", () => {
  same(talk.thread(mine()), app.thread(comment(), T), "answered");
  same(talk.thread(mine({ said: mine().said.slice(0, 1), editing: 0 })).replace(/(<textarea aria-label="Editar">)a/, "$1"), app.thread(comment({ replies: [] }), T, false, false, 0), "being corrected");
  same(talk.thread(mine({ changed: true })), app.thread(comment({ changed: true }), T), "what changed");
  same(talk.thread(mine({ lost: T.lostPlace })), app.thread(comment({ placed: false }), T), "without a place");
  same(talk.thread(mine({ done: true, closed: T.closedBy.approve })), app.thread(comment({ status: "resolved", closed: "approve" }), T), "resolved");
  same(talk.compose("Início", { after: [{ label: "Menu" }] }), app.compose("Início", T, [{ kind: "click", label: "Menu" }]), "a new one");
});

test("the panel is drawn as on the canvas", () => {
  const entry = { n: 1, board: "Home", screen: "Início", text: "a", when: `${T.agentReplied} ${when}`, on: true };
  same(panel.entries([entry]).replace('data-go-to="1"', 'data-go="x1"'), app.list([comment({ replies: said.slice(1, 2) })], T, "", "x1"), "comments");
  const note = { of: "Início", title: "Menu", trigger: "a", effect: "b", duration: "240ms", curve: "c" };
  same(panel.notes([note], 0).split("</header>")[1], app.notes([note], T, 0), "notes");
  const differences = [{ title: "a", expected: "b", found: "c", anchor: "hero", width: 390, decision: "app" }];
  const calm = (html) => html.replace(/ data-request="[^"]*"/g, " data-request");
  same(calm(panel.audit("Início", { at: when, app: "localhost", differences }, 0).split("</header>")[1]), calm(app.audit({ name: "Início", audit: { at, app: "localhost", differences } }, "Home", T, 0)), "audit");
});

test("the marks, the menus of the prototype and the principles are drawn as on the canvas", () => {
  for (const [state, problems, audit] of [["draft", 0, 0], ["approved", 0, 2], ["changed", 1, 0], ["approved", 3, 1]]) {
    const m = status.markOf({ state, problems, audit });
    assert.deepEqual(m, app.mark(state, { problems, differences: audit }, T));
    same(status.dot(m), app.dot(m));
  }
  const frames = [{ id: "a", port: "Desktop", width: 1440 }, { id: "b", port: "Mobile", width: 390 }];
  same(bars.portList(frames, "b"), app.ports(frames, "b"));
  same(bars.screenList([{ id: "a", name: "Início", state: "approved", only: "Mobile" }], "a"), app.screens([{ id: "a", name: "Início", situation: "approved", problems: [], only: ["Mobile"] }], "a", T));
  const rule = { id: "a", name: "Um", text: "b", from: ["x1"], replaces: [], target: "system/principles/a" };
  const ways = (html) => ({ pins: "", does: html.match(/<div class="does">(.*?)<\/div>/)[1] });
  const own = rules.principles([{ ...rule, state: "draft", open: true, from: [{ id: "x1", board: "Home", text: "a" }] }]);
  same(own.replace("data-go-to=", "data-go="), app.principles({ principles: [{ ...rule, situation: "draft" }], problems: [] }, [comment()], T, { origins: new Set(["a"]), unfolded: false, ways: () => ways(own) }));
});

test("every shortcut has the words of the canvas", () => {
  const words = new Set(Object.values(WORDS.pt).flatMap((v) => (typeof v === "string" ? [v] : typeof v === "object" ? Object.values(v) : [])));
  const names = [...shortcuts().matchAll(/class="key"><span>(.*?)<\/span>/g)].map((m) => m[1]);
  assert.ok(names.length > 15);
  for (const name of names) assert.ok(words.has(name), name);
});

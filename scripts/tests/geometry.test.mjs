import assert from "node:assert/strict";
import test from "node:test";
import { Worker } from "node:worker_threads";
import { ACTS, GAP, LINE, TITLE, actionsAt, apart, areaAt, MOST_STEPS, beside, center, destination, elementAt, fit, fromCenter, inWidth, isMissing, near, partOf, place, pointOf, prototypeSize, regionAt, roomOf, seenOf, spread, toWorld, withStep, zoomAt } from "../../app/geometry.mjs";

const frame = (id, width, height, alternativeOf = "") => ({ id, width, height, alternativeOf });
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("an alternative stays beside the official screen, and one area holds them", () => {
  const { boxes, size, areas } = place([frame("a", 1280, 3000), frame("m", 390, 844), frame("a-b", 1280, 900, "a")]);
  assert.deepEqual([boxes.a.x, boxes["a-b"].x, boxes.m.x], [0, 1280 + GAP, 2560 + 3 * GAP]); // The area takes more room than a screen.
  assert.deepEqual([boxes.a.y, boxes["a-b"].y, boxes.m.y], [0, 0, 0]);
  assert.deepEqual(areas, [{ id: "a", others: 1, x: 0, y: 0, width: 2560 + GAP, height: 3000 }]);
  assert.deepEqual(size, { width: boxes.m.x + 390, height: 3000 });
});

test("many alternatives break into lines inside their area, and nothing else enters it", () => {
  const { boxes, areas } = place([frame("m", 390, 844), frame("a", 1440, 900), ...["b", "c", "d", "e", "f"].map((n) => frame(`a-${n}`, 1440, 900, "a")), frame("z", 390, 844)]);
  const [area] = areas;
  assert.equal(areas.length, 1);
  for (const n of ["a", "a-b", "a-c", "a-d", "a-e", "a-f"]) assert.ok(boxes[n].x >= area.x && boxes[n].y >= area.y && boxes[n].x + 1440 <= area.x + area.width && boxes[n].y + 900 <= area.y + area.height, n);
  for (const n of ["m", "z"]) assert.ok(!overlap(boxes[n], area), n);
  assert.ok(new Set(["a", "a-b", "a-f"].map((n) => boxes[n].y)).size > 1);
});

test("without alternatives there is no area", () => assert.deepEqual(place([frame("a", 1280, 900)]).areas, []));

const VIEW = { width: 1200, height: 800 };
const BAR = { width: 120, height: 36 };
test("the actions stay over the name of the screen, from the left", () => {
  assert.deepEqual(actionsAt({ x: 100, y: 200, width: 600, height: 300 }, BAR, VIEW), { x: 100, y: 132, over: false });
  assert.deepEqual(actionsAt({ x: 100, y: 200, width: 110, height: 300 }, BAR, VIEW), { x: 100, y: 132, over: false }, "a small screen too");
});
test("the actions follow the window when the top or the side of the screen is out of it", () => {
  assert.deepEqual(actionsAt({ x: -300, y: -500, width: 3000, height: 2000 }, BAR, VIEW), { x: 8, y: 8, over: true });
  assert.equal(actionsAt({ x: 1130, y: 200, width: 600, height: 300 }, BAR, VIEW).x, 1072);
});
test("the actions take the place of the name when they would cover it", () => {
  assert.equal(actionsAt({ x: 100, y: 70, width: 110, height: 600 }, BAR, VIEW).over, true);
  assert.equal(actionsAt({ x: 100, y: 76, width: 110, height: 600 }, BAR, VIEW).over, false);
});
test("a screen that is leaving the window takes its actions along", () => {
  assert.equal(actionsAt({ x: 100, y: -290, width: 600, height: 320 }, BAR, VIEW), null);
  assert.equal(actionsAt({ x: -560, y: 200, width: 600, height: 320 }, BAR, VIEW), null);
  assert.equal(actionsAt({ x: 1190, y: 200, width: 600, height: 320 }, BAR, VIEW), null);
});

test("actions go higher when the name of the screen takes two lines", () => {
  const o = { x: 100, y: 200, width: 110, height: 300 };
  assert.equal(actionsAt(o, BAR, VIEW, 44).y, actionsAt(o, BAR, VIEW).y - 16);
});
test("the room of a screen goes to the next one of its line", () => {
  const { boxes } = place([frame("a", 390, 844), frame("b", 390, 1200), frame("c", 5400, 900)]);
  assert.equal(roomOf(boxes, "a"), 390 + GAP);
  assert.equal(roomOf(boxes, "b"), Infinity); // The other one is in the line below.
});
test("of the things that would cover each other, the first ones stay", () => {
  const at = (x, y) => ({ x, y, width: 400, height: 36 });
  assert.deepEqual(apart([at(470, 60), at(240, 90), at(680, 60), at(900, 60), at(470, 200)]), [true, false, false, true, true]);
});
test("marks on the same place stay side by side, and the others do not move", () => {
  assert.deepEqual(spread([{ x: 10, y: 10 }, null, { x: 10, y: 10 }, { x: 200, y: 10 }, { x: 10, y: 10 }], 24), [{ x: 10, y: 10 }, null, { x: 34, y: 10 }, { x: 200, y: 10 }, { x: 58, y: 10 }]);
  const [a, b] = spread([{ x: 471, y: 624 }, { x: 491, y: 639 }], 24);
  assert.deepEqual([a, b], [{ x: 471, y: 624 }, { x: 495, y: 639 }]);
});

test("marks on the same place end apart wherever they are, also when the sum rounds", async () => {
  // In another thread: when this breaks, it never ends.
  const code = `import { spread } from ${JSON.stringify(new URL("../../app/geometry.mjs", import.meta.url).href)};
    import { parentPort } from "node:worker_threads";
    let wrong = 0;
    for (let x = 0; x < 2000; x += 0.1) {
      const [a, b, c] = spread([{ x, y: 5 }, { x, y: 5 }, { x: x + 0.3, y: 9 }], 24).map((p) => p.x).sort((p, q) => p - q);
      if (b - a < 23.99 || c - b < 23.99) wrong += 1;
    }
    parentPort.postMessage(wrong);`;
  const worker = new Worker(new URL(`data:text/javascript,${encodeURIComponent(code)}`));
  let late;
  const wrong = await Promise.race([
    new Promise((resolve, reject) => { worker.once("message", resolve).once("error", reject); }),
    new Promise((resolve) => { late = setTimeout(resolve, 10000, "it never ended"); }),
  ]);
  clearTimeout(late);
  await worker.terminate();
  assert.equal(wrong, 0);
});

test("many screens break into lines, without touching each other", () => {
  const { boxes, size } = place(Array.from({ length: 30 }, (_, i) => frame(`s${i}`, i % 2 ? 390 : 1280, 800 + i * 40)));
  const all = Object.values(boxes);
  assert.ok(new Set(all.map((b) => b.y)).size > 1);
  assert.ok(size.width < 12000, `${size.width}`);
  for (const a of all) for (const b of all) assert.ok(a === b || !overlap(a, b));
});

test("a screen that grows does not change the line of the others", () => {
  const list = (h) => Array.from({ length: 30 }, (_, i) => frame(`s${i}`, 1280, i ? 800 : h));
  const xs = (h) => Object.values(place(list(h)).boxes).map((b) => b.x);
  assert.deepEqual(xs(800), xs(9000));
});

test("an empty board has no size", () => assert.equal(place([]).size, null));

test("zoom keeps the point under the cursor, and has limits", () => {
  const cam = { x: 100, y: 50, z: 0.5 };
  const next = zoomAt(cam, 2, 300, 200);
  assert.equal(next.z, 1);
  assert.deepEqual(toWorld(next, 300, 200), toWorld(cam, 300, 200));
  assert.equal(zoomAt(cam, 1000, 0, 0).z, 4);
  assert.equal(zoomAt(cam, 0.00001, 0, 0).z, 0.02);
});

test("fit shows the whole board and never enlarges it", () => {
  const cam = fit({ width: 4000, height: 2000 }, { width: 1000, height: 800 });
  assert.ok(cam.z < 0.25 && cam.x > 0 && cam.y > 0);
  assert.ok(cam.x + 4000 * cam.z < 1000 && cam.y + 2000 * cam.z < 800);
  assert.equal(fit({ width: 100, height: 100 }, { width: 1000, height: 800 }).z, 1);
});

test("the edge of an area is at the same distance on the four sides, counting its title", () => {
  const box = { x: 0, y: 0, width: 2000, height: 1000 };
  for (const z of [0.18, 0.3, 1]) {
    const cam = { x: 500, y: 400, z };
    const { x, y, width, height } = areaAt(box, cam);
    const side = cam.x - x;
    assert.ok(side >= 8 && side <= 24);
    assert.ok(Math.abs(x + width - (cam.x + 2000 * z) - side) < 1e-9);
    assert.ok(Math.abs(y + height - (cam.y + 1000 * z) - side) < 1e-9);
    assert.ok(Math.abs(cam.y - TITLE - y - side) < 1e-9);
  }
});

test("a board with an area opens with the whole area in the window", () => {
  for (const height of [500, 1500, 4000]) {
    const { size, areas, room, over } = place([frame("a", 1440, height), frame("a-b", 1440, height, "a")]);
    const cam = fit(size, { width: 1200, height: 800 }, over);
    const area = areaAt(areas[0], cam, room);
    assert.ok(area.x >= 0 && area.y - TITLE >= 0 && area.x + area.width <= 1200 && area.y + area.height <= 800 - 54, `${height}`);
  }
});

test("center puts a screen in the middle of the window", () => {
  const cam = center({ x: 500, y: 100, width: 400, height: 300 }, { width: 1000, height: 800 }, 1);
  assert.equal(cam.x + 700 * cam.z, 500);
});

test("near finds the screens around the window", () => {
  const boxes = { a: { x: 0, y: 0, width: 100, height: 100 }, b: { x: 1500, y: 0, width: 100, height: 100 }, c: { x: 9000, y: 0, width: 100, height: 100 } };
  assert.deepEqual(near(boxes, { x: 0, y: 0, z: 1 }, { width: 1000, height: 800 }, 0), ["a"]);
  assert.deepEqual(near(boxes, { x: 0, y: 0, z: 1 }, { width: 1000, height: 800 }, 1), ["a", "b"]);
  assert.deepEqual(near(boxes, { x: 0, y: 0, z: 0.1 }, { width: 1000, height: 800 }, 0), ["a", "b", "c"]);
});

test("a click finds the element painted last at that point, or the whole screen", () => {
  const places = [["page", 0, 0, 1000, 800], ["card", 100, 100, 300, 200], ["cta", 120, 200, 80, 40], ["menu", 150, 210, 200, 200]];
  assert.equal(elementAt(places, 110, 110), "card");
  assert.equal(elementAt(places, 125, 205), "cta");
  assert.equal(elementAt(places, 160, 220), "menu");
  assert.equal(elementAt(places.slice(1), 900, 700), "");
});
test("the part of an element that something cuts is not there to click, to outline or to pin", () => {
  const box = { x: 100, y: 0, width: 1000, height: 800 };
  // A picture that goes from above the screen to below the header, cut by the area where it scrolls.
  const places = [["header", 0, 0, 1000, 40], ["picture", 50, -700, 900, 800, 50, 40, 900, 60]];
  assert.equal(elementAt(places, 200, 20), "header");
  assert.equal(elementAt(places, 200, 60), "picture");
  assert.deepEqual(seenOf(places, box, "picture"), { x: 150, y: 40, width: 900, height: 60 });
  assert.deepEqual(seenOf(places, box, "header"), { x: 100, y: 0, width: 1000, height: 40 });
  assert.equal(seenOf(places, box, "gone"), null);
  assert.deepEqual(pointOf(places, box, "picture", [0, 0]), { x: 150, y: 40 });
  // The part is of the whole element, so the comment stays in place when the area scrolls.
  assert.deepEqual(partOf(places, box, "picture", 50, 60), [0, 0.95]);
});
test("the point of a comment is a part of its element, and comes back to the same place at any size", () => {
  const box = { x: 500, y: 40, width: 1000, height: 800 };
  const places = [["cta", 120, 200, 80, 40]];
  const at = partOf(places, box, "cta", 140, 230);
  assert.deepEqual(at, [0.25, 0.75]);
  assert.deepEqual(pointOf(places, box, "cta", at), { x: 640, y: 270 });
  assert.deepEqual(pointOf([["cta", 0, 0, 200, 100]], box, "cta", at), { x: 550, y: 115 });
  assert.deepEqual(pointOf(places, box, "", partOf(places, box, "", 250, 400)), { x: 750, y: 440 });
  assert.equal(pointOf(places, box, "gone", at), null);
  // An element that goes beyond the screen keeps its pin on the screen.
  assert.deepEqual(pointOf([["wide", 900, 0, 600, 10]], box, "wide", [1, 0]), { x: 1500, y: 40 });
});
test("a box opens beside its point and never leaves the window", () => {
  const view = { width: 1000, height: 700 };
  assert.deepEqual(beside({ x: 200, y: 300 }, { width: 300, height: 200 }, view), { x: 234, y: 266 });
  assert.equal(beside({ x: 900, y: 300 }, { width: 300, height: 200 }, view).x, 590);
  for (const p of [{ x: -50, y: -50 }, { x: 990, y: 690 }, { x: 160, y: 400 }]) {
    const at = beside(p, { width: 300, height: 200 }, { width: 330, height: 700 });
    assert.ok(at.x >= 8 && at.x + 300 <= 330 && at.y >= 8 && at.y + 200 <= 700, JSON.stringify(at));
  }
});
test("an element is only missing after the screen finished entering", () => {
  const places = [["title", 0, 0, 10, 10]];
  assert.equal(isMissing(places, "late", true), false, "it may still appear");
  assert.equal(isMissing(places, "late", false), true);
  assert.equal(isMissing(places, "title", false), false);
  assert.equal(isMissing(undefined, "late", false), false, "the screen did not say anything yet");
  assert.equal(isMissing(places, "", false), false, "a comment on the whole screen always has a place");
});

test("in the prototype a screen has its real size, and only shrinks when the window is narrower", () => {
  const room = { width: 1440, height: 900 };
  assert.deepEqual(prototypeSize({ width: 1280, view: 800, fixed: false }, room), { width: 1280, height: 900, scale: 1 });
  const covered = prototypeSize({ width: 1440, view: 800, fixed: false }, { width: 1096, height: 900 });
  assert.equal(covered.scale, 1096 / 1440);
  assert.ok(covered.height * covered.scale >= 900 && covered.height * covered.scale < 901, "it fills the height of the window");
  assert.equal(prototypeSize({ width: 1440, view: 800, fixed: false }, { width: 800, height: 700 }).scale, 800 / 1440);
});
test("a phone has the height of a phone, or of the window when that is less", () => {
  const phone = (over, height) => prototypeSize({ width: 390, view: 844, fixed: false, ...over }, { width: 1440, height }).height;
  assert.equal(phone({}, 900), 844);
  assert.equal(phone({ view: 700, fixed: true }, 900), 700);
  assert.equal(phone({}, 600), 600);
});
test("a link leads to the screen that it names, in the size on the window", () => {
  const screens = [{ id: "desktop", width: 1280, page: "book.html" }, { id: "mobile", width: 390, page: "book.html" }, { id: "done", width: 1280, page: "done.html" }, { id: "done-m", width: 390, page: "done-m.html" }, { id: "mobile-b", width: 390, page: "book.html", alternativeOf: "mobile" }];
  const [desktop, mobile] = screens;
  const to = (ids, from) => destination(ids, from, screens)?.id;
  assert.equal(to(["done"], desktop), "done");
  assert.equal(to(["done"], mobile), "done", "one name, with no other size of that page");
  assert.equal(to(["done", "done-m"], mobile), "done-m");
  assert.equal(to(["done", "done-m"], desktop), "done");
  assert.equal(to(["desktop"], { width: 390 }), "mobile", "the same page in the size on the window");
  assert.equal(to(["nothing"], desktop), undefined);
  assert.equal(to(["nothing", "done"], mobile), "done");
});
test("the steps count what repeats and keep the last ones", () => {
  const click = (label) => ({ kind: "click", name: label, label });
  const fill = { kind: "fill", name: "email", label: "Email" };
  const all = [click("Menu"), click("Menu"), fill, fill, click("Send")].reduce(withStep, []);
  assert.deepEqual(all.map((s) => [s.label, s.times]), [["Menu", 2], ["Email", 1], ["Send", 1]]);
  const many = Array.from({ length: 30 }, (_, i) => click(`b${i}`)).reduce(withStep, []);
  assert.equal(many.length, MOST_STEPS);
  assert.equal(many.at(-1).label, "b29");
});
test("each option of a proposal has its area, also with one screen", () => {
  const { areas, boxes } = place([frame("a", 390, 844), frame("b", 390, 844), frame("c", 390, 844)], [["a", "b"], ["c"]]);
  assert.deepEqual(areas.map((a) => [a.group, a.width]), [[0, 390 * 2 + GAP], [1, 390]]);
  assert.equal(boxes.c.x - boxes.b.x - 390, GAP * 3);
});

test("the areas of a board never cover each other, at any zoom", () => {
  const options = Array.from({ length: 7 }, (_, n) => [`d${n}`, `m${n}`]);
  const small = Array.from({ length: 30 }, (_, n) => [`s${n}`]);
  const boards = [
    place(options.flatMap(([d, m], n) => [frame(d, 1440, 900 + n * 500), frame(m, 390, 844 + n * 700)]), options),
    place(small.map(([id]) => frame(id, 390, 200)), small),
    place(Array.from({ length: 8 }, (_, n) => [frame(`a${n}`, 1440, 900), frame(`b${n}`, 1440, 1200, `a${n}`)]).flat()),
  ];
  for (const { areas, room } of boards) {
    assert.ok(areas.length > 1);
    for (let z = 0.02; z <= 4; z *= 1.07) {
      const shown = areas.map((a) => areaAt(a, { x: 13, y: -40, z }, room)).map((r) => (r.level === "none" ? r : { ...r, y: r.y - TITLE, height: r.height + TITLE }));
      shown.forEach((a, n) => shown.slice(n + 1).forEach((b) => assert.ok(!overlap(a, b), `zoom ${z}`)));
    }
  }
});

test("a proposal opens with the name and the actions of each option over its line, inside the window", () => {
  for (const region of [false, true]) {
    const { size, areas, room, over } = place([frame("a", 390, 844), frame("b", 390, 844)].map((f) => ({ ...f, region })), [["a"], ["b"]]);
    for (const height of [600, 900]) for (const a of areas) assert.ok(areaAt(a, fit(size, { width: 1200, height }, over), room).y - TITLE - ACTS >= 0);
  }
});
test("an area gives up the names of its screens first, and then its own", () => {
  const { room } = place([frame("a", 1440, 900), frame("b", 1440, 900)], [["a"], ["b"]]);
  const at = (z) => areaAt({ x: 0, y: 0, width: 1440, height: 900 }, { x: 0, y: 0, z }, room);
  assert.deepEqual([1, 0.2, 0.12, 0.08, 0.04, 0.02].map((z) => at(z).level), ["full", "full", "full", "name", "none", "none"]);
  assert.deepEqual([at(0.2).head, at(0.08).head], [TITLE, 0]);
});

test("the screens load from the middle of the window to the outside", () => {
  const box = (x) => ({ x, y: 0, width: 100, height: 100 });
  const boxes = { left: box(0), middle: box(450), right: box(700), far: box(2000) };
  assert.deepEqual(fromCenter(boxes, { x: 0, y: 0, z: 1 }, { width: 1000, height: 100 }, ["far", "left", "right", "middle"]), ["middle", "right", "left", "far"]);
});

const wide = (set, height = 900, more = {}) => [1440, 820, 390].map((width, n) => ({ ...frame(n ? `${set}@${width}` : set, width, height * (n + 1)), set, region: true, ...more }));
test("the widths of a screen stay side by side, in a region of their own", () => {
  const { boxes, sets, areas } = place([...wide("a"), ...wide("b"), frame("old", 1280, 800)]);
  assert.deepEqual([boxes.a.x, boxes["a@820"].x, boxes["a@390"].x], [0, 1440 + GAP, 2260 + 2 * GAP]);
  assert.deepEqual(sets.a, { x: 0, y: 0, width: 2650 + 2 * GAP, height: 2700, region: true });
  assert.deepEqual(areas.map((a) => a.region), ["a", "b"], "the one with a width of its own has no region");
  for (const n of ["b", "b@820", "b@390", "old"]) assert.ok(!overlap(boxes[n], sets.a), n);
});
test("an alternative in all the widths stays with its official screen", () => {
  const { sets, areas } = place([...wide("a").slice(1), ...wide("a-b", 900, { alternativeOf: "a" }).slice(1)]);
  assert.deepEqual(areas.map((a) => [a.id, a.others]), [["a", 1]]);
  assert.equal(sets["a-b"].x, sets.a.width + 2 * GAP);
});
test("the regions and the names over them never cover each other, at any zoom", () => {
  const { areas, room } = place(Array.from({ length: 9 }, (_, n) => wide(`s${n}`, 400 + n * 300)).flat());
  assert.ok(new Set(areas.map((a) => a.y)).size > 1);
  for (let z = 0.02; z <= 4; z *= 1.07) {
    const shown = areas.map((a) => {
      const r = regionAt(a, { x: 13, y: -40, z }, room);
      return r.level === "none" ? r : { ...r, y: r.y - 28, height: r.height + 28 };
    });
    shown.forEach((a, n) => shown.slice(n + 1).forEach((b) => assert.ok(!overlap(a, b), `zoom ${z}`)));
  }
});
test("a board with regions opens with the name, the actions and the whole region in the window", () => {
  for (const height of [300, 900, 3000]) {
    const { size, areas, room, over } = place(wide("a", height));
    const cam = fit(size, VIEW, over);
    const r = regionAt(areas[0], cam, room);
    assert.ok(r.y - 28 - 40 >= 8 && r.x >= 0 && r.x + r.width <= VIEW.width && r.y + r.height <= VIEW.height - 54, `${height}`);
  }
});
test("a link stays in the width that was chosen, also after a screen that only has another one", () => {
  const screens = [...wide("home", 900, { screen: "home", page: "home.html" }), { ...frame("menu", 390, 844), set: "menu", region: true, screen: "menu", page: "home.html" }];
  assert.equal(destination(["home"], { width: 390 }, screens).id, "home@390");
  assert.equal(destination(["menu"], { width: 1440 }, screens).id, "menu", "not the other screen of the same file");
  assert.equal(destination(["home"], { width: 1440 }, screens).id, "home");
  assert.equal(inWidth(screens, "home@390", { width: 800 }).id, "home@820");
  assert.equal(inWidth(screens.map((s) => ({ ...s, region: true })), "home", { width: 1280, chosen: 390 }).id, "home@390", "a screen of one width in between does not change the choice");
});

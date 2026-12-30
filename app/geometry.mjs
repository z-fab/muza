// Where each screen stays and what the window shows. No page here, so that it can be tested alone.
// A camera is { x, y, z }: the place of the corner of the world in the window, and the zoom.
export const GAP = 96;
export const LINE = 360; // Room for the names, also when the zoom is small.
export const HEAD = 68; // Pixels over the screens of an area: its title, the names and the actions.
export const MIN = 0.02;
export const MAX = 4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const PORT = 32; // The width of a screen, over it.
export const TITLE = 28; // The name of a screen, over it or over its region.
export const ACTS = 40; // The actions, over the name.

// The width decides the lines, never the height: a screen that loads and grows only pushes the ones below.
// The same screen in each width is a set, side by side, with a region around it when it has "region".
// An official screen and its alternatives are one piece, side by side, and "areas" says where each piece is.
// In a proposal each option is a piece with its own area: "groups" are the ids of each one.
export function place(frames, groups = null) {
  const [boxes, sets, areas] = [{}, {}, []];
  const nameOf = (f) => f.set ?? f.id;
  const ids = new Set(frames.map(nameOf));
  const pieces = groups ? groups.map((g) => g.map((id) => frames.find((f) => f.id === id)).filter(Boolean)) : [...new Set(frames.filter((f) => !ids.has(f.alternativeOf)).map(nameOf))].map((id) => [...frames.filter((f) => nameOf(f) === id), ...frames.filter((o) => o.alternativeOf === id && nameOf(o) !== id)]);
  const total = frames.reduce((sum, f) => sum + f.width + GAP, 0);
  const across = GAP * (groups ? 3 : 2); // Between an area and what is next to it, and between two lines with areas.
  // What stays over the screens of an area, and over the first line of the board.
  const ports = frames.some((f) => f.region);
  const plain = groups !== null || frames.some((f) => ids.has(f.alternativeOf));
  const head = HEAD + (groups || !plain ? 0 : ACTS) + (plain && ports ? PORT : 0);
  const down = LINE * 1.7 * (head / HEAD);
  const most = Math.max(5600, Math.sqrt(total * 4300));
  // Puts things in lines from a corner, and says how much room they took.
  const lines = (list, left, top, put) => {
    let [x, y, tall, width, last] = [0, 0, 0, 0, null];
    for (const o of list) {
      if (last) x += o.area || last.area ? across : o.many || last.many ? GAP * 2 : GAP;
      if (x && x + o.width > most) {
        y += tall + (list.some((i) => i.area) ? down : LINE);
        x = tall = 0;
      }
      put(o, left + x, top + y);
      width = Math.max(width, x + o.width);
      tall = Math.max(tall, o.height);
      x += o.width;
      last = o;
    }
    return { width, height: y + tall };
  };
  const measured = (o, list) => ({ ...o, list, ...lines(list, 0, 0, () => {}) });
  const units = pieces.map((list, group) => {
    const own = [...Map.groupBy(list, nameOf)].map(([id, same]) => measured({ id, many: same.length > 1, region: Boolean(same[0].region) }, same));
    return measured({ group, area: groups !== null || own.length > 1 || Boolean(own[0]?.region) }, own); // An area needs room around it.
  }).filter((u) => u.list.length);
  const size = lines(units, 0, 0, (u, x, y) => {
    lines(u.list, x, y, (set, left, top) => {
      sets[set.id] = { x: left, y: top, width: set.width, height: set.height, region: set.region };
      lines(set.list, left, top, (f, l, t) => { boxes[f.id] = { x: l, y: t, width: f.width, height: f.height }; });
    });
    if (u.area) areas.push({ ...(groups ? { group: u.group } : u.list.length > 1 ? { id: u.list[0].id, others: u.list.length - 1 } : { region: u.list[0].id }), x, y, width: u.width, height: u.height });
  });
  const over = plain && areas.length ? head + 32 : ports ? 16 + PORT - 4 + TITLE + ACTS + 8 : 84;
  return { boxes, sets, areas, room: { across, down, head }, over, size: frames.length ? size : null };
}
// The edge of an area in the window: the same distance on the four sides, less when everything is small.
// The screens stay where they are and the space between two areas shrinks with the zoom, so the edge and the head
// only take what there is of it ("room", in the world). "level" is what still fits in the head.
const NAME = 18; // Pixels of the letter and the name alone.
const APART = 3;
export function areaAt(o, cam, room = { across: Infinity, down: Infinity }) {
  const side = Math.max(0, Math.min(clamp(GAP * cam.z, 8, 24), (room.across * cam.z - APART) / 2));
  const most = room.head ?? HEAD;
  const free = Math.max(0, Math.min(most, room.down * cam.z - 2 * side - APART));
  const level = free === most ? "full" : free >= NAME ? "name" : "letter";
  const head = level === "name" ? Math.min(free, NAME + 6) : level === "letter" ? 0 : most;
  return { x: cam.x + o.x * cam.z - side, y: cam.y + o.y * cam.z - head - side, width: o.width * cam.z + 2 * side, height: o.height * cam.z + head + 2 * side, side, head, level };
}
// The same for the region of a screen in all its widths. Its name stays over it, and the widths inside. With no room for
// them the widths leave first, and then the name.
export function regionAt(o, cam, room) {
  const side = Math.max(0, Math.min(clamp((GAP / 2) * cam.z, 6, 16), (room.across * cam.z - APART) / 2));
  const free = room.down * cam.z - 2 * side - APART;
  const level = free >= PORT + TITLE ? "full" : free >= TITLE ? "name" : "none";
  const head = level === "full" ? PORT - 4 : 0;
  return { x: cam.x + o.x * cam.z - side, y: cam.y + o.y * cam.z - head - side, width: o.width * cam.z + 2 * side, height: o.height * cam.z + head + 2 * side, side, head, level };
}
// How far a screen can go to its right, in the world, before the next one of its line.
export function roomOf(boxes, id) {
  const o = boxes[id];
  return Math.min(...Object.values(boxes).filter((b) => b.x > o.x && b.y < o.y + o.height && b.y + b.height > o.y).map((b) => b.x - o.x));
}
// Which boxes stay when some would cover others: the first ones of the list win.
export function apart(boxes, gap = 4) {
  const kept = [];
  return boxes.map((a) => {
    const free = kept.every((b) => a.x >= b.x + b.width + gap || b.x >= a.x + a.width + gap || a.y >= b.y + b.height + gap || b.y >= a.y + a.height + gap);
    if (free) kept.push(a);
    return free;
  });
}
// Marks of one size that would cover each other go to the right, one beside the other.
export function spread(points, size) {
  const kept = [];
  return points.map((p) => {
    if (!p) return p;
    let { x } = p;
    // Compared with the same sum that moves it: a difference may round to less than the size, and it would never end.
    for (let hit; (hit = kept.find((k) => x < k.x + size && k.x < x + size && Math.abs(k.y - p.y) < size)); ) x = hit.x + size;
    kept.push({ ...p, x });
    return kept.at(-1);
  });
}
// Where the actions of a screen go: over its name, from the left, and at the edge of the window when that is out of it.
// All in the pixels of the window. "name" is the height of the name.
export function actionsAt(o, bar, view, name = TITLE) {
  if (Math.min(o.x + o.width, view.width - 8) - Math.max(o.x, 0) < 60 || o.y + o.height < bar.height + 16 || o.y > view.height) return null;
  const y = o.y - name - ACTS;
  return { x: Math.max(8, Math.min(o.x, view.width - 8 - bar.width)), y: Math.max(8, y), over: y < 8 };
}

export const toWorld = (cam, x, y) => ({ x: (x - cam.x) / cam.z, y: (y - cam.y) / cam.z });
export function zoomAt(cam, factor, x, y) {
  const z = clamp(cam.z * factor, MIN, MAX);
  return { z, x: x - ((x - cam.x) * z) / cam.z, y: y - ((y - cam.y) * z) / cam.z };
}
export function center(box, view, z) {
  return { z, x: view.width / 2 - (box.x + box.width / 2) * z, y: view.height / 2 - (box.y + box.height / 2) * z };
}
// Room for the name and the actions above each screen, and for the bar below.
export function fit(size, view, over = 84) {
  const z = clamp(Math.min((view.width - 96) / size.width, (view.height - over - (over > 84 ? 84 : 66)) / size.height), MIN, 1);
  return { z, x: (view.width - size.width * z) / 2, y: Math.max(over, (view.height - 50 - size.height * z) / 2 + 14) };
}
// The screens that touch the window grown by "margin" windows on each side.
export function near(boxes, cam, view, margin) {
  const a = toWorld(cam, -view.width * margin, -view.height * margin);
  const b = toWorld(cam, view.width * (1 + margin), view.height * (1 + margin));
  return Object.keys(boxes).filter((id) => {
    const o = boxes[id];
    return o.x < b.x && o.x + o.width > a.x && o.y < b.y && o.y + o.height > a.y;
  });
}

// The same screens, from the closest to the middle of the window to the farthest.
export function fromCenter(boxes, cam, view, ids) {
  const c = toWorld(cam, view.width / 2, view.height / 2);
  const away = (o) => Math.hypot(Math.max(o.x - c.x, 0, c.x - o.x - o.width), Math.max(o.y - c.y, 0, c.y - o.y - o.height));
  return ids.map((id) => [id, away(boxes[id])]).sort((a, b) => a[1] - b[1]).map(([id]) => id);
}

// Where the elements of a screen are, as the screen says: [name, x, y, width, height], in the order they are painted.
// When something cuts the element, four more numbers say which part of it is seen.
const seen = (o) => (o.length > 5 ? o.slice(5) : o.slice(1));
export const elementAt = (places, x, y) => places.findLast((o) => {
  const [left, top, width, height] = seen(o);
  return x >= left && x <= left + width && y >= top && y <= top + height;
})?.[0] || "";
export function boxOf(places, box, name) {
  const p = name ? places.find((o) => o[0] === name) : ["", 0, 0, box.width, box.height];
  return p ? { x: box.x + p[1], y: box.y + p[2], width: p[3], height: p[4] } : null;
}
export function seenOf(places, box, name) {
  const p = name ? places.find((o) => o[0] === name) : ["", 0, 0, box.width, box.height];
  if (!p) return null;
  const [x, y, width, height] = seen(p);
  return { x: box.x + x, y: box.y + y, width, height };
}
// An element that is not in the list is only missing when the screen has finished entering.
export const isMissing = (places, name, entering) => name !== "" && !entering && !!places?.every((o) => o[0] !== name);
// A comment keeps its point as a part of the element, so that it follows the element at any size.
export function partOf(places, box, name, x, y) {
  const o = boxOf(places, { ...box, x: 0, y: 0 }, name);
  return [clamp((x - o.x) / (o.width || 1), 0, 1), clamp((y - o.y) / (o.height || 1), 0, 1)];
}
export function pointOf(places, box, name, [px, py]) {
  const o = boxOf(places, box, name);
  if (!o) return null;
  const s = seenOf(places, box, name);
  return { x: clamp(clamp(o.x + o.width * px, s.x, s.x + s.width), box.x, box.x + box.width), y: clamp(clamp(o.y + o.height * py, s.y, s.y + s.height), box.y, box.y + box.height) };
}
// The corner of a box that opens next to a point of the window, above the bar when there is room.
export function beside(point, box, view) {
  let x = point.x + 34;
  let y = point.y - 34;
  if (x + box.width > view.width - 8) x = point.x - box.width - 10;
  if (x < 8) {
    x = point.x - box.width / 2;
    y = point.y + 12;
  }
  const last = view.height > box.height + 140 ? view.height - box.height - 62 : view.height - box.height - 8;
  return { x: clamp(x, 8, Math.max(8, view.width - box.width - 8)), y: clamp(y, 8, Math.max(8, last)) };
}

/* the prototype: one screen in its real size, in the whole window */
const PHONE = 600;
export function prototypeSize({ width, view, fixed }, room) {
  const scale = Math.min(1, room.width / width);
  const window = Math.ceil(room.height / scale);
  return { width, height: width < PHONE ? Math.min(fixed ? view : 844, window) : window, scale };
}
// Where a link leads: the ids it names, and the screen of the board that suits the size on the window.
const setOf = (s) => s.set ?? s.id;
const nearest = (list, width) => list.reduce((a, b) => (Math.abs(b.width - width) < Math.abs(a.width - width) ? b : a));
// The width that the user chose holds for the screens that have several, whatever a screen of one width did in between.
export const inWidth = (screens, id, { width, chosen = width }) => {
  const own = screens.filter((s) => setOf(s) === setOf(screens.find((o) => o.id === id)));
  return nearest(own, own[0]?.region ? chosen : width);
};
export function destination(ids, current, screens) {
  // An alternative links to the names of its board, and in a proposal the other alternatives are there for them.
  const named = ids.map((id) => screens.find((s) => s.id === id || s.screen === id) || screens.find((s) => s.alternativeOf === id)).filter(Boolean).map((s) => inWidth(screens, s.id, current));
  if (named.length > 1) return nearest(named, current.width);
  const [one] = named;
  if (!one || one.width === current.width || one.region) return one || null; // One with a region is already in all its widths.
  return screens.find((s) => s.page === one.page && s.width === current.width && !s.alternativeOf) || one;
}
// The steps since the screen opened: the last ones, with a repeated one counted.
export const MOST_STEPS = 20;
export function withStep(steps, { kind, name, label }) {
  const last = steps.at(-1);
  if (last?.kind === kind && last.name === name && last.label === label) return kind === "fill" ? steps : [...steps.slice(0, -1), { ...last, times: last.times + 1 }];
  return [...steps, { kind, name, label, times: 1 }].slice(-MOST_STEPS);
}

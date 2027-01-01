// What a person may not notice in a picture: a text that is cut, and one that is hard to read. When it is not sure, it
// says nothing: a false warning teaches to ignore the others.
const MOST = 5;

// Runs inside the screen, when nothing is moving any more.
export const textsOf = (name) => `(() => {
  const root = ${name ? `[...document.querySelectorAll("[data-mk]")].find((x) => x.dataset.mk === ${JSON.stringify(name)} && x.getClientRects().length && getComputedStyle(x).visibility !== "hidden")` : "document.body"};
  const cut = [], faint = [];
  if (!root) return { cut, faint };
  const styles = new Map();
  const css = (e) => styles.get(e) || (styles.set(e, getComputedStyle(e)), styles.get(e));
  const where = (e) => e.closest("[data-mk]")?.dataset.mk || e.tagName.toLowerCase() + (e.classList[0] ? "." + e.classList[0] : "");
  const short = (t) => { const s = t.replace(/\\s+/g, " ").trim(); return s.length > 30 ? s.slice(0, 29) + "…" : s; };
  const FIELD = 'input:not([type=button],[type=submit],[type=reset],[type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=image],[type=hidden]),textarea,select';
  const moving = new Set(document.getAnimations().filter((a) => a.playState === "running").map((a) => a.effect?.target));

  const ink = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const colors = new Map();
  const rgba = (c) => {
    if (!colors.has(c)) {
      ink.clearRect(0, 0, 1, 1);
      ink.fillStyle = "#000";
      ink.fillStyle = c;
      ink.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
      colors.set(c, [r, g, b, a / 255]);
    }
    return colors.get(c);
  };
  const over = ([r, g, b, a], [x, y, z, k]) => {
    const all = a + k * (1 - a);
    return all ? [...[[r, x], [g, y], [b, z]].map(([m, n]) => (m * a + n * k * (1 - a)) / all), all] : [0, 0, 0, 0];
  };
  const light = (c) => c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const scheme = css(document.documentElement).colorScheme;
  const dark = /dark/.test(scheme) && (!/light/.test(scheme) || matchMedia("(prefers-color-scheme: dark)").matches);
  const paper = dark ? [18, 18, 18, 1] : [255, 255, 255, 1];
  // What the colors of the background do not tell.
  const odd = (s) => s.backgroundImage !== "none" || s.mixBlendMode !== "normal" || s.filter !== "none" || s.backdropFilter !== "none" || s.maskImage !== "none";
  const paints = (e) => e.matches("img,video,canvas,picture,iframe,object") || !!e.closest("svg") || css(e).backgroundImage !== "none" || rgba(css(e).backgroundColor)[3] > 0;
  const layer = (e) => ["::before", "::after"].some((p) => {
    const s = getComputedStyle(e, p);
    return !["none", "normal"].includes(s.content) && /absolute|fixed/.test(s.position) && s.display !== "none" && +s.opacity > 0 && (s.backgroundImage !== "none" || rgba(s.backgroundColor)[3] > 0);
  });
  const readable = (e, at) => {
    const s = css(e);
    let text = rgba(s.webkitTextFillColor || s.color);
    if (text[3] < 0.05) return null;
    let back = [0, 0, 0, 0];
    let solid = null;
    for (let p = e; p; p = p.parentElement) {
      const t = css(p);
      if (odd(t) || layer(p)) return null;
      const color = rgba(t.backgroundColor);
      text = over(text, color);
      back = over(back, color);
      if (color[3] === 1 && !solid) solid = p;
      text = [...text.slice(0, 3), text[3] * t.opacity];
      back = [...back.slice(0, 3), back[3] * t.opacity];
      if (back[3] > 0.999) break;
    }
    // Something else between the text and its background, or over it.
    for (const o of document.elementsFromPoint(at.x, at.y)) {
      if (o === solid) break;
      if (!o.contains(e) && !e.contains(o) && paints(o)) return null;
    }
    const [a, b] = [light(over(text, paper)), light(over(back, paper))].sort((m, n) => n - m);
    const size = parseFloat(s.fontSize);
    return { ratio: (a + 0.05) / (b + 0.05), least: size >= 24 || (size >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5 };
  };

  for (const e of [root, ...root.querySelectorAll("*")]) {
    if (e.closest("svg") || e.matches("script,style,noscript,option") || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const field = e.matches(FIELD);
    const own = field ? [] : [...e.childNodes].filter((n) => n.nodeType === 3 && /[\\p{L}\\p{N}]/u.test(n.data));
    const text = field ? (e.matches("select") ? e.selectedOptions[0]?.text : e.value) || "" : own.map((n) => n.data).join(" ");
    if (!text.trim()) continue;
    const s = css(e);
    const size = parseFloat(s.fontSize);
    if (size < 2) continue;
    const rects = field ? [e.getBoundingClientRect()] : own.flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()]; }).filter((r) => r.width && r.height);
    if (!rects.length) continue;
    const all = { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
    const seen = { ...all };
    let [free, lost, tall, hidden, loose] = [{ x: false, y: false }, 0, 0, false, ""];
    for (let p = e; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const t = css(p);
      // For who listens to the page: nobody sees it.
      if (t.clip !== "auto" || /^inset\\((?:[5-9]\\d|100)(?:\\.\\d+)?%/.test(t.clipPath) || moving.has(p)) { hidden = true; break; }
      const [x, y] = [t.overflowX, t.overflowY];
      // What is placed apart is not cut by the blocks between it and the one it is placed in.
      const holds = !loose || (loose === "absolute" ? t.position !== "static" || t.transform !== "none" : t.transform !== "none");
      if (holds) {
        loose = "";
        const b = p.getBoundingClientRect();
        const [l, u] = [b.left + p.clientLeft, b.top + p.clientTop];
        const [r, d] = [l + (p.clientWidth || b.width), u + (p.clientHeight || b.height)];
        if (/hidden|clip/.test(x + y) && (b.width <= 2 || b.height <= 2)) { hidden = true; break; }
        if (/auto|scroll/.test(x)) free.x = true;
        if (/auto|scroll/.test(y)) free.y = true;
        if (x !== "visible") {
          if (!free.x && t.textOverflow === "clip") lost = Math.max(lost, all.right - r, l - all.left);
          seen.left = Math.max(seen.left, l); seen.right = Math.min(seen.right, r);
        }
        if (y !== "visible") {
          if (!free.y && t.webkitLineClamp === "none") tall = Math.max(tall, all.bottom - d, u - all.top);
          seen.top = Math.max(seen.top, u); seen.bottom = Math.min(seen.bottom, d);
        }
      }
      if (/absolute|fixed/.test(t.position)) loose = t.position;
    }
    seen.left = Math.max(seen.left, 0); seen.right = Math.min(seen.right, innerWidth);
    seen.top = Math.max(seen.top, 0); seen.bottom = Math.min(seen.bottom, innerHeight);
    // All of it out of sight is something closed, not cut.
    if (hidden || seen.right - seen.left < 2 || seen.bottom - seen.top < 2) continue;
    if (field) [lost, tall] = [e.matches("input") && s.textOverflow === "clip" ? e.scrollWidth - e.clientWidth : 0, 0];
    // The box of the letters is a little taller than what is drawn.
    if (lost > 2) cut.push({ where: where(e), text: e.type === "password" ? "" : short(text), px: Math.round(lost), side: "wide" });
    else if (tall > size * 0.35) cut.push({ where: where(e), text: short(text), px: Math.round(tall), side: "tall" });
    if (e.closest(':disabled,[aria-disabled="true"],[inert]') || e.closest("label")?.control?.disabled) continue;
    const first = field ? seen : rects.find((r) => r.right > seen.left && r.left < seen.right && r.bottom > seen.top && r.top < seen.bottom);
    if (!first) continue;
    const at = { x: (Math.max(first.left, seen.left) + Math.min(first.right, seen.right)) / 2, y: (Math.max(first.top, seen.top) + Math.min(first.bottom, seen.bottom)) / 2 };
    const r = readable(e, at);
    if (r && r.ratio < r.least) faint.push({ where: where(e), text: e.type === "password" ? "" : short(text), ...r });
  }
  return { cut, faint };
})()`;

// One line for each element and measure, the worst first.
export function tellTexts({ cut, faint }) {
  const said = (t) => (t.text ? `"${t.text}", in ${t.where}` : t.where);
  // Cut, never rounded up: 4.49 is not 4.5.
  const ratio = (n) => (Math.floor(n * 100) / 100).toFixed(2);
  const lines = (list, key, line, rest) => {
    const groups = new Map();
    for (const t of list) groups.set(key(t), [...(groups.get(key(t)) || []), t]);
    const all = [...groups.values()];
    return [...all.slice(0, MOST).map(([t, ...more]) => line(t) + (more.length ? ` The same in ${more.length} more there.` : "")), ...(all.length > MOST ? [rest(all.length - MOST)] : [])];
  };
  return [
    ...lines(cut.sort((a, b) => b.px - a.px), (t) => `${t.where} ${t.side} ${t.px}`, (t) => `Text cut by ${t.px} px${t.side === "tall" ? " of its height" : ""}: ${said(t)}.`, (n) => `And ${n} more texts that are cut.`),
    ...lines(faint.sort((a, b) => a.ratio / a.least - b.ratio / b.least), (t) => `${t.where} ${ratio(t.ratio)}`, (t) => `Contrast of ${ratio(t.ratio)}:1, and the least is ${t.least}:1: ${said(t)}.`, (n) => `And ${n} more texts with low contrast.`),
  ];
}

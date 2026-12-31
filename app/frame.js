// Runs inside each screen, before its own scripts. It tells the page how tall the screen is, where its elements
// are and what broke. In the prototype ("live") it also tells where a link goes, what the user did and the shortcuts.
(() => {
  const say = (type, data) => parent.postMessage({ muza: type, ...data }, "*");
  const every = (type, run) => addEventListener(type, run, true);
  // The theme of this screen. The CSS already comes in it, and here are the scripts and what the browser draws by itself.
  const theme = document.currentScript?.dataset.theme;
  if (theme) {
    const html = document.documentElement;
    const paint = () => html.style.setProperty("color-scheme", ["light", "dark"].includes(html.dataset.theme) ? html.dataset.theme : theme);
    html.dataset.theme = theme;
    paint();
    // A screen can have its own button of the theme.
    new MutationObserver(paint).observe(html, { attributeFilter: ["data-theme"] });
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => match(String(query).replace(/\(\s*prefers-color-scheme\s*(?::\s*([\w-]+)\s*)?\)/gi, (_, asked) => (!asked || asked.toLowerCase() === theme ? "(min-width:0px)" : "(max-width:0px)")));
  }
  let live = window.name.includes("live");
  let slow = window.name.includes("slow");

  /* how tall it is */
  let told = 0;
  let view = innerHeight;
  let chased = 0;
  const measure = () => {
    const html = document.documentElement;
    const body = document.body;
    if (!body) return;
    const height = Math.ceil(html.scrollHeight > innerHeight ? html.scrollHeight : Math.max(html.offsetHeight, body.scrollHeight));
    // A screen whose height follows the frame would grow forever.
    chased = innerHeight !== view && height > innerHeight ? chased + 1 : 0;
    view = innerHeight;
    if (height === told || chased > 3) return;
    told = height;
    say("size", { height });
  };

  /* where the elements with data-mk are */
  let last = "";
  let soon = 0;
  const visible = (e) => !e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // What an ancestor with overflow cuts is not seen. Elements out of the flow escape from the ones that do not hold them.
  const cutOf = (e, known) => {
    if (e === document.documentElement || e === document.body || !e) return null;
    if (known.has(e)) return known.get(e);
    const style = getComputedStyle(e);
    let up = style.position === "fixed" ? null : e.parentElement;
    if (style.position === "absolute") while (up && getComputedStyle(up).position === "static" && getComputedStyle(up).transform === "none") up = up.parentElement;
    let cut = up && cutOf(up, known);
    if (up && up !== document.body && up !== document.documentElement) {
      const o = getComputedStyle(up);
      if (o.overflowX !== "visible" || o.overflowY !== "visible") {
        const r = up.getBoundingClientRect();
        cut = cut ? [Math.max(cut[0], r.left), Math.max(cut[1], r.top), Math.min(cut[2], r.right), Math.min(cut[3], r.bottom)] : [r.left, r.top, r.right, r.bottom];
      }
    }
    known.set(e, cut);
    return cut;
  };
  // Until the screen loads, has a size and ends its entrance, an element that is not seen may still appear.
  let loaded = false;
  let entering = true;
  const enters = (a) => a.playState === "running" && a.effect?.getComputedTiming().endTime < 10000;
  let named = new Map(); // By name: the element that the canvas knows.
  const round = (n) => Math.round(n * 10) / 10;
  const places = () => {
    soon = 0;
    const seen = new Map();
    const known = new Map();
    const list = [];
    for (const e of document.querySelectorAll("[data-mk]")) {
      const name = e.dataset.mk;
      if (!name || seen.has(name) || !visible(e)) continue;
      const r = e.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const cut = cutOf(e, known);
      const part = cut && [Math.max(cut[0], r.left), Math.max(cut[1], r.top), Math.min(cut[2], r.right), Math.min(cut[3], r.bottom)];
      if (part && (part[2] <= part[0] || part[3] <= part[1])) continue;
      seen.set(name, e);
      const whole = [r.left, r.top, r.width, r.height].map(round);
      const visiblePart = part ? [part[0], part[1], part[2] - part[0], part[3] - part[1]].map(round) : whole;
      list.push([name, ...whole, ...(visiblePart.every((n, i) => n === whole[i]) ? [] : visiblePart)]);
    }
    named = seen;
    entering &&= !loaded || !innerHeight || document.getAnimations().some(enters);
    if (entering && loaded) look(); // Not every animation tells when it ends.
    const text = JSON.stringify([list, entering]);
    if (text === last) return;
    last = text;
    say("places", { list, entering });
  };
  const look = () => {
    soon ||= setTimeout(() => {
      measure();
      places();
    }, 80);
  };

  /* which element is on top at a point: only the screen knows what covers what */
  const top = (x, y) => {
    let e = document.elementFromPoint(x, y)?.closest("[data-mk]");
    while (e && named.get(e.dataset.mk) !== e) e = e.parentElement?.closest("[data-mk]");
    return e?.dataset.mk || "";
  };

  /* slow motion: everything the browser animates, five times slower */
  const speeds = new WeakMap();
  const pace = () => {
    for (const a of document.getAnimations()) {
      if (slow && !speeds.has(a)) {
        speeds.set(a, a.playbackRate);
        a.updatePlaybackRate(a.playbackRate / 5);
      } else if (!slow && speeds.has(a)) {
        a.updatePlaybackRate(speeds.get(a));
        speeds.delete(a);
      }
    }
    if (slow) requestAnimationFrame(pace);
  };
  if (slow) requestAnimationFrame(pace);

  addEventListener("message", (e) => {
    if (e.source !== parent) return;
    if (e.data?.muza === "at") return say("top", { x: e.data.x, y: e.data.y, name: top(e.data.x, e.data.y) });
    if (e.data?.muza === "scroll") return scrollAt(e.data);
    if (e.data?.muza === "show") return named.get(e.data.name)?.scrollIntoView({ block: "center" });
    if (e.data?.muza !== "state") return;
    live = e.data.live;
    if (slow === e.data.slow) return;
    slow = e.data.slow;
    pace();
  });

  every("error", (e) => e.message && say("error", { message: String(e.message) }));
  addEventListener("unhandledrejection", (e) => say("error", { message: String(e.reason?.message || e.reason || "") }));

  /* what the user did, to be written in a comment: names only, never what was typed */
  const FIELD = "input:not([type=button],[type=submit],[type=reset],[type=image],[type=checkbox],[type=radio],[type=range],[type=color]),textarea,select,[contenteditable]:not([contenteditable=false])";
  const tidy = (text) => (text || "").replace(/\s+/g, " ").trim();
  const nameOf = (e) => e.closest("[data-mk]")?.dataset.mk || "";
  const textOf = (e, field) => tidy(e.getAttribute("aria-label")) || tidy(e.labels?.[0]?.textContent) || tidy(field ? e.getAttribute("placeholder") : e.textContent) || tidy(e.getAttribute("title"));
  // A screen may show what was typed anywhere ("Book for Ana"), in another format or after the field is empty.
  // So, from the first typing on, only a text that was already there is told; for the others, the data-mk is enough.
  let before = null;
  const remember = () => (before ||= new Set([...document.querySelectorAll(`a,button,summary,[role],[tabindex],[onclick],[data-mk],${FIELD}`)].map((e) => textOf(e, e.matches(FIELD)))));
  const labelOf = (e, field) => {
    const text = textOf(e, field);
    return before && !before.has(text) ? "" : text.slice(0, 60);
  };
  const step = (kind, e) => say("step", { kind, name: nameOf(e).slice(0, 200), label: labelOf(e, kind === "fill") });
  const acts = (e) => {
    const known = e.closest("a,button,summary,input,[role],[tabindex],[onclick]");
    if (known) return known;
    return getComputedStyle(e).cursor === "pointer" ? e.closest("[data-mk]") || e : null;
  };
  every("click", (e) => {
    if (!live || !e.isTrusted || !(e.target instanceof Element) || e.target.closest(FIELD) || e.target.closest("label")?.control) return;
    const what = acts(e.target);
    if (what) step("click", what);
  });
  every("beforeinput", () => live && remember());
  every("input", (e) => {
    const field = live && e.isTrusted && e.target instanceof Element && e.target.closest(FIELD);
    if (!field) return;
    remember();
    step("fill", field);
  });

  /* a link goes to another screen of the board, or stays: it never opens a page by itself */
  const go = (to) => live && say("go", { to: String(to).slice(0, 500) });
  every("click", (e) => {
    if (!(e.target instanceof Element)) return;
    const link = e.target.closest("a[href],area[href]");
    const out = link && !link.getAttribute("href").startsWith("#");
    const way = e.target.closest("[data-go]");
    if (way) {
      e.preventDefault();
      return go(way.dataset.go);
    }
    if (!link) return;
    // A script of the screen that takes the click for itself says so with preventDefault.
    let taken = false;
    if (out) {
      e.preventDefault();
      e.preventDefault = () => { taken = true; };
    }
    if (live && (out || link.getAttribute("href") === "#")) setTimeout(() => taken || (!out && e.defaultPrevented) || say("deadlink", {}));
  });
  addEventListener("muza:go", (e) => go(e.detail));
  every("submit", (e) => e.preventDefault());

  /* the page keeps working while the screen has the pointer or the keyboard */
  const scrolls = (e, dy) => {
    const root = e === document.scrollingElement;
    const { overflowY } = getComputedStyle(e);
    return (root ? overflowY !== "hidden" && overflowY !== "clip" : overflowY === "auto" || overflowY === "scroll") && e.scrollHeight > e.clientHeight + 1 && (dy > 0 ? e.scrollTop + e.clientHeight < e.scrollHeight - 1 : e.scrollTop > 0);
  };
  // While the user comments, the page has the wheel, and the screen still scrolls.
  const scrollAt = ({ x, y, dx, dy }) => {
    let e = document.elementFromPoint(x, y);
    while (e && !scrolls(e, dy)) e = e.parentElement;
    (e || document.scrollingElement)?.scrollBy({ left: dx, top: dy, behavior: "instant" });
  };
  let moved = 0;
  addEventListener("pointermove", (e) => {
    if (!live || e.timeStamp - moved < 80) return;
    moved = e.timeStamp;
    say("pointer", { y: e.clientY });
  });
  addEventListener("keydown", (e) => {
    if (!live || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const at = document.activeElement;
    const busy = at?.closest("input,textarea,select,[contenteditable]");
    if (busy && e.key === "Escape") return at.blur();
    if (!busy && (e.key.length === 1 || e.key === "Escape")) say("key", { key: e.key });
  });
  // "vh" follows the window of the prototype.
  addEventListener("resize", () => live && document.documentElement.style.setProperty("--mk-vh", `${innerHeight / 100}px`));
  every("scroll", () => live && requestAnimationFrame(places));

  addEventListener("DOMContentLoaded", () => {
    const sizes = new ResizeObserver(look);
    sizes.observe(document.documentElement);
    sizes.observe(document.body);
    new MutationObserver(look).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    measure();
    places();
  });
  for (const type of ["scroll", "transitionend", "transitioncancel", "animationend", "animationcancel", "load"]) every(type, look);
  addEventListener("load", () => {
    loaded = true;
    measure();
    places();
    say("ready", {});
    document.fonts?.ready.then(look);
  });
})();

// Runs inside each screen, before its own scripts. It tells the canvas how tall the screen is, where its elements
// are and what broke, and passes on the wheel and the shortcuts while the user interacts with the screen.
(() => {
  const say = (type, data) => parent.postMessage({ muza: type, ...data }, "*");
  const every = (type, run) => addEventListener(type, run, true);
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
    if (e.data?.muza !== "state") return;
    live = e.data.live;
    if (slow === e.data.slow) return;
    slow = e.data.slow;
    pace();
  });

  every("error", (e) => e.message && say("error", { message: String(e.message) }));
  addEventListener("unhandledrejection", (e) => say("error", { message: String(e.reason?.message || e.reason || "") }));

  /* a link or a form shows its behavior, and does not leave the screen */
  every("click", (e) => {
    const link = e.target.closest?.("a[href],area[href]");
    if (link && !link.getAttribute("href").startsWith("#")) e.preventDefault();
  });
  every("submit", (e) => e.preventDefault());

  /* the canvas keeps working while the screen has the pointer or the keyboard */
  const scrolls = (from, dx, dy) => {
    for (let e = from; e instanceof Element; e = e.parentElement) {
      const root = e === document.documentElement;
      const style = getComputedStyle(e);
      const can = (way) => (root ? way !== "hidden" && way !== "clip" : way === "auto" || way === "scroll");
      if (dy && can(style.overflowY) && e.scrollHeight > e.clientHeight + 1 && (dy > 0 ? e.scrollTop + e.clientHeight < e.scrollHeight - 1 : e.scrollTop > 0)) return true;
      if (dx && can(style.overflowX) && e.scrollWidth > e.clientWidth + 1 && (dx > 0 ? e.scrollLeft + e.clientWidth < e.scrollWidth - 1 : e.scrollLeft > 0)) return true;
    }
    return false;
  };
  addEventListener("wheel", (e) => {
    const zoom = e.ctrlKey || e.metaKey;
    if (!live || (!zoom && (e.defaultPrevented || scrolls(e.target, e.deltaX, e.deltaY)))) return;
    e.preventDefault();
    say("wheel", { x: e.clientX, y: e.clientY, dx: e.deltaX, dy: e.deltaY, mode: e.deltaMode, shift: e.shiftKey, zoom });
  }, { passive: false });
  const key = (down) => (e) => {
    if (!live || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const at = document.activeElement;
    const busy = at?.matches("input,textarea,select,[contenteditable]");
    if (busy && down && e.key === "Escape") return at.blur();
    if (busy || (e.key === " " && at?.matches("button,a,summary,[role=button],[tabindex]")) || !(e.key.length === 1 || e.key === "Escape")) return;
    if (e.key === " ") e.preventDefault();
    say("key", { key: e.key, down });
  };
  addEventListener("keydown", key(true));
  addEventListener("keyup", key(false));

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

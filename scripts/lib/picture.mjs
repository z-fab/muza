// Takes the picture of one screen with a browser that is already open: "muza shot" gives it to the agent, and the canvas
// shows it when the screen is far.
import { tellTexts, textsOf } from "./texts.mjs";

const TALLEST = 16000; // The browser does not draw a picture much taller than this.
const QUIET = 500; // An app is ready when it asks for nothing during this time,
const BUSY = 10000; // or after this one, if it never stops asking.

/* ---------- what runs inside the screen ---------- */
const HEIGHT = `(() => { const h = document.documentElement, b = document.body; return Math.ceil(h.scrollHeight > innerHeight ? h.scrollHeight : Math.max(h.offsetHeight, b ? b.scrollHeight : 0)); })()`;
const SETTLED = `(async () => {
  const late = new Promise((r) => setTimeout(r, 3000));
  const still = async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {})));
  };
  await Promise.race([new Promise((r) => setTimeout(r, 100)).then(still).then(still), late]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
})()`;
// A page that was behind another one, or that has just grown, may still have nothing painted, and its last pictures to load.
const PAINTED = `(async () => {
  const late = new Promise((r) => (window.__muzaShot?.later || setTimeout)(r, 3000));
  const next = window.__muzaShot?.next || requestAnimationFrame;
  const frame = () => new Promise((r) => next(() => next(r)));
  await Promise.race([frame().then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {})))).then(frame), late]);
})()`;
const boxOf = (name) => `(() => {
  const all = [...document.querySelectorAll("[data-mk]")].filter((e) => e.dataset.mk === ${JSON.stringify(name)});
  if (!all.length) return { missing: "is not in this screen" };
  const e = all.find((x) => x.getClientRects().length && getComputedStyle(x).visibility !== "hidden");
  if (!e) return { missing: "is not visible in this state" };
  e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const r = e.getBoundingClientRect();
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  const hit = document.elementFromPoint(x, y);
  return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, at: { x, y }, covered: !!hit && !e.contains(hit) && !hit.contains(e) };
})()`;
const focusOn = (name) => `(() => {
  const e = [...document.querySelectorAll("[data-mk]")].find((x) => x.dataset.mk === ${JSON.stringify(name)});
  const field = e.matches("a[href],button,input,select,textarea,summary,[tabindex]") ? e : e.querySelector("a[href],button,input,select,textarea,summary,[tabindex]");
  field?.focus({ focusVisible: true });
  return !!field && document.activeElement === field;
})()`;
// On the canvas frame.js tells the page where the elements are. Here the screen is the page, and hears itself.
const PLACES = `addEventListener("message", (e) => { if (e.source === window && e.data?.muza === "places") window.__muza = e.data.list; });`;
// Some errors are no exception, as the loop of a ResizeObserver: the browser only tells the page, as it does on the canvas.
const HEARS = `addEventListener("error", (e) => { if (e.message && !e.error) window.__muzaHeard?.(String(e.message)); }, true);`;
const LOOP = " An observer changed the size of what it watches. Watch another element, or make the change in requestAnimationFrame.";
// Only in "muza shot": it knows if something moves, and stops the screen in an instant.
const CLOCK = `(() => {
  const next = window.requestAnimationFrame.bind(window);
  const later = window.setTimeout.bind(window);
  const every = window.setInterval.bind(window);
  const listen = EventTarget.prototype.addEventListener;
  const clock = window.__muzaShot = { next, later, loops: 0, follows: false };
  let held = null; // What waits while the screen is stopped.
  const wrap = (run) => typeof run !== "function" ? run : function (...given) {
    if (held) return void held.push(() => run.apply(this, given));
    clock.loops += 1;
    return run.apply(this, given);
  };
  window.requestAnimationFrame = (run) => next(wrap(run));
  window.setTimeout = (run, ...rest) => later(wrap(run), ...rest);
  window.setInterval = (run, ...rest) => every(typeof run !== "function" ? run : function (...given) {
    if (held) return;
    clock.loops += 1;
    run.apply(this, given);
  }, ...rest);
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (/^(pointer|mouse)(move|rawupdate)$/.test(type) && !document.currentScript?.src?.includes?.("frame.js")) clock.follows = true;
    return listen.call(this, type, ...rest);
  };
  let paused = [];
  clock.hold = () => {
    held ||= [];
    for (const a of document.getAnimations()) {
      if (a.playState !== "running") continue;
      const at = a.currentTime;
      a.pause();
      if (typeof at === "number") a.currentTime = at;
      paused.push(a);
    }
  };
  clock.go = () => {
    const run = held || [];
    held = null;
    for (const a of paused) a.play();
    paused = [];
    for (const f of run) next(f);
  };
  // Stops the screen some time after an event, or after "start" when the event did not come: nothing had to change.
  clock.stop = (type, ms) => new Promise((done) => {
    clock.start = () => {
      clock.start = () => {};
      const from = performance.now();
      later(() => {
        clock.hold();
        done(Math.round(performance.now() - from));
      }, ms);
    };
    if (type) listen.call(window, type, () => clock.start(), { once: true, capture: true });
  });
  clock.moves = async () => {
    const before = clock.loops;
    await new Promise((r) => later(() => next(() => next(r)), 150));
    return clock.follows || clock.loops > before + 1 || document.getAnimations().some((a) => a.playState === "running");
  };
  clock.frames = (ms) => new Promise((done) => {
    const from = performance.now();
    let n = 0;
    const one = () => {
      const spent = performance.now() - from;
      if (spent >= ms) return done(Math.round(n * 1000 / spent));
      n += 1;
      next(one);
    };
    next(one);
  });
})()`;
const scrollTo = (to) => `(async () => {
  const e = ${/^\d+$/.test(to)} ? null : [...document.querySelectorAll("[data-mk]")].find((x) => x.dataset.mk === ${JSON.stringify(to)} && x.getClientRects().length);
  if (!e && ${!/^\d+$/.test(to)}) return false;
  const [from, end] = [scrollY, e ? e.getBoundingClientRect().top + scrollY : ${Number(to) || 0}];
  const next = window.__muzaShot?.next || requestAnimationFrame;
  // In steps, as a person does: what appears on the way has its turn.
  for (let i = 1; i <= 12; i += 1) {
    if (i === 12) window.__muzaShot?.start?.();
    window.scrollTo({ top: from + (end - from) * i / 12, behavior: "instant" });
    await new Promise((r) => next(r));
  }
  e?.scrollIntoView({ block: "start", behavior: "instant" });
  return true;
})()`;
// What a person would look for in the inspector.
const looksOf = (name) => `(() => {
  const e = [...document.querySelectorAll("[data-mk]")].find((x) => x.dataset.mk === ${JSON.stringify(name)} && x.getClientRects().length && getComputedStyle(x).visibility !== "hidden");
  const [r, s] = [e.getBoundingClientRect(), getComputedStyle(e)];
  const n = (x) => Math.round(x * 10) / 10;
  return { x: n(r.x + scrollX), y: n(r.y + scrollY), width: n(r.width), height: n(r.height), font: [s.fontSize + "/" + s.lineHeight, s.fontWeight, s.fontFamily.split(",")[0].replaceAll('"', "")].join(" "), color: s.color, background: s.backgroundColor, margin: s.margin, padding: s.padding, gap: s.gap, radius: s.borderRadius };
})()`;
// A screen can be busy most of the time and still move well: it is slow when nothing is left, or when frames are lost.
const [LOOK, BUSY_MOST, FRAMES_LEAST] = [700, 0.9, 50];
// What goes past the width, without counting what is inside something that scrolls or cuts.
const WIDE = `(() => {
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide < 2) return null;
  const out = [...document.querySelectorAll("body *")].filter((e) => {
    if (e.getBoundingClientRect().right <= innerWidth + 1) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return false;
    return true;
  });
  const e = out.find((x) => ![...x.children].some((c) => out.includes(c)));
  const name = e?.closest("[data-mk]")?.dataset.mk;
  return { wide, where: name || (e ? e.tagName.toLowerCase() + (e.classList[0] ? "." + e.classList[0] : "") : "") };
})()`;

// "keep" gets the picture. "half" makes it half the size, and with it comes where the elements are.
// "after" gets what is left to do when no other screen is running: seeing if this one moves well.
export async function take(browser, frame, { url, files, asks = { click: [] }, keep, half = false, after = null, widths = [] }) {
  const problems = [];
  const add = (text) => { if (!problems.includes(text)) problems.push(text); };
  let turning = false; // While the width changes, after the picture.
  const broke = (text, how = "") => { if (!problems.some((p) => p.startsWith(text))) add(`${text}${turning ? " It happens when the width of the window changes." : ""}${how}`); };
  const clean = (text) => String(text).replaceAll(`${new URL(url).origin}${files}`, "").replace(/(^|\s)(?:light|dark)\/(?=boards\/|system\/)/g, "$1").replaceAll(/[?&](?:of|h|v)=[\w-]*/g, "").split("\n")[0].slice(0, 300);
  if (!frame.src) return { target: frame.target, file: null, problems: [frame.problems[0] || "Its file does not exist."] };
  const own = `${new URL(url).origin}${files}`;
  const stopped = asks.at !== undefined;
  let kept = false;
  let opened;
  let main = null;
  let loaded = new Promise((resolve) => { opened = resolve; });
  // What an app asks for after it opens, and what its address answered.
  const asked = new Set();
  let last = Date.now();
  let answer = null;
  const page = await browser.page((method, p) => {
    if (method === "Network.requestWillBeSent" && p.type !== "EventSource") asked.add(p.requestId);
    else if (["Network.loadingFinished", "Network.loadingFailed"].includes(method)) asked.delete(p.requestId);
    if (method.startsWith("Network.")) last = Date.now();
    if (method === "Network.responseReceived" && p.type === "Document" && !answer) answer = p.response.status;
    if (method === "Fetch.requestPaused") {
      const known = p.request.url.startsWith(own);
      if (!known) add(`It tried to open ${p.request.url.split("?")[0].slice(0, 200)}: a screen has no network.`);
      page.send(known ? "Fetch.continueRequest" : "Fetch.failRequest", { requestId: p.requestId, ...(known ? {} : { errorReason: "Aborted" }) }).catch(() => {});
    } else if (method === "Page.loadEventFired") opened();
    // A screen that tried to leave while it was being read never says that it loaded, only that it stopped.
    else if (method === "Page.frameStoppedLoading" && !frame.app && p.frameId === main) setTimeout(opened, 1000).unref();
    else if (method === "Runtime.exceptionThrown") broke(`Error in a script: ${clean(p.exceptionDetails.exception?.description || p.exceptionDetails.text)}`);
    else if (method === "Runtime.bindingCalled" && p.name === "__muzaHeard") broke(`Error in a script: ${clean(p.payload)}`, !half && /^ResizeObserver loop/.test(p.payload) ? LOOP : "");
    else if (method === "Runtime.consoleAPICalled" && p.type === "error") add(`Error in the console: ${clean(p.args.map((a) => a.value ?? a.description ?? "").join(" "))}`);
    else if (method === "Log.entryAdded" && p.entry.level === "error" && !/favicon\.ico/.test(p.entry.url || "")) add(p.entry.source === "network" ? `Did not load: ${clean(p.entry.url)}` : clean(p.entry.text));
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(clean(exceptionDetails.exception?.description || exceptionDetails.text));
    return result.value;
  };
  let height = frame.view;
  const size = (h, width = frame.width) => page.send("Emulation.setDeviceMetricsOverride", { width, height: h, deviceScaleFactor: 1, mobile: false });
  // As on the canvas: the window grows until the whole screen is in it.
  const grow = async () => {
    for (let i = 0; i < 3 && !frame.fixed && asks.scroll === undefined; i += 1) {
      const h = Math.min(TALLEST, Math.max(frame.kind === "screen" ? frame.view : 1, await run(HEIGHT)));
      if (h === height) return;
      height = h;
      await size(h);
    }
  };
  const find = async (mk, act) => {
    const box = await run(boxOf(mk));
    if (box.missing) throw Object.assign(new Error(`"${mk}" ${box.missing}.`), { known: true, absent: true });
    if (act && box.covered) add(`"${mk}" is covered by something else in the middle, so it does not get the pointer.`);
    return box;
  };
  const pointer = (type, at, more) => page.send("Input.dispatchMouseEvent", { type, ...at, ...more });
  try {
    for (const domain of ["Page", "Runtime", "Log"]) await page.send(`${domain}.enable`);
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await size(height);
    await page.send("Runtime.addBinding", { name: "__muzaHeard" });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: HEARS });
    if (after || stopped) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
    const features = [...(!half ? [{ name: "prefers-color-scheme", value: asks.dark ? "dark" : "light" }] : []), ...(asks.still ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [])];
    if (features.length) await page.send("Emulation.setEmulatedMedia", { features });
    if (half) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: PLACES });
    if (frame.app) await page.send("Network.enable");
    // The policy of a screen keeps what it loads in .muza/, and on the canvas its frame cannot leave. Here it is the page, so it is stopped.
    else await page.send("Fetch.enable", { patterns: [{ urlPattern: "*", resourceType: "Document" }] });
    const { errorText, frameId } = await page.send("Page.navigate", { url: new URL(frame.src, url).href });
    main = frameId;
    if (frame.app && errorText) throw Object.assign(new Error(`The address did not answer (${errorText}). Is the app open?`), { known: true });
    await loaded;
    if (frame.app) {
      const until = Date.now() + BUSY;
      while (Date.now() < until && (asked.size || Date.now() - last < QUIET)) await new Promise((r) => setTimeout(r, 100));
      if (answer >= 400) add(`The address answered with the error ${answer}.`);
      const [from, to] = [new URL(frame.src), new URL(await run("location.href"))];
      if (from.origin + from.pathname.replace(/\/$/, "") !== to.origin + to.pathname.replace(/\/$/, "")) add(`The app went to ${to.origin === from.origin ? to.pathname : to.origin + to.pathname}: this is the picture of that page. If it is a login, use a browser where the user is in.`);
    }
    await run(SETTLED);
    await grow();
    // The instant is counted from the last thing asked for. With none, from the opening, which happens again at the right height.
    const latest = asks.focus ? "focusin" : asks.hover ? "pointermove" : asks.click.length ? "click" : asks.scroll === undefined ? "DOMContentLoaded" : "scroll";
    let instant;
    const arm = async (type) => {
      if (stopped && type === latest) await run(`void (window.__muzaShot.at = window.__muzaShot.stop("${type === "scroll" ? "" : type}", ${asks.at}))`);
    };
    const settle = async (type) => {
      if (stopped && type === latest) instant = await run("window.__muzaShot.start(), window.__muzaShot.at");
      else await run(SETTLED);
      await grow();
    };
    if (stopped && latest === "DOMContentLoaded") {
      await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__muzaShot.at = window.__muzaShot.stop("DOMContentLoaded", ${asks.at})` });
      loaded = new Promise((resolve) => { opened = resolve; });
      await page.send("Page.reload");
      await loaded;
      await settle(latest);
    }
    if (asks.scroll !== undefined) {
      await arm("scroll");
      if (!await run(scrollTo(asks.scroll))) throw Object.assign(new Error(`"${asks.scroll}" is not visible in this screen.`), { known: true, absent: true });
      await settle("scroll");
    }
    for (const [i, mk] of asks.click.entries()) {
      const { at } = await find(mk, true);
      const type = i === asks.click.length - 1 ? "click" : "";
      if (stopped && type === latest) await pointer("mouseMoved", at);
      await arm(type);
      await pointer("mouseMoved", at);
      await pointer("mousePressed", at, { button: "left", clickCount: 1 });
      await pointer("mouseReleased", at, { button: "left", clickCount: 1 });
      await settle(type);
    }
    // The pointer that clicked does not stay over the button.
    if (asks.click.length && !(stopped && latest === "click")) await pointer("mouseMoved", { x: -1, y: -1 });
    if (asks.hover) {
      const { at } = await find(asks.hover, true);
      await arm("pointermove");
      await pointer("mouseMoved", at);
      await settle("pointermove");
    }
    if (asks.focus) {
      await find(asks.focus);
      await arm("focusin");
      if (!await run(focusOn(asks.focus))) add(`"${asks.focus}" cannot have the focus.`);
      else await settle("focusin");
    }
    if (!stopped) await run(SETTLED);
    await grow();
    if (height === TALLEST) add(`The screen is taller than ${TALLEST} pixels: the picture stops there.`);
    const wide = await run(WIDE);
    if (wide) add(`The content goes ${wide.wide} px past the width of ${frame.width}${wide.where ? `, in ${wide.where}` : ""}.`);
    const box = asks.element ? await find(asks.element) : asks.scroll === undefined ? { x: 0, y: 0, width: frame.width, height } : { ...await run("({ x: scrollX, y: scrollY })"), width: frame.width, height };
    // In an instant of an animation, a text can be on its way.
    if (!half && !stopped) for (const line of tellTexts(await run(textsOf(asks.element)))) add(line);
    const measures = asks.element ? await run(looksOf(asks.element)) : null;
    const clip = { x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.x + box.width) - Math.floor(box.x), height: Math.ceil(box.y + box.height) - Math.floor(box.y), scale: 1 };
    if (!clip.width || !clip.height) throw Object.assign(new Error(`"${asks.element}" has no size.`), { known: true });
    // One at a time: with two together the browser may repeat a corner of the screen over the whole picture.
    const taken = browser.taking = (browser.taking || Promise.resolve()).catch(() => {}).then(() => page.send("Page.bringToFront")).then(() => run(PAINTED)).then(() => page.send("Page.captureScreenshot", half ? { format: "webp", quality: 80, clip: { ...clip, scale: 0.5 } } : { format: "png", clip }));
    const { data } = await taken;
    if (!frame.app && !(await run("location.href")).startsWith(own)) throw Object.assign(new Error("The screen left its own page."), { known: true });
    const file = keep(Buffer.from(data, "base64"));
    const shot = { target: frame.target, file, width: clip.width, height: clip.height, ...(stopped ? { at: instant } : {}), ...(measures ? { measures } : {}), problems };
    // A picture starts the screen again in each width. Here the width changes with the screen open, as when a person does it.
    if (widths.length && !stopped) {
      turning = true;
      for (const w of [...widths, frame.width]) {
        await size(height, w);
        await run(PAINTED);
      }
      await run(SETTLED);
      turning = false;
    }
    // Stopped, it does not take the time of the others while it waits for its turn.
    if (after && !stopped && !asks.element && await run("window.__muzaShot.moves()")) {
      await run("window.__muzaShot.hold()");
      kept = true;
      after.push(async () => {
        try {
          await page.send("Page.bringToFront");
          await page.send("Performance.enable");
          await run("window.__muzaShot.go()");
          const spent = async () => Object.fromEntries((await page.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
          let best = null;
          for (let i = 0; i < 2 && (!best || best.busy > BUSY_MOST || best.frames < FRAMES_LEAST); i += 1) {
            const a = await spent();
            let going = true;
            const seen = run(`window.__muzaShot.frames(${LOOK})`).then((n) => ({ n }), (error) => ({ error })).finally(() => { going = false; });
            for (let k = 0; going; k += 1) {
              await pointer("mouseMoved", { x: frame.width * (0.5 + 0.4 * Math.sin(k / 20)), y: Math.min(height, 2 * frame.view) * (0.5 + 0.4 * Math.sin(k / 33)) });
              await new Promise((r) => setTimeout(r, 16));
            }
            const { n: frames, error } = await seen;
            if (error) throw error;
            const b = await spent();
            const busy = (b.TaskDuration - a.TaskDuration) / (b.Timestamp - a.Timestamp);
            if (!best || frames > best.frames || (busy <= BUSY_MOST && frames >= FRAMES_LEAST)) best = { busy, frames };
          }
          shot.motion = { busy: Math.min(100, Math.round(best.busy * 100)), frames: best.frames, slow: best.busy > BUSY_MOST || best.frames < FRAMES_LEAST };
          if (shot.motion.slow) add(`It moves slowly: the browser was busy ${shot.motion.busy}% of the time, at ${best.frames} frames per second. See "Movement that stays light" in design.md.`);
        } finally {
          await page.close();
        }
      });
    }
    if (!half) return shot;
    return { ...shot, ...(half ? { places: await run("window.__muza") || [], whole: height < TALLEST } : {}) };
  } catch (error) {
    return { target: frame.target, file: null, ...(error.absent ? { absent: true } : {}), problems: [...problems, error.known ? error.message : `No picture: ${clean(error.message)}`] };
  } finally {
    if (!kept) await page.close();
  }
}

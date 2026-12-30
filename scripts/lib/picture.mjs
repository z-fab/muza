// Takes the picture of one screen with a browser that is already open: "muza shot" gives it to the agent, and the canvas
// shows it when the screen is far.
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
  const late = new Promise((r) => setTimeout(r, 3000));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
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
export async function take(browser, frame, { url, files, asks = { click: [] }, keep, half = false }) {
  const problems = [];
  const add = (text) => { if (!problems.includes(text)) problems.push(text); };
  const clean = (text) => String(text).replaceAll(`${new URL(url).origin}${files}`, "").replaceAll(/[?&](?:of|h|v)=[\w-]*/g, "").split("\n")[0].slice(0, 300);
  if (!frame.src) return { target: frame.target, file: null, problems: [frame.problems[0] || "Its file does not exist."] };
  const own = `${new URL(url).origin}${files}`;
  let opened;
  let main = null;
  const loaded = new Promise((resolve) => { opened = resolve; });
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
    else if (method === "Runtime.exceptionThrown") add(`Error in a script: ${clean(p.exceptionDetails.exception?.description || p.exceptionDetails.text)}`);
    else if (method === "Runtime.consoleAPICalled" && p.type === "error") add(`Error in the console: ${clean(p.args.map((a) => a.value ?? a.description ?? "").join(" "))}`);
    else if (method === "Log.entryAdded" && p.entry.level === "error" && !/favicon\.ico/.test(p.entry.url || "")) add(p.entry.source === "network" ? `Did not load: ${clean(p.entry.url)}` : clean(p.entry.text));
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(clean(exceptionDetails.exception?.description || exceptionDetails.text));
    return result.value;
  };
  let height = frame.view;
  const size = (h) => page.send("Emulation.setDeviceMetricsOverride", { width: frame.width, height: h, deviceScaleFactor: 1, mobile: false });
  // As on the canvas: the window grows until the whole screen is in it.
  const grow = async () => {
    for (let i = 0; i < 3 && !frame.fixed; i += 1) {
      const h = Math.min(TALLEST, Math.max(frame.kind === "screen" ? frame.view : 1, await run(HEIGHT)));
      if (h === height) return;
      height = h;
      await size(h);
    }
  };
  const find = async (mk, act) => {
    const box = await run(boxOf(mk));
    if (box.missing) throw Object.assign(new Error(`"${mk}" ${box.missing}.`), { known: true });
    if (act && box.covered) add(`"${mk}" is covered by something else in the middle, so it does not get the pointer.`);
    return box;
  };
  const pointer = (type, at, more) => page.send("Input.dispatchMouseEvent", { type, ...at, ...more });
  try {
    for (const domain of ["Page", "Runtime", "Log"]) await page.send(`${domain}.enable`);
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await size(height);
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
    for (const mk of asks.click) {
      const { at } = await find(mk, true);
      await pointer("mouseMoved", at);
      await pointer("mousePressed", at, { button: "left", clickCount: 1 });
      await pointer("mouseReleased", at, { button: "left", clickCount: 1 });
      await run(SETTLED);
      await grow();
    }
    // The pointer that clicked does not stay over the button.
    if (asks.click.length) await pointer("mouseMoved", { x: -1, y: -1 });
    if (asks.hover) await pointer("mouseMoved", (await find(asks.hover, true)).at);
    if (asks.focus) {
      await find(asks.focus);
      if (!await run(focusOn(asks.focus))) add(`"${asks.focus}" cannot have the focus.`);
    }
    await run(SETTLED);
    await grow();
    if (height === TALLEST) add(`The screen is taller than ${TALLEST} pixels: the picture stops there.`);
    const wide = await run(WIDE);
    if (wide) add(`The content goes ${wide.wide} px past the width of ${frame.width}${wide.where ? `, in ${wide.where}` : ""}.`);
    const box = asks.element ? await find(asks.element) : { x: 0, y: 0, width: frame.width, height };
    const clip = { x: Math.floor(box.x), y: Math.floor(box.y), width: Math.ceil(box.x + box.width) - Math.floor(box.x), height: Math.ceil(box.y + box.height) - Math.floor(box.y), scale: 1 };
    if (!clip.width || !clip.height) throw Object.assign(new Error(`"${asks.element}" has no size.`), { known: true });
    // One at a time: with two together the browser may repeat a corner of the screen over the whole picture.
    const taken = browser.taking = (browser.taking || Promise.resolve()).catch(() => {}).then(() => page.send("Page.bringToFront")).then(() => run(PAINTED)).then(() => page.send("Page.captureScreenshot", half ? { format: "webp", quality: 80, clip: { ...clip, scale: 0.5 } } : { format: "png", clip }));
    const { data } = await taken;
    if (!frame.app && !(await run("location.href")).startsWith(own)) throw Object.assign(new Error("The screen left its own page."), { known: true });
    const file = keep(Buffer.from(data, "base64"));
    return { target: frame.target, file, width: clip.width, height: clip.height, problems, ...(half ? { places: await run("window.__muza") || [], whole: height < TALLEST } : {}) };
  } catch (error) {
    return { target: frame.target, file: null, problems: [...problems, error.known ? error.message : `No picture: ${clean(error.message)}`] };
  } finally {
    await page.close();
  }
}

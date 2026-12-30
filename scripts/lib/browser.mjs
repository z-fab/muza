// The browser that is already in the computer, with no window and no profile of the user, driven through a pipe.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fail } from "./store.mjs";

export const PROFILE = "muza-browser-"; // The name of its folder in the temporary one.
const MAC = ["Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium"];
const LINUX = ["google-chrome", "google-chrome-stable", "microsoft-edge", "microsoft-edge-stable", "brave-browser", "chromium", "chromium-browser"];
const WINDOWS = ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe", "BraveSoftware\\Brave-Browser\\Application\\brave.exe", "Chromium\\Application\\chrome.exe"];
function places(env) {
  if (process.platform === "darwin") return MAC.flatMap((n) => ["/Applications", path.join(os.homedir(), "Applications")].map((d) => `${d}/${n}.app/Contents/MacOS/${n}`));
  if (process.platform === "win32") return WINDOWS.flatMap((n) => [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, n)));
  return LINUX.flatMap((n) => (env.PATH || "").split(path.delimiter).filter(Boolean).map((d) => path.join(d, n)));
}
export function findBrowser(env = process.env, known = places(env)) {
  if (env.MUZA_BROWSER) return fs.existsSync(env.MUZA_BROWSER) ? env.MUZA_BROWSER : fail(`MUZA_BROWSER points to ${env.MUZA_BROWSER}, which does not exist.`);
  return known.find((p) => fs.existsSync(p)) || fail("There is no Chrome, Edge, Brave or Chromium in this computer. Ask the user if you can install one, and only then install it and run this again. If there is one in another place, give its path in MUZA_BROWSER.");
}

export async function launch(file) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE));
  const child = spawn(file, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--hide-scrollbars", "--mute-audio",
    ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
  const [input, output] = [child.stdio[3], child.stdio[4]];
  const waiting = new Map();
  const listeners = new Map();
  let last = 0;
  let ended = null;
  const gone = new Promise((resolve) => {
    const end = (reason) => {
      ended ||= new Error(`The browser stopped: ${reason}.`);
      for (const { reject } of waiting.values()) reject(ended);
      waiting.clear();
      resolve();
    };
    child.on("error", (error) => end(error.message));
    child.on("exit", (code, signal) => end(signal || `code ${code}`));
  });
  input.on("error", () => {});
  output.on("error", () => {});
  let rest = "";
  output.setEncoding("utf8").on("data", (d) => {
    const parts = (rest + d).split("\0");
    rest = parts.pop();
    for (const part of parts) {
      const m = JSON.parse(part);
      const asked = waiting.get(m.id);
      if (asked) {
        waiting.delete(m.id);
        if (m.error) asked.reject(new Error(m.error.message));
        else asked.resolve(m.result);
      } else listeners.get(m.sessionId)?.(m.method, m.params);
    }
  });
  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
    if (ended) return reject(ended);
    last += 1;
    waiting.set(last, { resolve, reject });
    return input.write(`${JSON.stringify({ id: last, method, params, sessionId })}\0`);
  });
  // The browser opens helpers of its own: they go together.
  const kill = () => {
    if (!child.pid) return;
    if (process.platform === "win32") return void spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch { /* all of them ended */ }
  };
  const end = () => {
    kill();
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
    } catch { /* "muza shot" takes it away later */ }
  };
  process.once("exit", end);
  return {
    // A page of its own: what it says goes to "hear".
    async page(hear) {
      const { targetId } = await send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      listeners.set(sessionId, hear);
      return { send: (method, params) => send(method, params, sessionId), close: () => send("Target.closeTarget", { targetId }).catch(() => {}) };
    },
    async close() {
      kill(); // The profile is thrown away: nothing is lost.
      await gone;
      process.off("exit", end);
      try {
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch { /* a file still in use stays in the temporary folder of the system */ }
    },
  };
}

// "muza open": one server for each project, found again through .muza/.cache/server.json.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { readJson, remove, writeFile } from "./store.mjs";
import { edition, serve } from "./server.mjs";

const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];
const readNote = (note) => {
  try {
    return readJson(note, {}).url;
  } catch {
    return "";
  }
};
// The note is a file of the project: it may be old, or come from someone else.
async function running(note, root) {
  try {
    const { url } = readJson(note, {});
    if (!/^http:\/\/127\.0\.0\.1:\d+\/\w+\/$/.test(url)) return null;
    const res = await fetch(`${url}project`, { signal: AbortSignal.timeout(2000), redirect: "error" });
    const data = res.ok ? await res.json() : {};
    return data.root === path.resolve(root) ? { url, edition: data.edition } : null;
  } catch {
    return null;
  }
}
function show(url) {
  const [command, ...args] = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", url] : ["xdg-open", url];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

const EVERY = 2000;
export async function open(root, { browser = true } = {}) {
  const note = path.join(root, ".cache", "server.json");
  let close = null;
  const before = await running(note, root);
  const reused = Boolean(before) && before.edition === edition();
  let url = before?.url;
  if (!reused) {
    const server = await serve(root);
    url = server.url;
    writeFile(root, note, JSON.stringify({ url, pid: process.pid }), { mode: 0o600 });
    // Each canvas looks if it is still the one of the project, and ends itself when it is not.
    const looking = setInterval(async () => {
      const now = readNote(note);
      if (!now || now === url) return;
      const other = await running(note, root);
      if (!other || other.url === url) return;
      clearInterval(looking);
      for (const signal of SIGNALS) process.off(signal, stop);
      await server.moved(other.url);
    }, EVERY);
    close = () => {
      clearInterval(looking);
      for (const signal of SIGNALS) process.off(signal, stop);
      return server.close();
    };
    const stop = () => {
      try {
        if (readJson(note, {}).url === url) remove(root, note);
      } finally {
        process.exit(0);
      }
    };
    for (const signal of SIGNALS) process.once(signal, stop);
  }
  if (browser) show(url);
  return { url, reused, replaced: Boolean(before) && !reused, close };
}

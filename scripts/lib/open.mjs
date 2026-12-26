// "makete open": one server for each project, found again through .makete/.cache/server.json.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { readJson, remove, writeFile } from "./store.mjs";
import { serve } from "./server.mjs";

// The note is a file of the project: it may be old, or come from someone else.
async function running(note, root) {
  try {
    const { url } = readJson(note, {});
    if (!/^http:\/\/127\.0\.0\.1:\d+\/\w+\/$/.test(url)) return null;
    const res = await fetch(`${url}project`, { signal: AbortSignal.timeout(2000), redirect: "error" });
    return res.ok && (await res.json()).root === path.resolve(root) ? url : null;
  } catch {
    return null;
  }
}
function show(url) {
  const [command, ...args] = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", url] : ["xdg-open", url];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

export async function open(root, { browser = true } = {}) {
  const note = path.join(root, ".cache", "server.json");
  let close = null;
  let url = await running(note, root);
  const reused = Boolean(url);
  if (!reused) {
    const server = await serve(root);
    url = server.url;
    close = server.close;
    writeFile(root, note, JSON.stringify({ url, pid: process.pid }), { mode: 0o600 });
    const stop = () => {
      try {
        if (readJson(note, {}).url === url) remove(root, note);
      } finally {
        process.exit(0);
      }
    };
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, stop);
  }
  if (browser) show(url);
  return { url, reused, close };
}

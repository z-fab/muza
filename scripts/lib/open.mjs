// "muza open": one address for each project, always the same in this computer.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readJson, remove, writeFile } from "./store.mjs";
import { edition, serve } from "./server.mjs";

const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];
const noteOf = (root) => path.join(root, ".cache", "server.json");
// Below the ports that the systems give by chance.
export const portOf = (root) => 20000 + crypto.createHash("sha256").update(fs.realpathSync(root)).digest().readUInt32BE() % 10000;
const addressOf = (root) => `http://127.0.0.1:${portOf(root)}/`;

async function answers(url, root) {
  try {
    const ask = (what, patience) => fetch(`${url}${what}`, { signal: AbortSignal.timeout(patience), redirect: "error" });
    let res = await ask("who", 3000);
    if (res.status === 404) res = await ask("project", 8000); // Up to 0.9.4 only the whole project says it, and a large one takes time.
    const data = res.ok ? await res.json() : {};
    return data.root === path.resolve(root) ? { url, edition: data.edition } : null;
  } catch {
    return null;
  }
}
// The note says where the canvas is when it could not have the address of the project. It is a file: it may be old, or come from someone else.
// Up to 0.4.1 the address had a key.
export async function running(root) {
  const usual = await answers(addressOf(root), root);
  if (usual) return usual;
  let url;
  try {
    ({ url } = readJson(noteOf(root), {}));
  } catch { /* there is no note to trust */ }
  return typeof url === "string" && url !== addressOf(root) && /^http:\/\/127\.0\.0\.1:\d+\/(\w+\/)?$/.test(url) ? answers(url, root) : null;
}
// Asks the canvas of another edition to end. One from before 0.5.0 does not know the request.
async function leave(url, root) {
  try {
    const res = await fetch(`${url}leave`, { method: "POST", headers: { origin: new URL(url).origin, "content-type": "application/json" }, body: JSON.stringify({ root: path.resolve(root) }), signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}
const TAKEN = ["EADDRINUSE", "EACCES"];
async function start(root, onLeave, patience) {
  for (let i = 0; ; i += 1) {
    try {
      return await serve(root, { port: portOf(root), onLeave, ahead: true });
    } catch (error) {
      if (!TAKEN.includes(error.code)) throw error;
      if (i >= patience) return null;
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    }
  }
}
function show(url) {
  const [command, ...args] = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", url] : ["xdg-open", url];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

export async function open(root, { browser = true } = {}) {
  const note = noteOf(root);
  const done = (r) => {
    if (browser) show(r.url);
    return { reused: false, replaced: false, left: true, busy: 0, close: null, ...r };
  };
  const before = await running(root);
  if (before?.edition === edition()) return done({ url: before.url, reused: true });
  const left = before ? await leave(before.url, root) : true;

  let server;
  const free = () => {
    for (const signal of SIGNALS) process.off(signal, stop);
    try {
      if (readJson(note, {}).url === server.url) remove(root, note);
    } catch { /* a note that cannot be read is not of this canvas */ }
  };
  const close = () => {
    free();
    return server.close();
  };
  function stop() {
    free();
    process.exit(0);
  }
  server = await start(root, close, before && left ? 30 : 0);
  let busy = 0;
  if (!server) {
    // Two commands at the same time: the other one was first.
    const other = await running(root);
    if (other?.edition === edition()) return done({ url: other.url, reused: true });
    busy = portOf(root);
    server = await serve(root, { onLeave: close, ahead: true });
  }
  writeFile(root, note, JSON.stringify({ url: server.url, pid: process.pid }), { mode: 0o600 });
  for (const signal of SIGNALS) process.once(signal, stop);
  return done({ url: server.url, replaced: Boolean(before), left, busy, close });
}
